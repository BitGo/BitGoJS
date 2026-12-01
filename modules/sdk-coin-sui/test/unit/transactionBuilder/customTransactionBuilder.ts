import { coins } from '@bitgo/statics';
import { CustomTransaction } from '../../../src/lib/customTransaction';
import {
  CUSTOM_TX_PUBLIC_TRANSFER,
  CUSTOM_TX_STAKING_POOL_SPLIT,
  UNSUPPORTED_TX,
  gasData,
  gasDataHavingDifferentOwner,
  recipients,
  feePayer,
  requestWalrusWithdrawFull,
  sender,
} from '../../resources/sui';
import { TransactionType } from '@bitgo/sdk-core';
import should from 'should';
import { getBuilderFactory } from '../getBuilderFactory';
import { Transaction as SuiTransaction } from '../../../src';
import { SuiTransactionType } from '../../../src/lib/iface';
import { ProgrammableTransaction } from '../../../src/lib/mystenlab/types';
import { HashiTransaction } from '../../../src/lib';
import { getHashiTestnetConfig } from '../../../src/lib/hashi/config';
import { TransactionBlock } from '../../../src/lib/mystenlab/builder';
import { toB64 } from '@mysten/bcs';
import { testnetHashiObjectFields } from '../../resources/hashiObject';

