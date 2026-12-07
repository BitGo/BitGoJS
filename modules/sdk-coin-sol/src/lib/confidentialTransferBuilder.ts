import { BaseCoin as CoinConfig } from '@bitgo/statics';
import { BuildTransactionError, SolTransactionVersion, SolV1TransactionConfig, TransactionType } from '@bitgo/sdk-core';
import { PublicKey, Transaction as SolTransaction, TransactionInstruction } from '@solana/web3.js';
import nacl from 'tweetnacl';
import { Transaction } from './transaction';
import { TransactionBuilder } from './transactionBuilder';
import { InstructionBuilderTypes } from './constants';
import {
  ApplyPendingBalance,
  AtaInit,
  ConfidentialDeposit,
  ConfidentialTransfer,
  ConfidentialWithdraw,
  ConfigureConfidentialTransferAccount,
  InstructionParams,
  Memo,
  VerifyEqualityProof,
  VerifyPubkeyValidity,
  VerifyRangeProof,
  VerifyRangeProofU64,
  VerifyValidityProof,
} from './iface';
import { compileTransactionMessage } from './serialization/compileTransactionMessage';
import { decodeV1Message } from './serialization/codecs/v1/message';
import { serializeWireTransaction } from './serialization/wire-transaction';
import { solInstructionFactory } from './solInstructionFactory';
import { buildAdvanceNonceAccountInstruction } from './v1TransactionBuilder';
import assert from 'assert';

/** Range-proof payload sizes the KMS returns, in bytes. */
const RANGE_PROOF_LENGTH_BY_WIDTH = { u64: 936, u128: 1000 } as const;

type RangeProofWidth = keyof typeof RANGE_PROOF_LENGTH_BY_WIDTH;

/** The CT instructions that consume a range proof — the members carrying the offset. */
type RangeProofConsumerInstruction = Extract<InstructionParams, { params: { rangeProofInstructionOffset: number } }>;

/**
 * Range-proof width each consumer requires: Withdraw verifies a BatchedRangeProofU64
 * (disc 6), Transfer a BatchedRangeProofU128 (disc 7).
 *
 * `satisfies` makes this exhaustive over {@link RangeProofConsumerInstruction}: an op that
 * carries `rangeProofInstructionOffset` without a width here (e.g. a fee-bearing
 * withdraw) fails to compile instead of silently keeping the U128 discriminator on the
 * wire. A new consumer must also be added to {@link rangeProofOffset}.
 */
const RANGE_PROOF_WIDTH_BY_CONSUMER = {
  [InstructionBuilderTypes.ConfidentialWithdraw]: 'u64',
  [InstructionBuilderTypes.ConfidentialTransfer]: 'u128',
} satisfies Record<RangeProofConsumerInstruction['type'], RangeProofWidth>;

/** Narrows to a CT instruction that carries `rangeProofInstructionOffset`. */
function isRangeProofConsumer(instruction: InstructionParams): instruction is RangeProofConsumerInstruction {
  return instruction.type in RANGE_PROOF_WIDTH_BY_CONSUMER;
}

/** Relative offset to the range proof verification of a CT instruction (0 = context state). */
function rangeProofOffset(instruction: RangeProofConsumerInstruction): number {
  switch (instruction.type) {
    case InstructionBuilderTypes.ConfidentialWithdraw:
    case InstructionBuilderTypes.ConfidentialTransfer:
      return instruction.params.rangeProofInstructionOffset;
    default: {
      // Exhaustiveness: a new CT op carrying `rangeProofInstructionOffset` is a non-`never`
      // type here, so it cannot ship until it also states where its proof lives.
      const unhandled: never = instruction;
      throw new BuildTransactionError(`Unhandled range proof consumer: ${JSON.stringify(unhandled)}`);
    }
  }
}

function isRangeProofInstruction(
  instruction: InstructionParams
): instruction is VerifyRangeProof | VerifyRangeProofU64 {
  return (
    instruction.type === InstructionBuilderTypes.VerifyRangeProof ||
    instruction.type === InstructionBuilderTypes.VerifyRangeProofU64
  );
}

