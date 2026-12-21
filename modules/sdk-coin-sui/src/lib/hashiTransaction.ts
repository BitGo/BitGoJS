import { InvalidTransactionError, ParseTransactionError, TransactionRecipient, TransactionType } from '@bitgo/sdk-core';
import { BaseCoin as CoinConfig } from '@bitgo/statics';
import { HashiProgrammableTransaction, MethodNames, SuiTransaction, TransactionExplanation, TxData } from './iface';
import { Transaction } from './transaction';
import { getHashiConfig } from './hashi/config';
import { witnessProgramToHbtcRedeemAddress } from './hashi/bitcoin';
import { buildHashiMint, buildHashiRedeem, serializeProgrammable, unwrapInput } from './hashiCommands';
import { CallArg, normalizeSuiAddress, SuiObjectRef } from './mystenlab/types';
import { TransactionArgument, TransactionBlockInput, TransactionType as SuiCommand } from './mystenlab/builder';
import { isImmOrOwnedObj } from './utils';

export interface HashiMintOperation {
  kind: 'mint';
  /** Hashi package whose `deposit` is called */
  callPackageId: string;
  /** Bitcoin txid in explorer byte order, lowercase hex without a 0x prefix */
  btcTxid: string;
  /** Output index of the deposit UTXO in the Bitcoin tx */
  vout: number;
  /** Deposit amount in sats, a decimal string to avoid u64 precision loss */
  amountSats: string;
  /** Sui address that receives the minted hBTC */
  recipient: string;
}

export interface HashiRedeemOperation {
  kind: 'redeem';
  /** Hashi package whose `request_withdrawal` is called */
  callPackageId: string;
  /** hBTC redeemed in sats, a decimal string to avoid u64 precision loss */
  amountSats: string;
  /** Raw witness program of the Bitcoin destination (20 bytes for P2WPKH, 32 bytes for P2TR) */
  btcDestinationWitnessProgram: Uint8Array;
  /** hBTC in sats withdrawn from the sender's Sui address balance (BalanceWithdrawal), '0' if none */
  hbtcWithdrawnFromAddressBalance: string;
  /** hBTC coin objects owned by the sender that are spent as inputs, empty if funded from address balance only */
  hbtcCoinObjects: SuiObjectRef[];
}

export type HashiOperation = HashiMintOperation | HashiRedeemOperation;

type RawInput = CallArg | TransactionBlockInput;
type MoveCall = Extract<SuiCommand, { kind: 'MoveCall' }>;

const TXID_LENGTH = 32;
const SUI_ADDRESS_BYTES = 32;

function invalid(message: string): InvalidTransactionError {
  return new InvalidTransactionError(`Invalid Hashi transaction: ${message}`);
}

function pureBytes(inputs: CallArg[], arg: TransactionArgument | undefined, what: string): Buffer {
  if (!arg || arg.kind !== 'Input') {
    throw invalid(`${what} must be an input`);
  }
  const input = inputs[arg.index];
  if (!input || !('Pure' in input)) {
    throw invalid(`${what} must be a pure input`);
  }
  return Buffer.from(Array.from(input.Pure));
}

function moveCallAt(commands: SuiCommand[], index: number, method: MethodNames): MoveCall {
  const command = commands[index];
  if (!command || command.kind !== 'MoveCall' || !command.target.endsWith(method)) {
    throw invalid(`command ${index} must be a call to ${method}`);
  }
  return command;
}

function packageIdOf(call: MoveCall): string {
  return normalizeSuiAddress(call.target.split('::')[0]);
}

function parseMint(inputs: CallArg[], commands: SuiCommand[]): HashiMintOperation {
  if (commands.length !== 3) {
    throw invalid(`a mint must have exactly 3 commands, got ${commands.length}`);
  }
  const utxoId = moveCallAt(commands, 0, MethodNames.HashiUtxoId);
  const utxo = moveCallAt(commands, 1, MethodNames.HashiUtxo);
  const deposit = moveCallAt(commands, 2, MethodNames.HashiDeposit);

  const txid = pureBytes(inputs, utxoId.arguments[0], 'txid');
  const vout = pureBytes(inputs, utxoId.arguments[1], 'vout');
  const amount = pureBytes(inputs, utxo.arguments[1], 'amount');
  const derivationPath = pureBytes(inputs, utxo.arguments[2], 'recipient');
  if (txid.length !== TXID_LENGTH || vout.length !== 4 || amount.length !== 8) {
    throw invalid('txid, vout or amount has an unexpected length');
  }
  if (derivationPath.length !== 1 + SUI_ADDRESS_BYTES || derivationPath[0] !== 1) {
    throw invalid('recipient must be a Some(address)');
  }

  return {
    kind: 'mint',
    callPackageId: packageIdOf(deposit),
    btcTxid: Buffer.from(txid).reverse().toString('hex'),
    vout: vout.readUInt32LE(0),
    amountSats: amount.readBigUInt64LE(0).toString(),
    recipient: '0x' + derivationPath.subarray(1).toString('hex'),
  };
}

