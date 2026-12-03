import { HashiProgrammableTransaction, MethodNames } from './iface';
import { HashiConfig, HashiSharedObjectRef } from './hashi/config';
import { CallArg, SuiObjectRef } from './mystenlab/types';
import {
  builder,
  Inputs,
  TransactionArgument,
  TransactionBlock as ProgrammingTransactionBlockBuilder,
  TransactionBlockInput,
} from './mystenlab/builder';
import { TRANSACTION_DATA_MAX_SIZE } from './mystenlab/builder/TransactionDataBlock';

export interface HashiMintInput {
  btcTxid: string;
  vout: number;
  amountSats: bigint;
  recipient: string;
}

export interface HashiRedeemInput {
  amountSats: bigint;
  btcDestinationWitnessProgram: Uint8Array;
}

/** Inputs are `TransactionBlockInput` wrappers while building and plain `CallArg`s once deserialized. */
export function unwrapInput(input: CallArg | TransactionBlockInput): CallArg {
  return 'kind' in input && input.kind === 'Input' ? (input.value as CallArg) : (input as CallArg);
}

export function serializeProgrammable(tx: HashiProgrammableTransaction): Uint8Array {
  return builder
    .ser(
      'ProgrammableTransaction',
      {
        inputs: (tx.inputs as Parameters<typeof unwrapInput>[0][]).map(unwrapInput),
        transactions: tx.transactions,
      },
      { maxSize: TRANSACTION_DATA_MAX_SIZE }
    )
    .toBytes();
}

function sharedObject(txBuilder: ProgrammingTransactionBlockBuilder, ref: HashiSharedObjectRef): TransactionArgument {
  return txBuilder.object(Inputs.SharedObjectRef(ref));
}

function toProgrammable(txBuilder: ProgrammingTransactionBlockBuilder): HashiProgrammableTransaction {
  const txData = txBuilder.blockData;
  return { inputs: [...txData.inputs], transactions: [...txData.transactions] } as HashiProgrammableTransaction;
}

/** utxo::utxo_id(txid, vout) -> utxo::utxo(utxo_id, amount, Some(recipient)) -> deposit::deposit(hashi, utxo, clock) */
export function buildHashiMint(
  packageId: string,
  config: HashiConfig,
  mint: HashiMintInput
): HashiProgrammableTransaction {
  const txBuilder = new ProgrammingTransactionBlockBuilder();
  const [utxoId] = txBuilder.moveCall({
    target: `${packageId}${MethodNames.HashiUtxoId}`,
    arguments: [txBuilder.pure(Buffer.from(mint.btcTxid, 'hex').reverse()), txBuilder.pure(mint.vout, 'u32')],
  });
  // Option<address> is encoded by hand as the Some tag followed by the 32 address bytes
  const recipient = Buffer.concat([Buffer.from([1]), Buffer.from(mint.recipient.slice(2), 'hex')]);
  const [utxo] = txBuilder.moveCall({
    target: `${packageId}${MethodNames.HashiUtxo}`,
    arguments: [utxoId, txBuilder.pure(mint.amountSats, 'u64'), txBuilder.pure(new Uint8Array(recipient))],
  });
  txBuilder.moveCall({
    target: `${packageId}${MethodNames.HashiDeposit}`,
    arguments: [sharedObject(txBuilder, config.hashiObject), utxo, sharedObject(txBuilder, config.clockObject)],
  });
  return toProgrammable(txBuilder);
}

/**
 * Redeem from the address balance only:
 *   balance::redeem_funds<BTC>(withdrawal(amount)) -> withdraw::request_withdrawal(hashi, clock, balance, address)
 *
 * Redeem from coins, optionally with the address balance:
 *   [coin::redeem_funds<BTC>(withdrawal(addressBalance))] -> MergeCoins -> SplitCoins(amount) ->
 *   coin::into_balance -> coin::send_funds(rest, sender) ->
 *   withdraw::request_withdrawal(hashi, clock, balance, address)
 *
 * `withdrawn` is the amount taken from the sender's address balance.
 */
export function buildHashiRedeem(
  packageId: string,
  config: HashiConfig,
  sender: string,
  redeem: HashiRedeemInput,
  inputObjects: SuiObjectRef[],
  addressBalance: bigint
): { tx: HashiProgrammableTransaction; withdrawn: bigint } {
  const txBuilder = new ProgrammingTransactionBlockBuilder();
  const { balance, withdrawn } =
    inputObjects.length > 0
      ? balanceFromCoins(txBuilder, config.hbtcCoinType, redeem.amountSats, sender, inputObjects, addressBalance)
      : balanceFromAddressBalance(txBuilder, config.hbtcCoinType, redeem.amountSats);

  const destination = builder.ser('vector<u8>', Array.from(redeem.btcDestinationWitnessProgram)).toBytes();
  txBuilder.moveCall({
    target: `${packageId}${MethodNames.HashiRequestWithdrawal}`,
    arguments: [
      sharedObject(txBuilder, config.hashiObject),
      sharedObject(txBuilder, config.clockObject),
      balance,
      txBuilder.pure(destination),
    ],
  });
  return { tx: toProgrammable(txBuilder), withdrawn };
}

/** Withdraws exactly the redeemed amount from the sender's address balance as a Balance. */
function balanceFromAddressBalance(
  txBuilder: ProgrammingTransactionBlockBuilder,
  coinType: string,
  amount: bigint
): { balance: TransactionArgument; withdrawn: bigint } {
  const [balance] = txBuilder.moveCall({
    target: `0x2${MethodNames.BalanceRedeemFunds}`,
    typeArguments: [coinType],
    arguments: [txBuilder.withdrawal({ amount, type: coinType })],
  });
  return { balance, withdrawn: amount };
}

/**
 * Merges the coin objects, plus the address balance in full when set, splits off the redeemed amount as a
 * Balance and sends whatever is left back to the sender.
 */
function balanceFromCoins(
  txBuilder: ProgrammingTransactionBlockBuilder,
  coinType: string,
  amount: bigint,
  sender: string,
  inputObjects: SuiObjectRef[],
  addressBalance: bigint
): { balance: TransactionArgument; withdrawn: bigint } {
  const pool: TransactionArgument[] = inputObjects.map((object) => txBuilder.object(Inputs.ObjectRef(object)));
  if (addressBalance > BigInt(0)) {
    const [addressCoin] = txBuilder.moveCall({
      target: `0x2${MethodNames.RedeemFunds}`,
      typeArguments: [coinType],
      arguments: [txBuilder.withdrawal({ amount: addressBalance, type: coinType })],
    });
    pool.push(addressCoin);
  }
  const merged = pool[0];
  if (pool.length > 1) {
    txBuilder.mergeCoins(merged, pool.slice(1));
  }
  const [split] = txBuilder.splitCoins(merged, [txBuilder.pure(amount, 'u64')]);
  const [balance] = txBuilder.moveCall({
    target: `0x2${MethodNames.CoinIntoBalance}`,
    typeArguments: [coinType],
    arguments: [split],
  });
  // Whatever is left of the merged coins goes back to the sender's address balance
  txBuilder.moveCall({
    target: `0x2${MethodNames.CoinSendFunds}`,
    typeArguments: [coinType],
    arguments: [merged, txBuilder.pure(sender, 'address')],
  });
  return { balance, withdrawn: addressBalance };
}