/**
 * Builder for Token-2022 confidential transfer transactions.
 *
 * Provides type-safe fluent setters for the following CT instructions:
 * - CreateAssociatedTokenAccount (CT enablement: ATA under Token-2022 before ConfigureAccount)
 * - ConfigureAccount (standalone, with VerifyPubkeyValidity proof)
 * - ApplyPendingBalance (always instruction #1 in v1 spend txs, idempotent)
 * - Deposit (public → confidential conversion)
 * - Withdraw (confidential → public conversion, with equality + range proofs)
 * - Transfer (confidential → confidential, with equality + validity + range proofs)
 * - VerifyPubkeyValidity / VerifyEquality / VerifyValidity / VerifyRange proof instructions
 *
 * Instruction builders are v0/v1-agnostic: they produce instruction data and
 * account metas only. The caller (Wallet Platform) assembles them into v1
 * transactions in the correct order.
 *
 * @example
 * ```ts
 * const builder = factory.getConfidentialTransferBuilder();
 * builder.nonce(recentBlockhash).sender(payer);
 * builder.configureAccount({ tokenAddress, mintAddress, authorityAddress, ... });
 * builder.verifyPubkeyValidity({ proofData });
 * const tx = await builder.build();
 * ```
 */
export class ConfidentialTransferBuilder extends TransactionBuilder {
  private _ctInstructions: InstructionParams[] = [];
  private _version?: SolTransactionVersion;
  private _v1TransactionConfig?: SolV1TransactionConfig;

  constructor(_coinConfig: Readonly<CoinConfig>) {
    super(_coinConfig);
    this._transaction = new Transaction(_coinConfig);
  }

  protected get transactionType(): TransactionType {
    return TransactionType.ConfidentialTransfer;
  }

  /**
   * Set the Solana transaction version.
   *
   * Defaults to legacy until set. When set to `1`, the builder assembles a v1
   * (SIMD-0296/0385) transaction: version byte `0x81`, an inline `transactionConfig`
   * instead of ComputeBudget instructions, no address lookup tables, and a
   * message-first wire format with signatures appended.
   *
   * @param version - the transaction version (0 = v0, 1 = v1)
   * @returns {this} This builder
   */
  version(version: SolTransactionVersion): this {
    this._version = version;
    return this;
  }

  /**
   * Set the v1 transaction config (compute unit limit, heap size, loaded accounts
   * data size limit, and priority fee as total lamports). Required when
   * `version(1)` is set.
   *
   * @param config - the v1 transaction config
   * @returns {this} This builder
   */
  transactionConfig(config: SolV1TransactionConfig): this {
    this._v1TransactionConfig = config;
    return this;
  }

  /**
   * Override the zk-elgamal-proof program id.
   *
   * Defaults to the canonical on-chain program id (`ZkE1Gama1Proof111...`)
   * which is the same across mainnet, devnet, and testnet. Override only
   * when targeting a custom deployment.
   *
   * @param programId - base58 encoded program id
   */
  zkProofProgramId(programId: string): this {
    assert(programId, 'Missing programId param');
    this._zkProofProgramId = programId;
    return this;
  }

  /** @inheritDoc */
  initBuilder(tx: Transaction): void {
    super.initBuilder(tx);
    this._ctInstructions = [];
    for (const instruction of this._instructionsData) {
      switch (instruction.type) {
        case InstructionBuilderTypes.CreateAssociatedTokenAccount:
        case InstructionBuilderTypes.ReallocateConfidentialTransferAccount:
        case InstructionBuilderTypes.ConfigureConfidentialTransferAccount:
        case InstructionBuilderTypes.ApplyPendingBalance:
        case InstructionBuilderTypes.ConfidentialDeposit:
        case InstructionBuilderTypes.ConfidentialWithdraw:
        case InstructionBuilderTypes.ConfidentialTransfer:
        case InstructionBuilderTypes.VerifyPubkeyValidity:
        case InstructionBuilderTypes.VerifyEqualityProof:
        case InstructionBuilderTypes.VerifyValidityProof:
        case InstructionBuilderTypes.VerifyRangeProof:
        case InstructionBuilderTypes.VerifyRangeProofU64:
          this._ctInstructions.push(instruction);
          break;
        default:
          break;
      }
    }
  }