// Lenient on its own: assertCanonical rebuilds the transaction from these values and rejects any difference.
function parseRedeem(inputs: CallArg[], commands: SuiCommand[]): HashiRedeemOperation {
  const request = moveCallAt(commands, commands.length - 1, MethodNames.HashiRequestWithdrawal);

  const destination = pureBytes(inputs, request.arguments[3], 'bitcoin address');
  if (destination.length < 1 || destination[0] > 127 || destination[0] !== destination.length - 1) {
    throw invalid('bitcoin address must be a byte vector of at most 127 bytes');
  }
  if (destination.length - 1 !== 20 && destination.length - 1 !== 32) {
    throw invalid('bitcoin address must be a 20-byte (P2WPKH) or 32-byte (P2TR) witness program');
  }

  const hbtcCoinObjects: SuiObjectRef[] = [];
  let withdrawal: { reservation: { MaxAmountU64: string } } | undefined;
  for (const input of inputs) {
    if ('BalanceWithdrawal' in input) {
      withdrawal = input.BalanceWithdrawal;
    } else if ('Object' in input && isImmOrOwnedObj(input.Object)) {
      hbtcCoinObjects.push(input.Object.ImmOrOwned);
    }
  }
  const hbtcWithdrawnFromAddressBalance = withdrawal ? String(withdrawal.reservation.MaxAmountU64) : '0';

  let amountSats = hbtcWithdrawnFromAddressBalance;
  if (hbtcCoinObjects.length > 0) {
    const split = commands.find((command) => command.kind === 'SplitCoins');
    if (!split || split.kind !== 'SplitCoins') {
      throw invalid('a redeem funded by coins must split the amount to redeem');
    }
    const amount = pureBytes(inputs, split.amounts[0], 'amount');
    if (amount.length !== 8) {
      throw invalid('amount has an unexpected length');
    }
    amountSats = amount.readBigUInt64LE(0).toString();
  }

  return {
    kind: 'redeem',
    callPackageId: packageIdOf(request),
    amountSats,
    btcDestinationWitnessProgram: new Uint8Array(destination.subarray(1)),
    hbtcWithdrawnFromAddressBalance,
    hbtcCoinObjects,
  };
}

/** Reads the Hashi mint or redeem parameters out of a programmable transaction. */
function parseHashiOperation(tx: HashiProgrammableTransaction): HashiOperation {
  const inputs = (tx.inputs as RawInput[]).map(unwrapInput);
  const commands = tx.transactions as SuiCommand[];
  if (commands.some((command) => command.kind === 'MoveCall' && command.target.endsWith(MethodNames.HashiDeposit))) {
    return parseMint(inputs, commands);
  }
  return parseRedeem(inputs, commands);
}

/**
 * Accepts a transaction only when it targets the pinned Hashi package and rebuilding it from its parsed
 * parameters reproduces the same bytes, which rejects any extra command, input or argument.
 */
function assertCanonical(
  suiTransaction: SuiTransaction<HashiProgrammableTransaction>,
  coinConfig: Readonly<CoinConfig>
): void {
  const operation = parseHashiOperation(suiTransaction.tx);
  const config = getHashiConfig(coinConfig.network.type);
  const packageId = normalizeSuiAddress(config.originalPackageId);
  if (operation.callPackageId !== packageId) {
    throw invalid(`calls package ${operation.callPackageId}, expected ${config.originalPackageId}`);
  }
  const rebuilt =
    operation.kind === 'mint'
      ? buildHashiMint(packageId, config, {
          btcTxid: operation.btcTxid,
          vout: operation.vout,
          amountSats: BigInt(operation.amountSats),
          recipient: operation.recipient,
        })
      : buildHashiRedeem(
          packageId,
          config,
          suiTransaction.sender,
          {
            amountSats: BigInt(operation.amountSats),
            btcDestinationWitnessProgram: operation.btcDestinationWitnessProgram,
          },
          operation.hbtcCoinObjects,
          BigInt(operation.hbtcWithdrawnFromAddressBalance)
        ).tx;
  if (Buffer.compare(serializeProgrammable(rebuilt), serializeProgrammable(suiTransaction.tx)) !== 0) {
    throw invalid('not a canonical Hashi mint or redeem');
  }
}