describe('Sui Custom Transaction Builder', () => {
  const coinName = 'tsui';
  const factory = getBuilderFactory(coinName);

  describe('Succeed', () => {
    it('should build a custom tx from raw tx hex and explain tx', async function () {
      const tx = new CustomTransaction(coins.get('tsui'));
      tx.fromRawTransaction(CUSTOM_TX_STAKING_POOL_SPLIT);
      should.equal(tx.type, TransactionType.CustomTx);
      should.equal(tx.id, '3HzMxgn3F8WCL1J3Qrk9iLhPpDnGYcSnK36CJ78s7jKg');
      should.equal(tx.inputs.length, 1);
      should.equal(tx.inputs[0].address, '0x6c10d1bf12e4610da1d92ef15e6bc581e1d5e79db33024e8cc1e00c21f0c7ddf');
      should.equal(tx.inputs[0].value, '5000000000');
      should.equal(tx.inputs[0].coin, coinName);
      should.equal(tx.outputs.length, 1);
      should.equal(tx.outputs[0].address, '0x5be5ee85cf5825bd07df7bbe78f19bcaafd42e9e685fda1acf24233cd7b925a6');
      should.equal(tx.outputs[0].value, '5000000000');
      should.equal(tx.outputs[0].coin, coinName);

      const txData = tx.getTxData();
      should.equal(txData.sender, '0x6c10d1bf12e4610da1d92ef15e6bc581e1d5e79db33024e8cc1e00c21f0c7ddf');
      should.equal(txData.expiration['None'], null);
      should.equal(txData.gasData.budget, '1000000000');
      should.equal(txData.kind.ProgrammableTransaction.inputs.length, 3);
      should.equal(txData.kind.ProgrammableTransaction.transactions.length, 2);

      const txJson = tx.toJson();
      should.equal(txJson.sender, '0x6c10d1bf12e4610da1d92ef15e6bc581e1d5e79db33024e8cc1e00c21f0c7ddf');
      should.equal(txJson.expiration['None'], null);
      should.equal(txJson.gasData.budget, '1000000000');
      should.equal(txJson.kind.ProgrammableTransaction.inputs.length, 3);
      should.equal(txJson.kind.ProgrammableTransaction.transactions.length, 2);

      const explainedTx = tx.explainTransaction();
      should.equal(explainedTx.id, '3HzMxgn3F8WCL1J3Qrk9iLhPpDnGYcSnK36CJ78s7jKg');
      should.equal(explainedTx.outputs.length, 1);
      should.equal(
        explainedTx.outputs[0].address,
        '0x5be5ee85cf5825bd07df7bbe78f19bcaafd42e9e685fda1acf24233cd7b925a6'
      );
      should.equal(explainedTx.outputs[0].amount, '5000000000');
      should.equal(explainedTx.outputAmount, '5000000000');
      should.equal(explainedTx.fee.fee, '1000000000');
      should.equal(explainedTx.type, TransactionType.CustomTx);

      const recipients = tx.recipients;
      should.equal(recipients.length, 1);
      should.equal(recipients[0].address, '0x5be5ee85cf5825bd07df7bbe78f19bcaafd42e9e685fda1acf24233cd7b925a6');
    });

    it('should init builder from a custom tx', async function () {
      const tx = new CustomTransaction(coins.get('tsui'));
      tx.fromRawTransaction(CUSTOM_TX_STAKING_POOL_SPLIT);
      const txBuilder = factory.getCustomTransactionBuilder();
      txBuilder.initBuilder(tx);
      const rebuiltTx = (await txBuilder.build()) as SuiTransaction<CustomTransaction>;
      should.equal(rebuiltTx.type, TransactionType.CustomTx);
      should.equal(rebuiltTx.id, '3HzMxgn3F8WCL1J3Qrk9iLhPpDnGYcSnK36CJ78s7jKg');
      should.equal(rebuiltTx.inputs.length, 1);
      should.equal(rebuiltTx.inputs[0].address, '0x6c10d1bf12e4610da1d92ef15e6bc581e1d5e79db33024e8cc1e00c21f0c7ddf');
      should.equal(rebuiltTx.inputs[0].value, '5000000000');
      should.equal(rebuiltTx.inputs[0].coin, coinName);
      should.equal(rebuiltTx.outputs.length, 1);
      should.equal(rebuiltTx.outputs[0].address, '0x5be5ee85cf5825bd07df7bbe78f19bcaafd42e9e685fda1acf24233cd7b925a6');
      should.equal(rebuiltTx.outputs[0].value, '5000000000');
      should.equal(rebuiltTx.outputs[0].coin, coinName);
    });

    it('should build a tx with public_transfer function', async function () {
      const tx = new CustomTransaction(coins.get('tsui'));
      tx.fromRawTransaction(CUSTOM_TX_PUBLIC_TRANSFER);
      should.equal(tx.suiTransaction.type, SuiTransactionType.CustomTx);
      const rawTx = tx.toBroadcastFormat();
      should.equal(rawTx, CUSTOM_TX_PUBLIC_TRANSFER);
      should.equal(tx.id, 'FmsE5YgfTU2kiCfYmVE6Zmrow3JaXcA243tBjjNUmLex');
      should.equal(tx.inputs[0].address, '0xce724b63fdfe875a7eeb425e42785c7c05be95bc4f00fbc5c6c75e0dc264abe2');
      should.equal(tx.inputs[0].value, '20000000000');
      should.equal(tx.inputs.length, 1);
      should.equal(tx.outputs.length, 17);
      should.equal(tx.recipients.length, 17);
      should.equal(tx.recipients[0].address, '0x0f220421254dae4355a96b2ffb87ef46566c0918f8dd0e89a53c2ced4355cf12');
      should.equal(tx.recipients[0].amount, '0');
      should.equal(tx.recipients[0].data, 'unknown amount');
      should.equal(tx.recipients[8].address, '0x8d3f38a4a4dfc6bd7bcfda4c9bff36ff89c4d5564672d85c533d86a2201b8158');
      should.equal(tx.recipients[8].amount, '10000000000');
      should.equal(tx.recipients[14].address, '0xe60d6acf56b10033f2e770807028978ef6896a5bb1da38b12ea68ebe20d11704');
      should.equal(tx.recipients[14].amount, '10000000000');
    });

    it('should build a custom tx and serialize it and deserialize it', async function () {
      const tx = new CustomTransaction(coins.get('tsui'));
      tx.fromRawTransaction(CUSTOM_TX_STAKING_POOL_SPLIT);
      should.equal(tx.suiTransaction.type, SuiTransactionType.CustomTx);
      const rawTx = tx.toBroadcastFormat();
      should.equal(rawTx, CUSTOM_TX_STAKING_POOL_SPLIT);
      const deserialized = (await factory.from(rawTx).build()) as CustomTransaction;
      should.deepEqual(deserialized, tx);
      deserialized.toBroadcastFormat().should.equal(rawTx);
    });

    it('should preserve ValidDuring expiration of the raw tx', async function () {
      const GENESIS_CHAIN_ID = 'GAFpCCcRCxTdFfUEMbQbkLBaZy2RNiGAfvFBhMNpq2kT';
      const source = factory.getWalrusRequestWithdrawStakeBuilder();
      source.type(SuiTransactionType.WalrusRequestWithdrawStake);
      source.sender(sender.address);
      source.requestWithdrawStake(requestWalrusWithdrawFull);
      source.gasData({ ...gasData, payment: [] });
      source.expiration({
        ValidDuring: {
          minEpoch: { Some: 1156 },
          maxEpoch: { Some: 1157 },
          minTimestamp: { None: null },
          maxTimestamp: { None: null },
          chain: GENESIS_CHAIN_ID,
          nonce: 12345678,
        },
      });
      const rawTx = (await source.build()).toBroadcastFormat();

      const customBuilder = factory.getCustomTransactionBuilder();
      customBuilder.type(SuiTransactionType.CustomTx);
      customBuilder.sender(sender.address);
      customBuilder.gasData({ ...gasData, payment: [] });
      customBuilder.rawTransaction(rawTx);
      const tx = (await customBuilder.build()) as CustomTransaction;

      const validDuring = (tx.toJson().expiration as { ValidDuring?: { nonce: number; chain: string } }).ValidDuring;
      should.exist(validDuring);
      Number(validDuring?.nonce).should.equal(12345678);
      validDuring?.chain.should.equal(GENESIS_CHAIN_ID);
      should.exist((tx.getTxData().expiration as { ValidDuring?: unknown }).ValidDuring);
      tx.toBroadcastFormat().should.equal(rawTx);
      tx.signablePayload.should.deepEqual((await factory.from(rawTx).build()).signablePayload);
    });

    it('should apply the builder gas data instead of the raw tx gas data', async function () {
      const source = factory.getWalrusRequestWithdrawStakeBuilder();
      source.type(SuiTransactionType.WalrusRequestWithdrawStake);
      source.sender(sender.address);
      source.requestWithdrawStake(requestWalrusWithdrawFull);
      source.gasData(gasData);
      const sourceTx = await source.build();
      const rawTx = sourceTx.toBroadcastFormat();

      const customBuilder = factory.getCustomTransactionBuilder();
      customBuilder.type(SuiTransactionType.CustomTx);
      customBuilder.sender(sender.address);
      customBuilder.gasData(gasDataHavingDifferentOwner);
      customBuilder.rawTransaction(rawTx);
      const tx = (await customBuilder.build()) as CustomTransaction;

      const json = tx.toJson();
      json.sender.should.equal(sender.address);
      json.gasData.owner.should.equal(gasDataHavingDifferentOwner.owner);
      json.gasData.payment.should.deepEqual(gasDataHavingDifferentOwner.payment);
      json.gasData.budget.should.equal(gasDataHavingDifferentOwner.budget);
      const original = new CustomTransaction(coins.get('tsui'));
      original.fromRawTransaction(rawTx);
      json.kind.ProgrammableTransaction.should.deepEqual(original.toJson().kind.ProgrammableTransaction);

      tx.id.should.not.equal(sourceTx.id);
      should.equal(json.id, tx.id);
      const rebuilt = await factory.from(tx.toBroadcastFormat()).build();
      rebuilt.id.should.equal(tx.id);
      rebuilt.toJson().gasData.owner.should.equal(gasDataHavingDifferentOwner.owner);
      tx.signablePayload.should.deepEqual(rebuilt.signablePayload);
    });

    it('should reject a sender that differs from the sender of the raw tx', async function () {
      const customBuilder = factory.getCustomTransactionBuilder();
      customBuilder.type(SuiTransactionType.CustomTx);
      customBuilder.sender(feePayer.address);
      customBuilder.gasData(gasData);
      customBuilder.rawTransaction(CUSTOM_TX_STAKING_POOL_SPLIT);
      await customBuilder.build().should.be.rejectedWith('sender does not match the sender of the raw transaction');
    });

    it('should apply an expiration set on the builder', async function () {
      const customBuilder = factory.getCustomTransactionBuilder();
      customBuilder.type(SuiTransactionType.CustomTx);
      customBuilder.sender('0xce724b63fdfe875a7eeb425e42785c7c05be95bc4f00fbc5c6c75e0dc264abe2');
      customBuilder.gasData({
        ...gasData,
        owner: '0xce724b63fdfe875a7eeb425e42785c7c05be95bc4f00fbc5c6c75e0dc264abe2',
      });
      customBuilder.rawTransaction(CUSTOM_TX_PUBLIC_TRANSFER);
      customBuilder.expiration({ Epoch: 1234 });
      const tx = (await customBuilder.build()) as CustomTransaction;
      String((tx.toJson().expiration as { Epoch: number }).Epoch).should.equal('1234');
      const rebuilt = await factory.from(tx.toBroadcastFormat()).build();
      String((rebuilt.toJson().expiration as { Epoch: number }).Epoch).should.equal('1234');
      rebuilt.id.should.equal(tx.id);
    });

    it('should reject a custom tx with a gas owner other than the sender that spends the GasCoin', async function () {
      const source = factory.getTransferBuilder();
      source.type(SuiTransactionType.Transfer);
      source.sender(sender.address);
      source.send(recipients);
      source.gasData(gasData);
      const rawTx = (await source.build()).toBroadcastFormat();

      const sponsored = factory.getCustomTransactionBuilder();
      sponsored.type(SuiTransactionType.CustomTx);
      sponsored.sender(sender.address);
      sponsored.gasData(gasDataHavingDifferentOwner);
      sponsored.rawTransaction(rawTx);
      await sponsored
        .build()
        .should.be.rejectedWith('a transaction with a gas owner other than the sender cannot use the GasCoin');

      const selfPaid = factory.getCustomTransactionBuilder();
      selfPaid.type(SuiTransactionType.CustomTx);
      selfPaid.sender(sender.address);
      selfPaid.gasData(gasData);
      selfPaid.rawTransaction(rawTx);
      const tx = await selfPaid.build();
      tx.toBroadcastFormat().should.equal(rawTx);
    });

    describe('Gas owner other than the sender', () => {
      type Input = { kind?: string; value?: Record<string, unknown> } & Record<string, unknown>;

      // A token transfer funded from the address balance of the sender, optionally rewritten to withdraw from the sponsor
      const tokenTransferRaw = async (withdrawFrom?: { Sponsor: null }): Promise<string> => {
        const tokenBuilder = getBuilderFactory('tsui:deep').getTokenTransferBuilder();
        tokenBuilder.type(SuiTransactionType.TokenTransfer);
        tokenBuilder.sender(sender.address);
        tokenBuilder.send([{ address: recipients[0].address, amount: '1000' }]);
        tokenBuilder.gasData(gasData);
        tokenBuilder.fundsInAddressBalance('450000000');
        const tx = await tokenBuilder.build();
        if (withdrawFrom) {
          const suiTx = (tx as SuiTransaction<ProgrammableTransaction>).suiTransaction;
          const inputs = (suiTx.tx.inputs as Input[]).map((input) => {
            const callArg = (input.kind === 'Input' ? input.value : input) as Record<string, unknown>;
            if (typeof callArg !== 'object' || !('BalanceWithdrawal' in callArg)) {
              return input;
            }
            const rewritten = {
              BalanceWithdrawal: { ...(callArg.BalanceWithdrawal as Record<string, unknown>), withdrawFrom },
            };
            return input.kind === 'Input' ? { ...input, value: rewritten } : rewritten;
          });
          (tx as SuiTransaction<ProgrammableTransaction>).setSuiTransaction({
            ...suiTx,
            tx: { ...suiTx.tx, inputs } as never,
          });
        }
        return tx.toBroadcastFormat();
      };

      const customBuilder = (rawTx: string, gas: typeof gasData) => {
        const custom = factory.getCustomTransactionBuilder();
        custom.type(SuiTransactionType.CustomTx);
        custom.sender(sender.address);
        custom.gasData(gas);
        custom.rawTransaction(rawTx);
        return custom;
      };

      it('should reject a withdrawal from the address balance of the gas owner', async function () {
        const rawTx = await tokenTransferRaw({ Sponsor: null });
        await customBuilder(rawTx, gasDataHavingDifferentOwner)
          .build()
          .should.be.rejectedWith(
            'a transaction with a gas owner other than the sender cannot withdraw from the address balance of the gas owner'
          );
      });

      it('should accept a withdrawal from the address balance of the sender', async function () {
        const rawTx = await tokenTransferRaw();
        const tx = await customBuilder(rawTx, gasDataHavingDifferentOwner).build();
        tx.toJson().gasData.owner.should.equal(gasDataHavingDifferentOwner.owner);
        tx.toJson().sender.should.equal(sender.address);
      });

      it('should accept a withdrawal named Sponsor when the sender pays for its own gas', async function () {
        const rawTx = await tokenTransferRaw({ Sponsor: null });
        const tx = await customBuilder(rawTx, gasData).build();
        tx.toJson().gasData.owner.should.equal(gasData.owner);
      });
    });

    describe('Hashi transactions with a gas owner other than the sender', () => {
      const hashiRedeem = async (): Promise<HashiTransaction> =>
        (await factory
          .getHashiBuilder()
          .sender(sender.address)
          .gasData(gasData)
          .hashiObject(testnetHashiObjectFields)
          .redeem({ amountSats: '5000', btcAddress: 'tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx' })
          .fundsInAddressBalance('5000')
          .build()) as HashiTransaction;

      const sponsoredCustom = (rawTx: string) => {
        const custom = factory.getCustomTransactionBuilder();
        custom.type(SuiTransactionType.CustomTx);
        custom.sender(sender.address);
        custom.gasData(gasDataHavingDifferentOwner);
        custom.rawTransaction(rawTx);
        return custom;
      };

      it('should accept a Hashi redeem', async function () {
        const rawTx = (await hashiRedeem()).toBroadcastFormat();
        const tx = await sponsoredCustom(rawTx).build();
        tx.toJson().gasData.owner.should.equal(gasDataHavingDifferentOwner.owner);
      });

      const extendedRedeem = async (extra: unknown): Promise<string> => {
        const tx = await hashiRedeem();
        const suiTx = tx.suiTransaction;
        // HashiTransaction.setSuiTransaction rejects non-canonical transactions, so go through the base class
        SuiTransaction.prototype.setSuiTransaction.call(tx, {
          ...suiTx,
          tx: { ...suiTx.tx, transactions: [...suiTx.tx.transactions, extra] as never },
        });
        return tx.toBroadcastFormat();
      };

      it('should reject a Hashi redeem extended to spend the GasCoin', async function () {
        const rawTx = await extendedRedeem({
          kind: 'TransferObjects',
          objects: [{ kind: 'GasCoin' }],
          address: { kind: 'Input', index: 0 },
        });
        await sponsoredCustom(rawTx)
          .build()
          .should.be.rejectedWith(/Invalid Hashi transaction/);
      });

      it('should reject a Hashi redeem extended with an unsupported MoveCall', async function () {
        const rawTx = await extendedRedeem({
          kind: 'MoveCall',
          target: `0x${'ab'.repeat(32)}::evil::drain`,
          typeArguments: [],
          arguments: [],
        });
        await sponsoredCustom(rawTx)
          .build()
          .should.be.rejectedWith(/Invalid Hashi transaction/);
      });

      it('should reject a raw tx that mixes a Hashi call with an unsupported MoveCall', async function () {
        const txBlock = new TransactionBlock();
        txBlock.moveCall({ target: `${getHashiTestnetConfig().originalPackageId}::deposit::deposit`, arguments: [] });
        txBlock.moveCall({ target: `0x${'ab'.repeat(32)}::evil::drain`, arguments: [] });
        txBlock.setSender(sender.address);
        txBlock.setGasOwner(gasData.owner);
        txBlock.setGasPayment(gasData.payment);
        txBlock.setGasPrice(gasData.price);
        txBlock.setGasBudget(gasData.budget);
        const rawTx = toB64(await txBlock.build());
        await sponsoredCustom(rawTx).build().should.be.rejected();
      });
    });

    it('should reject a custom tx with unsupported txn type', async function () {
      should(() => factory.from(UNSUPPORTED_TX)).throwError(
        'unsupported target method 0000000000000000000000000000000000000000000000000000000000000003::staking_pool::split_staked_sui'
      );
    });
  });
});