  /**
   * Add a CreateAssociatedTokenAccount (idempotent) instruction to the transaction.
   * CT enablement only — the ATA must exist before ConfigureAccount; add this
   * first when the ATA is not yet on-chain. For Token-2022 mints pass
   * `programId` so the ATA is created under the Token-2022 program.
   */
  createAta(params: AtaInit['params']): this {
    assert(params.mintAddress, 'Missing mintAddress param');
    assert(params.ataAddress, 'Missing ataAddress param');
    assert(params.ownerAddress, 'Missing ownerAddress param');
    assert(params.payerAddress, 'Missing payerAddress param');

    this._ctInstructions.push({
      type: InstructionBuilderTypes.CreateAssociatedTokenAccount,
      params,
    });
    // ConfigureAccount requires the ConfidentialTransferAccount extension, which an ATA does
    // not carry — Reallocate adds it and must run before ConfigureAccount.
    this._ctInstructions.push({
      type: InstructionBuilderTypes.ReallocateConfidentialTransferAccount,
      params: {
        tokenAddress: params.ataAddress,
        payerAddress: params.payerAddress,
        ownerAddress: params.ownerAddress,
        programId: params.programId,
        mintHasTransferFeeConfig: params.mintHasTransferFeeConfig,
      },
    });
    return this;
  }

  /**
   * Add a ConfigureAccount instruction to the transaction.
   * One-time ATA setup — registers the AES zero ciphertext and pending-balance counter; the
   * ElGamal pubkey is taken from the accompanying VerifyPubkeyValidity proof.
   */
  configureAccount(params: ConfigureConfidentialTransferAccount['params']): this {
    assert(params.tokenAddress, 'Missing tokenAddress param');
    assert(params.mintAddress, 'Missing mintAddress param');
    assert(params.authorityAddress, 'Missing authorityAddress param');
    assert(params.decryptableZeroBalance, 'Missing decryptableZeroBalance param');
    assert(params.maximumPendingBalanceCreditCounter, 'Missing maximumPendingBalanceCreditCounter param');

    this._ctInstructions.push({
      type: InstructionBuilderTypes.ConfigureConfidentialTransferAccount,
      params,
    });
    return this;
  }

  /**
   * Add an ApplyPendingBalance instruction to the transaction.
   * Credits pending balance into available balance. Idempotent (no-op if 0 pending).
   * In v1 transactions, this should always be instruction #1.
   */
  applyPendingBalance(params: ApplyPendingBalance['params']): this {
    assert(params.tokenAddress, 'Missing tokenAddress param');
    assert(params.authorityAddress, 'Missing authorityAddress param');
    assert(params.expectedPendingBalanceCreditCounter, 'Missing expectedPendingBalanceCreditCounter param');
    assert(params.newDecryptableAvailableBalance, 'Missing newDecryptableAvailableBalance param');

    this._ctInstructions.push({
      type: InstructionBuilderTypes.ApplyPendingBalance,
      params,
    });
    return this;
  }

  /**
   * Add a Deposit instruction to the transaction.
   * Moves public SPL tokens into confidential pending balance. No proof required.
   */
  confidentialDeposit(params: ConfidentialDeposit['params']): this {
    assert(params.tokenAddress, 'Missing tokenAddress param');
    assert(params.mintAddress, 'Missing mintAddress param');
    assert(params.authorityAddress, 'Missing authorityAddress param');
    assert(params.amount, 'Missing amount param');

    this._ctInstructions.push({
      type: InstructionBuilderTypes.ConfidentialDeposit,
      params,
    });
    return this;
  }

