import assert from 'assert';
import should from 'should';
import { coins } from '@bitgo/statics';
import { TransactionType } from '@bitgo/sdk-core';
import { getBuilderFactory } from '../getBuilderFactory';
import * as testData from '../../resources/sui';
import { mainnetHashiObjectFields, testnetHashiObjectFields } from '../../resources/hashiObject';
import { hashiDepositAddressVectors } from '../../resources/hashiDepositAddressVectors';
import { HashiBuilder, HashiTransaction, Hashi } from '../../../src/lib';
import { HashiProgrammableTransaction, SuiTransactionType } from '../../../src/lib/iface';
import { unwrapInput } from '../../../src/lib/hashiCommands';
import { CallArg } from '../../../src/lib/mystenlab/types';
import utils from '../../../src/lib/utils';
import { Transaction } from '../../../src/lib/transaction';

const HASHI_TESTNET_CONFIG = Hashi.getHashiTestnetConfig();
const HASHI_MAINNET_CONFIG = Hashi.getHashiMainnetConfig();

const GENESIS_CHAIN_ID = '4btiuiMPvEENsttpZC7CZ53DruC3MAgfznDbASZ7DR6S';
const P2WPKH = 'tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx';
const P2WPKH_PROGRAM = '751e76e8199196d454941c45d1b3a323f1433bd6';
const P2TR = hashiDepositAddressVectors[0].address.signet;
const MAINNET_P2WPKH = 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4';
const MAINNET_P2TR = hashiDepositAddressVectors[0].address.mainnet;
const BTC_TXID = Array.from({ length: 32 }, (_, i) => (i + 1).toString(16).padStart(2, '0')).join('');
const ORIGINAL_PACKAGE = HASHI_TESTNET_CONFIG.originalPackageId;

const expiration = {
  ValidDuring: {
    minEpoch: { Some: 1156 },
    maxEpoch: { Some: 1157 },
    minTimestamp: { None: null },
    maxTimestamp: { None: null },
    chain: GENESIS_CHAIN_ID,
    nonce: 12345678,
  },
};

const gasDataNoPayment = { ...testData.gasData, payment: [] };

type Arg = { kind: string; index: number };
type Command = { kind: string; target?: string; typeArguments?: string[]; arguments?: Arg[] };

// HashiTransaction.setSuiTransaction rejects non-canonical transactions, so tampering goes through the base class
const setUnchecked = (tx: HashiTransaction, suiTx: HashiTransaction['suiTransaction']): void =>
  Transaction.prototype.setSuiTransaction.call(tx, suiTx);

const commandsOf = (tx: { suiTransaction: { tx: HashiProgrammableTransaction } }): Command[] =>
  tx.suiTransaction.tx.transactions as unknown as Command[];

const inputsOf = (tx: { suiTransaction: { tx: HashiProgrammableTransaction } }): CallArg[] =>
  (tx.suiTransaction.tx.inputs as Parameters<typeof unwrapInput>[0][]).map(unwrapInput);

const pureOf = (inputs: CallArg[], arg: Arg | undefined): Buffer => {
  const input = inputs[(arg as Arg).index];
  assert('Pure' in input);
  return Buffer.from(input.Pure);
};

const sharedOf = (inputs: CallArg[], arg: Arg): Record<string, unknown> => {
  const input = inputs[arg.index];
  assert('Object' in input && 'Shared' in input.Object);
  return input.Object.Shared as unknown as Record<string, unknown>;
};

const u64 = (value: bigint): Buffer => {
  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64LE(value);
  return buffer;
};