export class HashiTransaction extends Transaction<HashiProgrammableTransaction> {
  constructor(_coinConfig: Readonly<CoinConfig>) {
    super(_coinConfig);
  }

  /** Only a canonical Hashi mint or redeem can be set, however the transaction got here. */
  setSuiTransaction(tx: SuiTransaction<HashiProgrammableTransaction>): void {
    assertCanonical(tx, this._coinConfig);
    super.setSuiTransaction(tx);
  }

  get operation(): HashiOperation {
    if (!this._suiTransaction) {
      throw new InvalidTransactionError('empty transaction');
    }
    return parseHashiOperation(this._suiTransaction.tx);
  }

  /** @inheritdoc */
  toJson(): TxData {
    if (!this._suiTransaction) {
      throw new ParseTransactionError('Empty transaction');
    }

    const tx = this._suiTransaction;
    const operation = this.operation;
    return {
      id: this.id,
      sender: tx.sender,
      kind: { ProgrammableTransaction: tx.tx },
      gasData: tx.gasData,
      expiration: tx.expiration ?? { None: null },
      inputObjects: operation.kind === 'redeem' ? operation.hbtcCoinObjects : undefined,
      fundsInAddressBalance: tx.fundsInAddressBalance,
    };
  }

  /** @inheritDoc */
  explainTransaction(): TransactionExplanation {
    const operation = this.operation;
    return {
      displayOrder: ['id', 'outputs', 'outputAmount', 'changeOutputs', 'changeAmount', 'fee', 'type'],
      id: this.id,
      outputs: this.recipients(operation),
      outputAmount: operation.amountSats,
      changeOutputs: [],
      changeAmount: '0',
      fee: { fee: this.suiTransaction.gasData.budget.toString() },
      type: this.type,
    };
  }

  /** @inheritdoc */
  loadInputsAndOutputs(): void {
    if (!this._suiTransaction) {
      return;
    }
    const operation = this.operation;
    const config = getHashiConfig(this._coinConfig.network.type);
    const coin = config.hbtcTokenName;
    if (operation.kind === 'mint') {
      // A mint only registers the Bitcoin deposit with Hashi, which mints the hBTC in a later transaction of its
      // own, so this transaction moves no hBTC.
      this._inputs = [];
      this._outputs = [];
      return;
    }
    // A redeem hands the hBTC to Hashi, which burns it and pays the Bitcoin destination in a Bitcoin transaction of
    // its own. The destination on Sui is therefore the Hashi object, not the Bitcoin address, which explainTransaction
    // still lists.
    this._inputs = [{ address: this._suiTransaction.sender, value: operation.amountSats, coin }];
    this._outputs = [
      {
        address: config.hashiObject.objectId,
        value: operation.amountSats,
        coin,
      },
    ];
  }

  /** @inheritdoc */
  fromRawTransaction(rawTransaction: string): void {
    const suiTransaction = Transaction.deserializeSuiTransaction(
      rawTransaction
    ) as SuiTransaction<HashiProgrammableTransaction>;
    this.setSuiTransaction(suiTransaction);
    this._type = TransactionType.ContractCall;
    this._id = this._suiTransaction.id;
    this.loadInputsAndOutputs();
  }

  /** @inheritdoc */
  getTxData(): TxData {
    if (!this._suiTransaction) {
      throw new InvalidTransactionError('empty transaction');
    }
    const inputs = (this._suiTransaction.tx.inputs as RawInput[]).map(unwrapInput);
    return {
      sender: this._suiTransaction.sender,
      expiration: this._suiTransaction.expiration ?? { None: null },
      gasData: this._suiTransaction.gasData,
      kind: {
        ProgrammableTransaction: {
          inputs,
          transactions: this._suiTransaction.tx.transactions,
        } as HashiProgrammableTransaction,
      },
    };
  }

  /**
   * A mint names the recipient that Hashi later mints the hBTC to; a redeem pays the Bitcoin destination, rebuilt as
   * a bech32 address from the witness program on the configured network. Used for the explanation only: a redeem's
   * `outputs` name the Hashi object, which receives the hBTC on Sui.
   */
  private recipients(operation: HashiOperation): TransactionRecipient[] {
    return operation.kind === 'mint'
      ? [{ address: operation.recipient, amount: operation.amountSats }]
      : [
          {
            address: witnessProgramToHbtcRedeemAddress(operation.btcDestinationWitnessProgram, this._coinConfig),
            amount: operation.amountSats,
          },
        ];
  }
}