  /**
   * Add a Withdraw instruction to the transaction.
   * Moves confidential available balance to public balance.
   * Requires equality + range proof verification instructions.
   */
  confidentialWithdraw(params: ConfidentialWithdraw['params']): this {
    assert(params.tokenAddress, 'Missing tokenAddress param');
    assert(params.mintAddress, 'Missing mintAddress param');
    assert(params.authorityAddress, 'Missing authorityAddress param');
    assert(params.amount, 'Missing amount param');
    assert(params.newDecryptableAvailableBalance, 'Missing newDecryptableAvailableBalance param');

    this._ctInstructions.push({
      type: InstructionBuilderTypes.ConfidentialWithdraw,
      params,
    });
    return this;
  }

  /**
   * Add a confidential Transfer instruction to the transaction.
   * Requires equality + ciphertext validity + range proof verification instructions.
   */
  confidentialTransfer(params: ConfidentialTransfer['params']): this {
    assert(params.sourceTokenAddress, 'Missing sourceTokenAddress param');
    assert(params.mintAddress, 'Missing mintAddress param');
    assert(params.destinationTokenAddress, 'Missing destinationTokenAddress param');
    assert(params.authorityAddress, 'Missing authorityAddress param');
    assert(params.newSourceDecryptableAvailableBalance, 'Missing newSourceDecryptableAvailableBalance param');
    assert(params.transferAmountAuditorCiphertextLo, 'Missing transferAmountAuditorCiphertextLo param');
    assert(params.transferAmountAuditorCiphertextHi, 'Missing transferAmountAuditorCiphertextHi param');

    this._ctInstructions.push({
      type: InstructionBuilderTypes.ConfidentialTransfer,
      params,
    });
    return this;
  }

  /**
   * Add a VerifyPubkeyValidity proof instruction (used with ConfigureAccount).
   */
  verifyPubkeyValidity(params: VerifyPubkeyValidity['params']): this {
    this._ctInstructions.push({
      type: InstructionBuilderTypes.VerifyPubkeyValidity,
      params,
    });
    return this;
  }

  /**
   * Add a VerifyCiphertextCommitmentEquality proof instruction (used with Transfer and Withdraw).
   */
  verifyEqualityProof(params: VerifyEqualityProof['params']): this {
    this._ctInstructions.push({
      type: InstructionBuilderTypes.VerifyEqualityProof,
      params,
    });
    return this;
  }

  /**
   * Add a VerifyBatchedGroupedCiphertext3HandlesValidity proof instruction (used with Transfer).
   */
  verifyValidityProof(params: VerifyValidityProof['params']): this {
    this._ctInstructions.push({
      type: InstructionBuilderTypes.VerifyValidityProof,
      params,
    });
    return this;
  }

  /**
   * Add a VerifyBatchedRangeProofU128 proof instruction (used with Transfer).
   *
   * Withdraw's U64 range proof is selected automatically when it verifies a
   * {@link confidentialWithdraw} inline proof; use {@link verifyRangeProofU64}
   * directly only for a pre-verified (context state) withdraw proof, which is
   * built in its own transaction.
   *
   * The consuming CT instruction wins: an inline proof added here is re-typed to the
   * width its consumer's `rangeProofInstructionOffset` requires, and a proof whose
   * byte length disagrees with that width throws instead of reaching the wire.
   */
  verifyRangeProof(params: VerifyRangeProof['params']): this {
    this._ctInstructions.push({
      type: InstructionBuilderTypes.VerifyRangeProof,
      params,
    });
    return this;
  }

  /**
   * Add a VerifyBatchedRangeProofU64 proof instruction (used with Withdraw).
   *
   * The KMS returns a 936-byte proof for a withdraw, and the on-chain program
   * rejects it under Transfer's U128 discriminator.
   *
   * The consuming CT instruction wins: an inline proof added here is re-typed to the
   * width its consumer's `rangeProofInstructionOffset` requires, and a proof whose
   * byte length disagrees with that width throws instead of reaching the wire.
   */
  verifyRangeProofU64(params: VerifyRangeProofU64['params']): this {
    this._ctInstructions.push({
      type: InstructionBuilderTypes.VerifyRangeProofU64,
      params,
    });
    return this;
  }