describe('Sui Hashi Builder', () => {
  const factory = getBuilderFactory('tsui');
  const coinCoin = testData.generateObjects(2);
  const coinTypeSuffix = '::btc::BTC';

  const baseBuilder = (): HashiBuilder =>
    factory
      .getHashiBuilder()
      .sender(testData.sender.address)
      .gasData(testData.gasData)
      .hashiObject(testnetHashiObjectFields);

  const mintBuilder = (): HashiBuilder =>
    baseBuilder().mint({
      btcTxid: BTC_TXID,
      vout: 3,
      amountSats: '100000',
      recipient: testData.recipients[0].address,
    });

  const redeemBuilder = (btcAddress = P2WPKH): HashiBuilder => baseBuilder().redeem({ amountSats: '5000', btcAddress });

  const assertRoundTrip = async (builder: HashiBuilder): Promise<{ raw: string; tx: HashiTransaction }> => {
    const tx = (await builder.build()) as HashiTransaction;
    const raw = tx.toBroadcastFormat();
    should.equal(utils.isValidRawTransaction(raw), true);
    const rebuilder = factory.from(raw);
    rebuilder.addSignature({ pub: testData.sender.publicKey }, Buffer.from(testData.sender.signatureHex));
    const rebuilt = await rebuilder.build();
    rebuilt.toBroadcastFormat().should.equal(raw);
    return { raw, tx };
  };

  const targetsOf = (commands: Command[]): string[] =>
    commands.map((c) => (c.kind === 'MoveCall' ? (c.target as string).split('::').slice(1).join('::') : c.kind));

  describe('Mint', () => {
    it('should build the three-call mint and rebuild it to identical bytes', async function () {
      const { tx } = await assertRoundTrip(mintBuilder());

      tx.type.should.equal(TransactionType.ContractCall);
      tx.suiTransaction.type.should.equal(SuiTransactionType.HashiMint);
      const commands = commandsOf(tx);
      targetsOf(commands).should.deepEqual(['utxo::utxo_id', 'utxo::utxo', 'deposit::deposit']);
      commands.forEach((command) => {
        command.kind.should.equal('MoveCall');
        (command.target as string).startsWith(`${ORIGINAL_PACKAGE}::`).should.be.true();
      });
    });

    it('should encode the txid reversed, the vout as u32, the amount as u64 and the recipient as Some(address)', async function () {
      const tx = (await mintBuilder().build()) as HashiTransaction;
      const commands = commandsOf(tx);
      const inputs = inputsOf(tx);

      pureOf(inputs, commands[0].arguments?.[0])
        .toString('hex')
        .should.equal(Buffer.from(BTC_TXID, 'hex').reverse().toString('hex'));
      pureOf(inputs, commands[0].arguments?.[1]).should.deepEqual(Buffer.from([3, 0, 0, 0]));
      commands[1].arguments?.[0].should.deepEqual({ kind: 'NestedResult', index: 0, resultIndex: 0 });
      pureOf(inputs, commands[1].arguments?.[1]).should.deepEqual(u64(BigInt(100000)));
      pureOf(inputs, commands[1].arguments?.[2])
        .toString('hex')
        .should.equal('01' + testData.recipients[0].address.slice(2));
    });

    it('should pass the pinned Hashi object as mutable and the clock as immutable shared objects', async function () {
      const tx = (await mintBuilder().build()) as HashiTransaction;
      const commands = commandsOf(tx);
      const inputs = inputsOf(tx);
      const deposit = commands[2].arguments as Arg[];

      deposit[1].should.deepEqual({ kind: 'NestedResult', index: 1, resultIndex: 0 });
      sharedOf(inputs, deposit[0]).should.deepEqual({
        objectId: HASHI_TESTNET_CONFIG.hashiObject.objectId,
        initialSharedVersion: 1,
        mutable: true,
      });
      sharedOf(inputs, deposit[2]).should.deepEqual({
        objectId: HASHI_TESTNET_CONFIG.clockObject.objectId,
        initialSharedVersion: 1,
        mutable: false,
      });
    });

    it('should accept an explorer txid in upper case', async function () {
      const lower = (await mintBuilder().build()) as HashiTransaction;
      const upper = (await baseBuilder()
        .mint({
          btcTxid: BTC_TXID.toUpperCase(),
          vout: 3,
          amountSats: '100000',
          recipient: testData.recipients[0].address,
        })
        .build()) as HashiTransaction;
      upper.toBroadcastFormat().should.equal(lower.toBroadcastFormat());
    });

    it('should preserve the ValidDuring expiration through build and rebuild', async function () {
      const builder = mintBuilder().gasData(gasDataNoPayment).expiration(expiration);
      const { raw, tx } = await assertRoundTrip(builder);

      const rebuilt = (await factory.from(raw).build()) as HashiTransaction;
      const restored = (rebuilt.toJson().expiration as { ValidDuring: typeof expiration.ValidDuring }).ValidDuring;
      Number(restored.minEpoch.Some).should.equal(1156);
      Number(restored.maxEpoch.Some).should.equal(1157);
      restored.chain.should.equal(GENESIS_CHAIN_ID);
      restored.nonce.should.equal(12345678);
      tx.suiTransaction.gasData.payment.length.should.equal(0);
    });

    it('should report the id of the built transaction in toJson', async function () {
      const tx = (await mintBuilder().build()) as HashiTransaction;
      should.equal(tx.toJson().id, tx.id);

      const rebuilt = (await factory
        .from(tx.toBroadcastFormat())
        .gasData({ ...testData.gasData, budget: testData.gasData.budget + 1 })
        .build()) as HashiTransaction;
      rebuilt.id.should.not.equal(tx.id);
      should.equal(rebuilt.toJson().id, rebuilt.id);
    });

    it('should explain a mint as a payment of the amount to the recipient', async function () {
      const { raw } = await assertRoundTrip(mintBuilder());
      const rebuilt = (await factory.from(raw).build()) as HashiTransaction;
      const explanation = rebuilt.explainTransaction();

      explanation.outputs.should.deepEqual([{ address: testData.recipients[0].address, amount: '100000' }]);
      explanation.outputAmount.should.equal('100000');
      rebuilt.type.should.equal(TransactionType.ContractCall);
    });

    it('should report no inputs or outputs for a mint, which moves no hBTC itself', async function () {
      const built = (await mintBuilder().build()) as HashiTransaction;
      built.inputs.should.deepEqual([]);
      built.outputs.should.deepEqual([]);

      const rebuilt = (await factory.from(built.toBroadcastFormat()).build()) as HashiTransaction;
      rebuilt.inputs.should.deepEqual([]);
      rebuilt.outputs.should.deepEqual([]);

      const deserialized = new HashiTransaction(coins.get('tsui'));
      deserialized.fromRawTransaction(built.toBroadcastFormat());
      deserialized.inputs.should.deepEqual([]);
      deserialized.outputs.should.deepEqual([]);
    });

    it('should reject invalid mint params', function () {
      const mint = (overrides: Record<string, unknown>) => () =>
        baseBuilder().mint({
          btcTxid: BTC_TXID,
          vout: 0,
          amountSats: '1',
          recipient: testData.recipients[0].address,
          ...overrides,
        });

      should(mint({ btcTxid: 'abcd' })).throw(/Invalid btcTxid/);
      should(mint({ btcTxid: 'zz'.repeat(32) })).throw(/Invalid btcTxid/);
      should(mint({ vout: -1 })).throw(/Invalid vout/);
      should(mint({ vout: 1.5 })).throw(/Invalid vout/);
      should(mint({ vout: 2 ** 32 })).throw(/Invalid vout/);
      should(mint({ amountSats: '0' })).throw(/greater than zero/);
      should(mint({ amountSats: '-5' })).throw(/Invalid amountSats/);
      should(mint({ amountSats: '1.5' })).throw(/Invalid amountSats/);
      should(mint({ amountSats: '18446744073709551616' })).throw(/u64/);
      should(mint({ recipient: 'not-an-address' })).throw(/Invalid recipient/);
      should(mint({ recipient: '0x1' })).throw(/Invalid recipient/);
      should(mint({ recipient: '0x' + '00'.repeat(32) })).throw(/Invalid recipient/);
      should(mint({ recipient: '0x' + '00'.repeat(31) + '01' })).throw(/Invalid recipient/);
      should(mint({ recipient: '0x' + '00'.repeat(31) + 'ff' })).throw(/Invalid recipient/);
      should(mint({ recipient: '0x' + '00'.repeat(30) + '0100' })).not.throw();
      should(() => baseBuilder().mint(undefined as never)).throw(/mint params are required/);
    });

    it('should accept the largest u64 amount', async function () {
      const tx = (await baseBuilder()
        .mint({ btcTxid: BTC_TXID, vout: 0, amountSats: '18446744073709551615', recipient: testData.sender.address })
        .build()) as HashiTransaction;
      pureOf(inputsOf(tx), commandsOf(tx)[1].arguments?.[1]).toString('hex').should.equal('ff'.repeat(8));
    });

    it('should reject coin or address balance funding on a mint', async function () {
      await mintBuilder()
        .inputObjects(coinCoin)
        .build()
        .should.be.rejectedWith(/a mint takes no input objects/);
      await mintBuilder()
        .fundsInAddressBalance('10')
        .build()
        .should.be.rejectedWith(/a mint takes no input objects/);
    });
  });

  describe('Redeem', () => {
    const withExpiration = (builder: HashiBuilder): HashiBuilder =>
      builder.gasData(gasDataNoPayment).expiration(expiration);

    it('should redeem from the address balance only', async function () {
      const { tx } = await assertRoundTrip(withExpiration(redeemBuilder().fundsInAddressBalance('9000')));

      tx.suiTransaction.type.should.equal(SuiTransactionType.HashiRedeem);
      tx.type.should.equal(TransactionType.ContractCall);
      const commands = commandsOf(tx);
      targetsOf(commands).should.deepEqual(['balance::redeem_funds', 'withdraw::request_withdrawal']);
      commands[0].typeArguments?.should.deepEqual([HASHI_TESTNET_CONFIG.hbtcCoinType]);

      // exactly the redeemed amount is withdrawn, not the whole address balance
      const withdrawals = inputsOf(tx).filter((input) => 'BalanceWithdrawal' in input);
      withdrawals.length.should.equal(1);
      String(
        (withdrawals[0] as { BalanceWithdrawal: { reservation: { MaxAmountU64: string } } }).BalanceWithdrawal
          .reservation.MaxAmountU64
      ).should.equal('5000');
    });

    it('should redeem from coins', async function () {
      const { tx } = await assertRoundTrip(redeemBuilder().inputObjects(coinCoin));

      const commands = commandsOf(tx);
      targetsOf(commands).should.deepEqual([
        'MergeCoins',
        'SplitCoins',
        'coin::into_balance',
        'coin::send_funds',
        'withdraw::request_withdrawal',
      ]);
      commands[2].arguments?.[0].should.deepEqual({ kind: 'NestedResult', index: 1, resultIndex: 0 });
      // the leftover is the destination coin of the merge, the split pays the redeemed amount
      (commands[3].arguments as Arg[])[0].index.should.equal(0);
      commands[4].arguments?.[2].should.deepEqual({ kind: 'NestedResult', index: 2, resultIndex: 0 });

      const inputs = inputsOf(tx);
      inputs.some((input) => 'BalanceWithdrawal' in input).should.be.false();
      const split = commands[1] as unknown as { amounts: Arg[] };
      pureOf(inputs, split.amounts[0]).should.deepEqual(u64(BigInt(5000)));
      // the leftover goes back to the sender
      const sendFunds = commands[3].arguments as Arg[];
      pureOf(inputs, sendFunds[1]).toString('hex').should.equal(testData.sender.address.slice(2));
      tx.toJson().inputObjects?.length.should.equal(2);
    });

    it('should redeem from a single coin without merging', async function () {
      const { tx } = await assertRoundTrip(redeemBuilder().inputObjects([coinCoin[0]]));
      targetsOf(commandsOf(tx)).should.deepEqual([
        'SplitCoins',
        'coin::into_balance',
        'coin::send_funds',
        'withdraw::request_withdrawal',
      ]);
    });

    it('should redeem from enough coins to exceed the default BCS buffer and rebuild it to identical bytes', async function () {
      const { tx } = await assertRoundTrip(withExpiration(redeemBuilder().inputObjects(testData.generateObjects(12))));

      tx.suiTransaction.type.should.equal(SuiTransactionType.HashiRedeem);
      inputsOf(tx)
        .filter((input) => 'Object' in input && 'ImmOrOwned' in input.Object)
        .should.have.length(12);
    });

    it('should redeem from coins and the address balance', async function () {
      const { tx } = await assertRoundTrip(
        withExpiration(redeemBuilder().inputObjects(coinCoin).fundsInAddressBalance('300'))
      );

      const commands = commandsOf(tx);
      targetsOf(commands).should.deepEqual([
        'coin::redeem_funds',
        'MergeCoins',
        'SplitCoins',
        'coin::into_balance',
        'coin::send_funds',
        'withdraw::request_withdrawal',
      ]);
      commands[0].typeArguments?.should.deepEqual([HASHI_TESTNET_CONFIG.hbtcCoinType]);
      const withdrawal = inputsOf(tx).find((input) => 'BalanceWithdrawal' in input) as {
        BalanceWithdrawal: { reservation: { MaxAmountU64: string } };
      };
      String(withdrawal.BalanceWithdrawal.reservation.MaxAmountU64).should.equal('300');
      tx.suiTransaction.fundsInAddressBalance?.should.equal('300');
    });

    it('should send the raw witness program as the destination for P2WPKH and P2TR', async function () {
      const p2wpkh = (await redeemBuilder(P2WPKH).fundsInAddressBalance('5000').build()) as HashiTransaction;
      const p2tr = (await redeemBuilder(P2TR).fundsInAddressBalance('5000').build()) as HashiTransaction;

      for (const [tx, length] of [
        [p2wpkh, 20],
        [p2tr, 32],
      ] as const) {
        const commands = commandsOf(tx);
        const destination = pureOf(inputsOf(tx), commands[commands.length - 1].arguments?.[3]);
        destination[0].should.equal(length);
        destination.length.should.equal(length + 1);
      }
      pureOf(inputsOf(p2wpkh), commandsOf(p2wpkh)[1].arguments?.[3])
        .subarray(1)
        .toString('hex')
        .should.equal(P2WPKH_PROGRAM);
    });

    it('should pass the pinned Hashi object, the clock and the balance to request_withdrawal', async function () {
      const tx = (await redeemBuilder().fundsInAddressBalance('5000').build()) as HashiTransaction;
      const commands = commandsOf(tx);
      const args = commands[1].arguments as Arg[];
      const inputs = inputsOf(tx);

      sharedOf(inputs, args[0]).should.deepEqual({
        objectId: HASHI_TESTNET_CONFIG.hashiObject.objectId,
        initialSharedVersion: 1,
        mutable: true,
      });
      sharedOf(inputs, args[1]).should.deepEqual({
        objectId: HASHI_TESTNET_CONFIG.clockObject.objectId,
        initialSharedVersion: 1,
        mutable: false,
      });
      args[2].should.deepEqual({ kind: 'NestedResult', index: 0, resultIndex: 0 });
    });

    it('should explain a redeem with the Bitcoin destination and report the hBTC as moving to Hashi', async function () {
      const { raw } = await assertRoundTrip(redeemBuilder().inputObjects(coinCoin));
      const rebuilt = (await factory.from(raw).build()) as HashiTransaction;

      rebuilt.explainTransaction().outputs.should.deepEqual([{ address: P2WPKH, amount: '5000' }]);
      rebuilt.inputs.should.deepEqual([{ address: testData.sender.address, value: '5000', coin: 'tsui:hbtc' }]);
      rebuilt.outputs.should.deepEqual([
        { address: HASHI_TESTNET_CONFIG.hashiObject.objectId, value: '5000', coin: 'tsui:hbtc' },
      ]);
    });

    it('should reject missing or invalid redeem params', function () {
      should(() => baseBuilder().redeem(undefined as never)).throw(/redeem params are required/);
      should(() => baseBuilder().redeem({ amountSats: '5000', btcAddress: '' })).throw(/btcAddress is required/);
      should(() => baseBuilder().redeem({ amountSats: '0', btcAddress: P2WPKH })).throw(/greater than zero/);
      should(() => baseBuilder().redeem({ amountSats: 'abc', btcAddress: P2WPKH })).throw(/Invalid amountSats/);
      should(() =>
        baseBuilder().redeem({ amountSats: '5000', btcAddress: 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4' })
      ).throw();
      should(() => baseBuilder().fundsInAddressBalance('-1')).throw(/Invalid fundsInAddressBalance/);
      should(() => baseBuilder().inputObjects([{ objectId: '0x1' } as never])).throw(/invalid or missing version/);
      should(() => baseBuilder().fundsInAddressBalance('18446744073709551616')).throw(/u64/);
      should(() => baseBuilder().inputObjects([])).throw(/inputObjects must not be empty/);
      should(() => baseBuilder().inputObjects([coinCoin[0], coinCoin[0]])).throw(/input objects must be unique/);
    });

    it('should accept the largest u64 address balance', function () {
      should(() => baseBuilder().fundsInAddressBalance('18446744073709551615')).not.throw();
    });

    it('should reject a redeem without funding', async function () {
      await redeemBuilder()
        .build()
        .should.be.rejectedWith(/input objects or fundsInAddressBalance required/);
      await redeemBuilder()
        .fundsInAddressBalance('0')
        .build()
        .should.be.rejectedWith(/required before building/);
    });

    it('should reject an address balance that is smaller than the amount', async function () {
      await redeemBuilder()
        .fundsInAddressBalance('4999')
        .build()
        .should.be.rejectedWith(
          /insufficient funds: fundsInAddressBalance 4999 is less than the amount to redeem 5000/
        );
    });
  });

  describe('Hashi object and package resolution', () => {
    it('should call the original package pinned in the config', async function () {
      const tx = (await mintBuilder().build()) as HashiTransaction;
      commandsOf(tx).forEach((command) => command.target?.startsWith(`${ORIGINAL_PACKAGE}::`).should.be.true());
    });

    it('should reject Hashi objects that are missing fields or belong to another deployment', function () {
      const otherId = '0x' + '11'.repeat(32);
      const builder = () => factory.getHashiBuilder();
      should(() => builder().hashiObject({ ...testnetHashiObjectFields, id: otherId })).throw(
        /Invalid Hashi object: id is/
      );
      should(() =>
        builder().hashiObject({
          ...testnetHashiObjectFields,
          versioning: { enabled_versions: { contents: ['2'] } },
        })
      ).throw(/versioning.enabled_versions is \["2"\]/);
      should(() => builder().hashiObject(undefined as never)).throw(/Invalid Hashi object/);
      should(() => builder().hashiObject({} as never)).throw(/Invalid Hashi object: id is undefined/);
    });

    it('should not build without a Hashi object', async function () {
      await factory
        .getHashiBuilder()
        .sender(testData.sender.address)
        .gasData(testData.gasData)
        .mint({ btcTxid: BTC_TXID, vout: 0, amountSats: '1', recipient: testData.sender.address })
        .build()
        .should.be.rejectedWith(/hashiObject is required before building/);
    });

    it('should reject the testnet Hashi object on mainnet and the mainnet object on testnet', function () {
      should(() => getBuilderFactory('sui').getHashiBuilder().hashiObject(testnetHashiObjectFields)).throw(
        /Invalid Hashi object: id is/
      );
      should(() => factory.getHashiBuilder().hashiObject(mainnetHashiObjectFields)).throw(
        /Invalid Hashi object: id is/
      );
    });
  });

  describe('Missing builder fields', () => {
    const mintParams = { btcTxid: BTC_TXID, vout: 0, amountSats: '1', recipient: testData.sender.address };

    it('should require mint or redeem params', async function () {
      await baseBuilder()
        .build()
        .should.be.rejectedWith(/mint or redeem params are required before building/);
    });

    it('should require a sender', async function () {
      await factory
        .getHashiBuilder()
        .gasData(testData.gasData)
        .hashiObject(testnetHashiObjectFields)
        .mint(mintParams)
        .build()
        .should.be.rejectedWith(/sender is required before building/);
    });

    it('should require gas data', async function () {
      await factory
        .getHashiBuilder()
        .sender(testData.sender.address)
        .hashiObject(testnetHashiObjectFields)
        .mint(mintParams)
        .build()
        .should.be.rejectedWith(/gasData is required before building/);
    });

    it('should reject an invalid sender and invalid gas data', function () {
      should(() => factory.getHashiBuilder().sender('0xinvalid')).throw();
      should(() => factory.getHashiBuilder().gasData(testData.invalidGasOwner)).throw();
    });

    it('should let the last of mint and redeem win', async function () {
      const tx = (await mintBuilder()
        .redeem({ amountSats: '5000', btcAddress: P2WPKH })
        .fundsInAddressBalance('5000')
        .build()) as HashiTransaction;
      tx.suiTransaction.type.should.equal(SuiTransactionType.HashiRedeem);
      targetsOf(commandsOf(tx)).should.deepEqual(['balance::redeem_funds', 'withdraw::request_withdrawal']);
    });
  });

  describe('Switching between mint and redeem', () => {
    it('should not carry address balance funding from a redeem into a mint', async function () {
      const tx = (await redeemBuilder()
        .fundsInAddressBalance('5000')
        .mint({ btcTxid: BTC_TXID, vout: 3, amountSats: '100000', recipient: testData.recipients[0].address })
        .build()) as HashiTransaction;
      tx.suiTransaction.type.should.equal(SuiTransactionType.HashiMint);
      should.not.exist(tx.suiTransaction.fundsInAddressBalance);
      targetsOf(commandsOf(tx)).should.deepEqual(['utxo::utxo_id', 'utxo::utxo', 'deposit::deposit']);
    });

    it('should not carry coin objects from a redeem into a mint', async function () {
      const tx = (await redeemBuilder()
        .inputObjects(coinCoin)
        .mint({ btcTxid: BTC_TXID, vout: 3, amountSats: '100000', recipient: testData.recipients[0].address })
        .build()) as HashiTransaction;
      tx.toJson().inputObjects?.should.be.empty();
      inputsOf(tx)
        .filter((input) => 'Object' in input && 'ImmOrOwned' in input.Object)
        .should.be.empty();
    });

    it('should require funding again when a mint is followed by a redeem', async function () {
      await mintBuilder()
        .redeem({ amountSats: '5000', btcAddress: P2WPKH })
        .build()
        .should.be.rejectedWith(/input objects or fundsInAddressBalance required before building/);
    });
  });

  describe('Rebuilding from raw transactions', () => {
    type Tamper = (tx: HashiTransaction) => void;

    const rawWith = async (builder: HashiBuilder, tamper: Tamper): Promise<string> => {
      const tx = (await builder.build()) as HashiTransaction;
      tamper(tx);
      return tx.toBroadcastFormat();
    };

    const extraCall = {
      kind: 'MoveCall',
      target: '0x2::coin::zero',
      typeArguments: [HASHI_TESTNET_CONFIG.hbtcCoinType],
      arguments: [],
    };

    it('should rebuild a signed transaction with its signature', async function () {
      const { raw, tx } = await assertRoundTrip(mintBuilder());
      const rebuilder = factory.from(raw);
      rebuilder.addSignature({ pub: testData.sender.publicKey }, Buffer.from(testData.sender.signatureHex));
      const rebuilt = (await rebuilder.build()) as HashiTransaction;
      rebuilt.signature.should.containEql(Buffer.from(testData.sender.signatureHex).toString('hex'));
      rebuilt.id.should.equal(tx.id);
    });

    it('should route mint and redeem transactions to the Hashi builder', async function () {
      const mint = (await mintBuilder().build()).toBroadcastFormat();
      const redeem = (await redeemBuilder().inputObjects(coinCoin).build()).toBroadcastFormat();
      factory.from(mint).should.be.instanceOf(HashiBuilder);
      factory.from(redeem).should.be.instanceOf(HashiBuilder);
      factory.getHashiBuilder().should.be.instanceOf(HashiBuilder);
    });

    it('should reject setting a non-canonical transaction on a Hashi transaction', async function () {
      const tx = (await mintBuilder().build()) as HashiTransaction;
      const suiTx = tx.suiTransaction;
      const [first, ...rest] = suiTx.tx.transactions;
      should(() =>
        tx.setSuiTransaction({
          ...suiTx,
          tx: { ...suiTx.tx, transactions: [first, extraCall, ...rest] as never },
        })
      ).throw(/not a canonical Hashi mint or redeem|a mint must have exactly 3 commands/);
      tx.suiTransaction.should.equal(suiTx);
    });

    it('should reject a mint with an extra command', async function () {
      const raw = await rawWith(mintBuilder(), (tx) => {
        const suiTx = tx.suiTransaction;
        setUnchecked(tx, {
          ...suiTx,
          tx: { ...suiTx.tx, transactions: [...suiTx.tx.transactions, extraCall] as never },
        });
      });
      should(() => factory.from(raw)).throw(/not a canonical Hashi mint or redeem|a mint must have exactly 3 commands/);
    });

    it('should reject a redeem with an extra command', async function () {
      const raw = await rawWith(redeemBuilder().inputObjects(coinCoin), (tx) => {
        const suiTx = tx.suiTransaction;
        setUnchecked(tx, {
          ...suiTx,
          tx: { ...suiTx.tx, transactions: [extraCall, ...suiTx.tx.transactions] as never },
        });
      });
      should(() => factory.from(raw)).throw(/not a canonical Hashi mint or redeem/);
    });

    it('should reject a non-canonical redeem when it is decoded directly', async function () {
      const raw = await rawWith(redeemBuilder().inputObjects(coinCoin), (tx) => {
        const suiTx = tx.suiTransaction;
        const [first, ...rest] = suiTx.tx.transactions;
        const transfer = {
          kind: 'TransferObjects',
          objects: [{ kind: 'Input', index: 0 }],
          address: { kind: 'Input', index: 0 },
        };
        setUnchecked(tx, {
          ...suiTx,
          tx: { ...suiTx.tx, transactions: [first, transfer, ...rest] as never },
        });
      });
      should(() => new HashiTransaction(coins.get('tsui')).fromRawTransaction(raw)).throw(
        /not a canonical Hashi mint or redeem/
      );
    });

    it('should reject a withdrawal from the address balance of the gas owner', async function () {
      const raw = await rawWith(redeemBuilder().fundsInAddressBalance('5000'), (tx) => {
        const suiTx = tx.suiTransaction;
        const inputs = (suiTx.tx.inputs as Parameters<typeof unwrapInput>[0][]).map((input) => {
          const callArg = unwrapInput(input);
          return 'BalanceWithdrawal' in callArg
            ? { BalanceWithdrawal: { ...callArg.BalanceWithdrawal, withdrawFrom: { Sponsor: null } } }
            : input;
        });
        setUnchecked(tx, { ...suiTx, tx: { ...suiTx.tx, inputs: inputs as never } });
      });
      should(() => new HashiTransaction(coins.get('tsui')).fromRawTransaction(raw)).throw(
        /not a canonical Hashi mint or redeem/
      );
    });

    it('should reject a redeem whose destination is not a 20 or 32 byte witness program', async function () {
      const raw = await rawWith(redeemBuilder().fundsInAddressBalance('5000'), (tx) => {
        const suiTx = tx.suiTransaction;
        const inputs = (suiTx.tx.inputs as Parameters<typeof unwrapInput>[0][]).map((input) => {
          const callArg = unwrapInput(input) as { Pure?: number[] };
          if (callArg.Pure && callArg.Pure.length === 21) {
            return { Pure: [19, ...new Array(19).fill(7)] };
          }
          return input;
        });
        setUnchecked(tx, { ...suiTx, tx: { ...suiTx.tx, inputs: inputs as never } });
      });
      should(() => factory.from(raw)).throw(/20-byte \(P2WPKH\) or 32-byte \(P2TR\) witness program/);
    });

    it('should reject a transaction that calls another package', async function () {
      const other = '0x' + '11'.repeat(32);
      const raw = await rawWith(mintBuilder(), (tx) => {
        const suiTx = tx.suiTransaction;
        const transactions = (suiTx.tx.transactions as unknown as Command[]).map((command) => ({
          ...command,
          target: (command.target as string).replace(ORIGINAL_PACKAGE, other),
        }));
        setUnchecked(tx, { ...suiTx, tx: { ...suiTx.tx, transactions: transactions as never } });
      });
      should(() => factory.from(raw)).throw(/unsupported target method .*::utxo::utxo_id/);
    });

    it('should classify only calls to the pinned Hashi package as Hashi', function () {
      const call = (pkg: string, entry: string): Command => ({ kind: 'MoveCall', target: `${pkg}::${entry}` });
      const classify = (commands: Command[]) => utils.getHashiTransactionType(commands as never);
      const other = '0x' + '11'.repeat(32);
      should.equal(classify([call(ORIGINAL_PACKAGE, 'deposit::deposit')]), SuiTransactionType.HashiMint);
      should.equal(classify([call(ORIGINAL_PACKAGE, 'withdraw::request_withdrawal')]), SuiTransactionType.HashiRedeem);
      should.equal(
        classify([call(HASHI_MAINNET_CONFIG.originalPackageId, 'deposit::deposit')]),
        SuiTransactionType.HashiMint
      );
      should.equal(
        classify([call(HASHI_MAINNET_CONFIG.originalPackageId, 'withdraw::request_withdrawal')]),
        SuiTransactionType.HashiRedeem
      );
      should.equal(classify([call(other, 'deposit::deposit')]), undefined);
      should.equal(classify([call(other, 'withdraw::request_withdrawal')]), undefined);
    });

    it('should reject a transaction that targets another Hashi object', async function () {
      const raw = await rawWith(mintBuilder(), (tx) => {
        const suiTx = tx.suiTransaction;
        const inputs = (suiTx.tx.inputs as Parameters<typeof unwrapInput>[0][]).map((input) => {
          const callArg = unwrapInput(input) as { Object?: { Shared?: { objectId: string } } };
          if (callArg.Object?.Shared?.objectId === HASHI_TESTNET_CONFIG.hashiObject.objectId) {
            return { Object: { Shared: { ...callArg.Object.Shared, objectId: '0x' + '22'.repeat(32) } } };
          }
          return input;
        });
        setUnchecked(tx, { ...suiTx, tx: { ...suiTx.tx, inputs: inputs as never } });
      });
      should(() => factory.from(raw)).throw(/not a canonical Hashi mint or redeem/);
    });

    it('should reject a redeem whose type arguments name another coin', async function () {
      const raw = await rawWith(redeemBuilder().fundsInAddressBalance('5000'), (tx) => {
        const suiTx = tx.suiTransaction;
        const transactions = (suiTx.tx.transactions as unknown as Command[]).map((command, i) =>
          i === 0 ? { ...command, typeArguments: ['0x2::sui::SUI'] } : command
        );
        setUnchecked(tx, { ...suiTx, tx: { ...suiTx.tx, transactions: transactions as never } });
      });
      should(() => factory.from(raw)).throw(/not a canonical Hashi mint or redeem/);
    });

    it('should reject a redeem to a destination that is not a witness program vector', async function () {
      const raw = await rawWith(redeemBuilder().fundsInAddressBalance('5000'), (tx) => {
        const suiTx = tx.suiTransaction;
        const inputs = (suiTx.tx.inputs as Parameters<typeof unwrapInput>[0][]).map((input) => {
          const callArg = unwrapInput(input) as { Pure?: number[] };
          return callArg.Pure && callArg.Pure.length === 21 ? { Pure: [5, 1, 2, 3] } : input;
        });
        setUnchecked(tx, { ...suiTx, tx: { ...suiTx.tx, inputs: inputs as never } });
      });
      should(() => factory.from(raw)).throw(/bitcoin address must be a byte vector/);
    });

    it('should not claim other transactions as Hashi transactions', async function () {
      const transfer = factory.getTokenTransferBuilder();
      const tokenFactory = getBuilderFactory('tsui:deep');
      const tokenBuilder = tokenFactory.getTokenTransferBuilder();
      tokenBuilder.type(SuiTransactionType.TokenTransfer);
      tokenBuilder.sender(testData.sender.address);
      tokenBuilder.send([{ address: testData.recipients[0].address, amount: '100' }]);
      tokenBuilder.gasData(testData.gasData);
      tokenBuilder.inputObjects(testData.generateObjects(2));
      const raw = (await tokenBuilder.build()).toBroadcastFormat();

      transfer.should.not.be.instanceOf(HashiBuilder);
      tokenFactory.from(raw).should.not.be.instanceOf(HashiBuilder);
    });
  });

  describe('Statics', () => {
    it('should redeem hBTC with the coin type of the statics tsui:hbtc token', async function () {
      const hbtc = coins.get('tsui:hbtc') as unknown as { packageId: string; module: string; symbol: string };
      const expected = `${hbtc.packageId}::${hbtc.module}::${hbtc.symbol}`;
      expected.should.equal(`${ORIGINAL_PACKAGE}${coinTypeSuffix}`);
      const tx = (await redeemBuilder().inputObjects(coinCoin).build()) as HashiTransaction;
      const typed = commandsOf(tx).filter((command) => command.typeArguments && command.typeArguments.length > 0);
      typed.length.should.be.above(0);
      typed.forEach((command) => command.typeArguments?.should.deepEqual([expected]));
    });
  });

  describe('Mainnet', () => {
    const mainnetFactory = getBuilderFactory('sui');

    const mainnetBaseBuilder = (): HashiBuilder =>
      mainnetFactory
        .getHashiBuilder()
        .sender(testData.sender.address)
        .gasData(testData.gasData)
        .hashiObject(mainnetHashiObjectFields);

    const mainnetMintBuilder = (): HashiBuilder =>
      mainnetBaseBuilder().mint({
        btcTxid: BTC_TXID,
        vout: 3,
        amountSats: '100000',
        recipient: testData.recipients[0].address,
      });

    const mainnetRedeemBuilder = (btcAddress = MAINNET_P2WPKH): HashiBuilder =>
      mainnetBaseBuilder().redeem({ amountSats: '5000', btcAddress }).inputObjects(coinCoin);

    const roundTrip = async (builder: HashiBuilder): Promise<{ raw: string; tx: HashiTransaction }> => {
      const tx = (await builder.build()) as HashiTransaction;
      const raw = tx.toBroadcastFormat();
      const rebuilder = mainnetFactory.from(raw);
      rebuilder.addSignature({ pub: testData.sender.publicKey }, Buffer.from(testData.sender.signatureHex));
      (await rebuilder.build()).toBroadcastFormat().should.equal(raw);
      return { raw, tx };
    };

    it('should build a mint against the mainnet package and Hashi object and rebuild it to identical bytes', async function () {
      const { tx } = await roundTrip(mainnetMintBuilder());

      tx.suiTransaction.type.should.equal(SuiTransactionType.HashiMint);
      const commands = commandsOf(tx);
      targetsOf(commands).should.deepEqual(['utxo::utxo_id', 'utxo::utxo', 'deposit::deposit']);
      commands.forEach((command) => {
        (command.target as string).startsWith(`${HASHI_MAINNET_CONFIG.originalPackageId}::`).should.be.true();
      });

      const inputs = inputsOf(tx);
      sharedOf(inputs, commands[2].arguments?.[0] as Arg).should.deepEqual({
        objectId: HASHI_MAINNET_CONFIG.hashiObject.objectId,
        initialSharedVersion: HASHI_MAINNET_CONFIG.hashiObject.initialSharedVersion,
        mutable: true,
      });
    });

    it('should explain a mainnet mint and report no inputs or outputs', async function () {
      const { raw } = await roundTrip(mainnetMintBuilder());
      const rebuilt = (await mainnetFactory.from(raw).build()) as HashiTransaction;

      rebuilt
        .explainTransaction()
        .outputs.should.deepEqual([{ address: testData.recipients[0].address, amount: '100000' }]);
      rebuilt.inputs.should.deepEqual([]);
      rebuilt.outputs.should.deepEqual([]);
    });

    it('should build a redeem to P2WPKH and P2TR mainnet addresses with the mainnet coin type', async function () {
      const expected = `${HASHI_MAINNET_CONFIG.originalPackageId}${coinTypeSuffix}`;
      for (const btcAddress of [MAINNET_P2WPKH, MAINNET_P2TR]) {
        const { tx } = await roundTrip(mainnetRedeemBuilder(btcAddress));
        tx.suiTransaction.type.should.equal(SuiTransactionType.HashiRedeem);
        const typed = commandsOf(tx).filter((command) => command.typeArguments && command.typeArguments.length > 0);
        typed.length.should.be.above(0);
        typed.forEach((command) => command.typeArguments?.should.deepEqual([expected]));
      }
    });

    it('should explain the mainnet Bitcoin destination and report the hBTC as moving to Hashi', async function () {
      const { raw } = await roundTrip(mainnetRedeemBuilder());
      const rebuilt = (await mainnetFactory.from(raw).build()) as HashiTransaction;

      rebuilt.explainTransaction().outputs.should.deepEqual([{ address: MAINNET_P2WPKH, amount: '5000' }]);
      rebuilt.inputs.should.deepEqual([{ address: testData.sender.address, value: '5000', coin: 'sui:hbtc' }]);
      rebuilt.outputs.should.deepEqual([
        { address: HASHI_MAINNET_CONFIG.hashiObject.objectId, value: '5000', coin: 'sui:hbtc' },
      ]);
    });

    it('should reject a redeem to a testnet Bitcoin address', function () {
      should(() => mainnetBaseBuilder().redeem({ amountSats: '5000', btcAddress: P2WPKH })).throw();
      should(() => mainnetBaseBuilder().redeem({ amountSats: '5000', btcAddress: P2TR })).throw();
    });

    it('should not accept a mainnet transaction on testnet or a testnet transaction on mainnet', async function () {
      const mainnetRaw = (await mainnetMintBuilder().build()).toBroadcastFormat();
      const testnetRaw = (await mintBuilder().build()).toBroadcastFormat();

      should(() => factory.from(mainnetRaw)).throw(
        `Invalid Hashi transaction: calls package ${HASHI_MAINNET_CONFIG.originalPackageId}, expected ${HASHI_TESTNET_CONFIG.originalPackageId}`
      );
      should(() => mainnetFactory.from(testnetRaw)).throw(
        `Invalid Hashi transaction: calls package ${HASHI_TESTNET_CONFIG.originalPackageId}, expected ${HASHI_MAINNET_CONFIG.originalPackageId}`
      );
    });
  });
});
