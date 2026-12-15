import should from 'should';
import { coins } from '@bitgo/statics';
import { Transaction } from '../../src/lib/transaction';
import { TransactionBuilderFactory } from '../../src/lib/transactionBuilderFactory';
import { Accounts, nonTransferCall, rawTx, rawTxWithCalls } from '../resources/starknet';

describe('Starknet Transaction', () => {
  describe('Parse unsigned transaction', () => {
    it('should parse unsigned transfer hex and extract correct fields', async () => {
      const coinConfig = coins.get('starknet');
      const tx = new Transaction(coinConfig);
      await tx.fromRawTransaction(rawTx.transfer.unsigned);

      const json = tx.toJson();
      json.sender.should.equal(Accounts.account1.address);
      should.exist(json.amount);
    });
  });

  describe('Parse signed transaction', () => {
    it('should parse signed transfer hex and extract correct fields', async () => {
      const coinConfig = coins.get('starknet');
      const tx = new Transaction(coinConfig);
      await tx.fromRawTransaction(rawTx.transfer.signed);

      const json = tx.toJson();
      json.sender.should.equal(Accounts.account1.address);
      should.exist(json.amount);
    });
  });

  describe('Transaction Explanation', () => {
    it('should explain a parsed transaction', async () => {
      const coinConfig = coins.get('starknet');
      const tx = new Transaction(coinConfig);
      await tx.fromRawTransaction(rawTx.transfer.signed);

      const exp = tx.explainTransaction();
      should.exist(exp);
      should.exist(exp.outputs);
      exp.outputs.length.should.be.greaterThan(0);
    });
  });

  describe('toBroadcastFormat', () => {
    it('should return Starknet RPC-ready JSON string', async () => {
      const coinConfig = coins.get('starknet');
      const tx = new Transaction(coinConfig);
      await tx.fromRawTransaction(rawTx.transfer.unsigned);

      const payload = tx.toBroadcastFormat();
      should.exist(payload);
      const parsed = JSON.parse(payload);
      parsed.type.should.equal('INVOKE');
      parsed.version.should.equal('0x3');
      parsed.should.have.property('sender_address');
      parsed.sender_address.should.equal(Accounts.account1.address);
      parsed.calldata.should.be.Array().and.not.empty();
      parsed.calldata[0].should.equal('0x1');
      parsed.should.have.property('nonce');
      parsed.resource_bounds.should.have.properties(['l2_gas', 'l1_gas', 'l1_data_gas']);
      parsed.resource_bounds.l2_gas.should.have.properties(['max_amount', 'max_price_per_unit']);
      parsed.nonce_data_availability_mode.should.equal('L1');
      parsed.fee_data_availability_mode.should.equal('L1');
    });
  });

  describe('toInternalHex', () => {
    it('should produce hex-encoded internal JSON', async () => {
      const coinConfig = coins.get('starknet');
      const tx = new Transaction(coinConfig);
      await tx.fromRawTransaction(rawTx.transfer.unsigned);

      const hex = tx.toInternalHex();
      should.exist(hex);
      const json = JSON.parse(Buffer.from(hex, 'hex').toString('utf-8'));
      json.should.have.property('senderAddress');
      json.should.have.property('calls');
      json.should.have.property('chainId');
      json.should.have.property('transactionType');
    });
  });

  describe('Bulk transactions', () => {
    const coinConfig = coins.get('starknet');
    const recipient1 = { address: Accounts.account2.address, amount: '1000000000000000000' };
    const recipient2 = { address: Accounts.account3.address, amount: '2000000000000000000' };

    const newBuilder = () =>
      new TransactionBuilderFactory(coinConfig)
        .getTransferBuilder()
        .sender(Accounts.account1.address)
        .nonce('0x0')
        .chainId('0x534e5f4d41494e');

    const parse = async (internalHex: string): Promise<Transaction> => {
      const tx = new Transaction(coinConfig);
      await tx.fromRawTransaction(internalHex);
      return tx;
    };

    it('should keep recipient and amount a matching pair and list every transfer in recipients', async () => {
      const single = (await newBuilder()
        .receiverId(recipient1.address)
        .amount(recipient1.amount)
        .build()) as Transaction;
      const singleJson = single.toJson();
      singleJson.recipient?.should.equal(recipient1.address);
      singleJson.amount?.should.equal(recipient1.amount);
      singleJson.recipients?.length.should.equal(1);

      const bulk = (await newBuilder().recipients([recipient1, recipient2]).build()) as Transaction;
      const bulkJson = bulk.toJson();
      should.not.exist(bulkJson.recipient);
      should.not.exist(bulkJson.amount);
      bulkJson.recipients
        ?.map((transfer) => transfer.recipient)
        .should.deepEqual([recipient1.address, recipient2.address]);

      const explained = bulk.explainTransaction();
      explained.outputs.should.deepEqual([recipient1, recipient2]);
      explained.outputAmount.should.equal('3000000000000000000');
    });

    it('should reject a batch that mixes transfer calls with other calls', async () => {
      const bulk = (await newBuilder().recipients([recipient1, recipient2]).build()) as Transaction;
      const calls = bulk.starknetTransactionData.calls;

      const tx = await parse(rawTxWithCalls(bulk.toInternalHex(), [calls[0], nonTransferCall]));
      (() => tx.toJson()).should.throw(/mixes transfer calls with other calls/);
      (() => tx.explainTransaction()).should.throw(/mixes transfer calls with other calls/);
    });

    it('should reject transfers of more than one token contract', async () => {
      const bulk = (await newBuilder().recipients([recipient1, recipient2]).build()) as Transaction;
      const calls = bulk.starknetTransactionData.calls;

      const tx = await parse(
        rawTxWithCalls(bulk.toInternalHex(), [calls[0], { ...calls[1], contractAddress: Accounts.account3.address }])
      );
      (() => tx.toJson()).should.throw(/more than one token contract/);
    });

    it('should reject compiledCalldata that does not match the calls', async () => {
      const bulk = (await newBuilder().recipients([recipient1, recipient2]).build()) as Transaction;
      const calls = bulk.starknetTransactionData.calls;

      // The listed calls show one transfer, but the calldata that is signed and broadcast carries a second call.
      const smuggled = rawTxWithCalls(bulk.toInternalHex(), [calls[0]], [calls[0], nonTransferCall]);
      await new Transaction(coinConfig)
        .fromRawTransaction(smuggled)
        .should.be.rejectedWith(/compiledCalldata does not match/);

      // A consistent transaction still parses.
      await new Transaction(coinConfig).fromRawTransaction(bulk.toInternalHex()).should.be.fulfilled();
    });
  });
});