  /**
   * Assign each inline range proof verification the width of the CT instruction
   * that consumes it: Withdraw verifies a BatchedRangeProofU64 (disc 6, 936-byte
   * proof), Transfer verifies a BatchedRangeProofU128 (disc 7, 1000-byte proof).
   *
   * SPL locates the proof at `currentIndex + rangeProofInstructionOffset`, so the
   * width is applied to exactly the instruction the consumer points at. A
   * pre-verified proof (offset 0, context state) lives in another transaction, and
   * a transaction that carries no inline proof at all (a single-instruction layout
   * build) has nothing to resolve — both are left as the caller built them.
   *
   * Fails closed otherwise: a consumer whose offset does not land on a range proof,
   * a proof whose byte length does not match its width, and one proof consumed at
   * two different widths are build errors rather than a silently invalid wire.
   */
  private resolveRangeProofWidths(instructions: InstructionParams[]): InstructionParams[] {
    const resolved = [...instructions];
    const widths = new Map<number, RangeProofWidth>();

    resolved.forEach((instruction, index) => {
      if (!isRangeProofConsumer(instruction)) {
        return;
      }
      const width = RANGE_PROOF_WIDTH_BY_CONSUMER[instruction.type];
      const offset = rangeProofOffset(instruction);
      // Offset 0 consumes a context-state proof verified in its own transaction.
      if (!offset) {
        return;
      }

      const proofIndex = index + offset;
      const proof = resolved[proofIndex];
      if (!proof || !isRangeProofInstruction(proof)) {
        if (!resolved.some(isRangeProofInstruction)) {
          return;
        }
        throw new BuildTransactionError(
          `${instruction.type} at instruction ${index} resolves its range proof to instruction ${proofIndex}, ` +
            'which is not a range proof verification instruction'
        );
      }

      const resolvedWidth = widths.get(proofIndex);
      if (resolvedWidth && resolvedWidth !== width) {
        throw new BuildTransactionError(
          `Range proof at instruction ${proofIndex} is consumed at both ${resolvedWidth} and ${width} width`
        );
      }
      widths.set(proofIndex, width);

      if (proof.params.proofData) {
        const proofLength = Buffer.from(proof.params.proofData, 'hex').length;
        const expectedLength = RANGE_PROOF_LENGTH_BY_WIDTH[width];
        if (proofLength !== expectedLength) {
          throw new BuildTransactionError(
            `Range proof at instruction ${proofIndex} is ${proofLength} bytes but ${instruction.type} requires ` +
              `a ${expectedLength}-byte proof`
          );
        }
      }

      resolved[proofIndex] = {
        type: width === 'u64' ? InstructionBuilderTypes.VerifyRangeProofU64 : InstructionBuilderTypes.VerifyRangeProof,
        params: proof.params,
      };
    });
    return resolved;
  }

  /** @inheritdoc */
  protected async buildImplementation(): Promise<Transaction> {
    assert(this._ctInstructions.length > 0, 'At least one confidential transfer instruction must be specified');

    if (this._version === 1) {
      return this.buildV1();
    }

    this._ctInstructions = this.resolveRangeProofWidths(this._ctInstructions);
    this._instructionsData = [...this._ctInstructions];

    return await super.buildImplementation();
  }

  /**
   * Build a v1 (SIMD-0296/0385) confidential transfer transaction.
   *
   * Assembles the CT instructions via the shared instruction factory, compiles
   * and serializes a v1 message with the inline transaction config, signs the
   * message bytes with the builder's signers, and stores the resulting wire
   * bytes for broadcast. Also populates a metadata-only SolTransaction so the
   * transaction JSON and input/output extraction remain usable.
   *
   * @returns {Transaction} The built transaction holding the v1 wire bytes
   */
  private buildV1(): Transaction {
    assert(this._sender, new BuildTransactionError('sender is required before building'));
    assert(this._recentBlockhash, new BuildTransactionError('recent blockhash is required before building'));
    assert(this._v1TransactionConfig, 'transactionConfig is required to build a v1 confidential transfer transaction');

    // ApplyPendingBalance must remain instruction #1 in v1 spend txs (it is idempotent),
    // regardless of the order the caller added instructions.
    this._ctInstructions = [
      ...this._ctInstructions.filter((i) => i.type === InstructionBuilderTypes.ApplyPendingBalance),
      ...this._ctInstructions.filter((i) => i.type !== InstructionBuilderTypes.ApplyPendingBalance),
    ];
    this._ctInstructions = this.resolveRangeProofWidths(this._ctInstructions);

    const instructions: TransactionInstruction[] = [];

    // Durable nonce: the AdvanceNonceAccount instruction MUST be part of the
    // message (a bare nonce hash without the instruction is invalid). It is
    // placed first, matching the v0 web3.js and v1 payment-builder convention.
    if (this._nonceInfo) {
      instructions.push(
        buildAdvanceNonceAccountInstruction(
          this._nonceInfo.params.walletNonceAddress,
          this._nonceInfo.params.authWalletAddress
        )
      );
    }

    for (const instruction of this._ctInstructions) {
      instructions.push(...solInstructionFactory(instruction, this._zkProofProgramId));
    }

    if (this._memo) {
      const memoData: Memo = {
        type: InstructionBuilderTypes.Memo,
        params: { memo: this._memo },
      };
      this._ctInstructions.push(memoData);
      instructions.push(...solInstructionFactory(memoData));
    }

    const feePayer = this._feePayer ? new PublicKey(this._feePayer) : new PublicKey(this._sender);
    const messageBytes = compileTransactionMessage({
      version: 1,
      instructions,
      feePayer,
      recentBlockhash: this._recentBlockhash,
      transactionConfig: this._v1TransactionConfig,
    });

    // Signer order comes from the compiled message: the first
    // numSignerAccounts static accounts are the required signers (fee payer
    // first, then the remaining signers in the compiled account order). Missing
    // signatures are zero-filled so unsigned/partial builds keep a valid wire
    // shape for the server-side sign path (not broadcastable until filled).
    const decoded = decodeV1Message(messageBytes);
    const signerAddresses = decoded.staticAccounts.slice(0, decoded.header.numSignerAccounts);

    const signatures: Uint8Array[] = [];
    for (const address of signerAddresses) {
      const keyPair = this._signers.find((signer) => signer.getKeys().pub === address);
      if (keyPair) {
        const secretKey = keyPair.getKeys(true).prv;
        assert(secretKey instanceof Uint8Array, 'Missing private key');
        signatures.push(nacl.sign.detached(messageBytes, secretKey));
        continue;
      }
      const additional = this.getAdditionalSignatures().find((sig) => sig.publicKey.pub === address);
      if (additional) {
        signatures.push(new Uint8Array(additional.signature));
        continue;
      }
      // Missing signature: zero-fill the slot so the wire shape stays valid
      // for partial-sign flows; the transaction is not broadcastable until
      // every required signer has a signature.
      signatures.push(new Uint8Array(64));
    }

    const v1Wire = serializeWireTransaction(messageBytes, signatures);

    this._transaction.v1TransactionBytes = v1Wire;
    this._transaction.v1MessageBytes = messageBytes;

    // Populate a metadata-only SolTransaction so toJson / loadInputsAndOutputs work.
    // The durable nonce is carried via nonceInfo, matching the v0 model.
    const metaTx = new SolTransaction();
    metaTx.feePayer = feePayer;
    metaTx.recentBlockhash = this._recentBlockhash;
    if (this._nonceInfo) {
      metaTx.nonceInfo = {
        nonce: this._recentBlockhash,
        nonceInstruction: buildAdvanceNonceAccountInstruction(
          this._nonceInfo.params.walletNonceAddress,
          this._nonceInfo.params.authWalletAddress
        ),
      };
    }
    metaTx.add(...instructions);
    this._transaction.solTransaction = metaTx;

    this._transaction.setTransactionType(this.transactionType);
    this._transaction.setInstructionsData(this._ctInstructions);
    this._transaction.loadInputsAndOutputs();

    return this._transaction;
  }
}
