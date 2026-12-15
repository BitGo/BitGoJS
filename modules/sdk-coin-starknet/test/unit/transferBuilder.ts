import should from 'should';
import { coins } from '@bitgo/statics';
import { TransactionBuilderFactory } from '../../src/lib/transactionBuilderFactory';
import { BuildTransactionError } from '@bitgo/sdk-core';
import { Transaction } from '../../src/lib/transaction';
import { TransferBuilder } from '../../src/lib/transferBuilder';
import { Accounts, nonTransferCall, rawTxWithCalls, SandboxTransferData } from '../resources/starknet';

describe('Starknet TransferBuilder', () => {
  const coinConfig = coins.get('starknet');

  describe('Build transfer transaction', () => {
    it('should build a transfer and produce a transactionHash', async () => {
      const factory = new TransactionBuilderFactory(coinConfig);
      const builder = factory.getTransferBuilder();

      builder
        .sender(Accounts.account1.address)
        .nonce('0x0')
        .chainId(SandboxTransferData.chainId)
        .receiverId(Accounts.account2.address)
        .amount('1000000000000000000');

      const tx = (await builder.build()) as Transaction;
      const data = tx.starknetTransactionData;

      should.exist(data.transactionHash);
      (data.transactionHash as string).should.startWith('0x');
      (data.transactionHash as string).length.should.be.greaterThan(2);
    });

    it('should set signableHex from the Poseidon hash', async () => {
      const factory = new TransactionBuilderFactory(coinConfig);
      const builder = factory.getTransferBuilder();

      builder
        .sender(Accounts.account1.address)
        .nonce('0x0')
        .chainId(SandboxTransferData.chainId)
        .receiverId(Accounts.account2.address)
        .amount('1000000000000000000');

      const tx = (await builder.build()) as Transaction;
      tx.signableHex.should.equal(tx.starknetTransactionData.transactionHash!.replace(/^0x/i, '').padStart(64, '0'));
      tx.id.should.equal(tx.starknetTransactionData.transactionHash);
    });
    it('should build multiple STRK transfer calls and preserve them through round-trip', async () => {
      const factory = new TransactionBuilderFactory(coinConfig);
      const builder = factory.getTransferBuilder();

      builder
        .sender(Accounts.account1.address)
        .nonce('0x0')
        .chainId(SandboxTransferData.chainId)
        .recipients([
          { address: Accounts.account2.address, amount: '1000000000000000000' },
          { address: Accounts.account3.address, amount: '2000000000000000000' },
        ]);

      const tx = (await builder.build()) as Transaction;
      tx.starknetTransactionData.calls.length.should.equal(2);
      tx.starknetTransactionData.compiledCalldata?.[0].should.equal('0x2');

      const roundTripBuilder = await factory.from(tx.toInternalHex());
      const roundTrip = (await roundTripBuilder.build()) as Transaction;
      roundTrip.starknetTransactionData.calls.length.should.equal(2);
      roundTrip.signableHex.should.equal(tx.signableHex);
      roundTrip.explainTransaction().outputs.length.should.equal(2);
    });

    it('should produce different hashes for different recipients', async () => {
      const factory = new TransactionBuilderFactory(coinConfig);

      const builder1 = factory.getTransferBuilder();
      builder1
        .sender(Accounts.account1.address)
        .nonce('0x0')
        .chainId(SandboxTransferData.chainId)
        .receiverId(Accounts.account2.address)
        .amount('1000000000000000000');
      const tx1 = (await builder1.build()) as Transaction;

      const builder2 = factory.getTransferBuilder();
      builder2
        .sender(Accounts.account1.address)
        .nonce('0x0')
        .chainId(SandboxTransferData.chainId)
        .receiverId(Accounts.account3.address)
        .amount('1000000000000000000');
      const tx2 = (await builder2.build()) as Transaction;

      tx1.signableHex.should.not.equal(tx2.signableHex);
    });

    it('should produce different hashes for different amounts', async () => {
      const factory = new TransactionBuilderFactory(coinConfig);

      const builder1 = factory.getTransferBuilder();
      builder1
        .sender(Accounts.account1.address)
        .nonce('0x0')
        .chainId(SandboxTransferData.chainId)
        .receiverId(Accounts.account2.address)
        .amount('1000000000000000000');
      const tx1 = (await builder1.build()) as Transaction;

      const builder2 = factory.getTransferBuilder();
      builder2
        .sender(Accounts.account1.address)
        .nonce('0x0')
        .chainId(SandboxTransferData.chainId)
        .receiverId(Accounts.account2.address)
        .amount('2000000000000000000');
      const tx2 = (await builder2.build()) as Transaction;

      tx1.signableHex.should.not.equal(tx2.signableHex);
    });

    it('should include compiledCalldata in transaction data', async () => {
      const factory = new TransactionBuilderFactory(coinConfig);
      const builder = factory.getTransferBuilder();

      builder
        .sender(Accounts.account1.address)
        .nonce('0x0')
        .chainId(SandboxTransferData.chainId)
        .receiverId(Accounts.account2.address)
        .amount('1000000000000000000');

      const tx = (await builder.build()) as Transaction;
      const data = tx.starknetTransactionData;

      should.exist(data.compiledCalldata);
      (data.compiledCalldata as string[]).length.should.be.greaterThan(0);
      (data.compiledCalldata as string[])[0].should.equal('0x1'); // 1 call
    });

    it('should include resourceBounds in transaction data', async () => {
      const factory = new TransactionBuilderFactory(coinConfig);
      const builder = factory.getTransferBuilder();

      builder
        .sender(Accounts.account1.address)
        .nonce('0x0')
        .chainId(SandboxTransferData.chainId)
        .receiverId(Accounts.account2.address)
        .amount('1000000000000000000')
        .resourceBounds(SandboxTransferData.resourceBounds);

      const tx = (await builder.build()) as Transaction;
      const data = tx.starknetTransactionData;

      should.exist(data.resourceBounds);
      (data.resourceBounds as { l2_gas: { max_amount: string } }).l2_gas.max_amount.should.equal(
        SandboxTransferData.resourceBounds.l2_gas.max_amount
      );
    });

    it('should accept custom resource bounds and produce different hash', async () => {
      const factory = new TransactionBuilderFactory(coinConfig);

      const builder1 = factory.getTransferBuilder();
      builder1
        .sender(Accounts.account1.address)
        .nonce('0x0')
        .chainId(SandboxTransferData.chainId)
        .receiverId(Accounts.account2.address)
        .amount('1000000000000000000');
      const tx1 = (await builder1.build()) as Transaction as Transaction;

      const customBounds = {
        l2_gas: { max_amount: '0x3938700', max_price_per_unit: '0x174876e800' },
        l1_gas: { max_amount: '0x0', max_price_per_unit: '0x5af3107a4000' },
        l1_data_gas: { max_amount: '0x7d0', max_price_per_unit: '0x2540be400' },
      };
      const builder2 = factory.getTransferBuilder();
      builder2
        .sender(Accounts.account1.address)
        .nonce('0x0')
        .chainId(SandboxTransferData.chainId)
        .receiverId(Accounts.account2.address)
        .amount('1000000000000000000')
        .resourceBounds(customBounds);
      const tx2 = (await builder2.build()) as Transaction as Transaction;

      tx1.signableHex.should.not.equal(tx2.signableHex);
    });

    it('should round-trip through toInternalHex and fromRawTransaction', async () => {
      const factory = new TransactionBuilderFactory(coinConfig);
      const builder = factory.getTransferBuilder();

      builder
        .sender(Accounts.account1.address)
        .nonce('0x0')
        .chainId(SandboxTransferData.chainId)
        .receiverId(Accounts.account2.address)
        .amount('1000000000000000000');

      const tx = (await builder.build()) as Transaction;
      const internalHex = tx.toInternalHex();

      const factory2 = new TransactionBuilderFactory(coinConfig);
      const builder2 = await factory2.from(internalHex);
      const tx2 = (await builder2.build()) as Transaction;

      tx2.signableHex.should.equal(tx.signableHex);
      tx2.id.should.equal(tx.id);
    });

    it('toBroadcastFormat should return Starknet RPC-ready JSON', async () => {
      const factory = new TransactionBuilderFactory(coinConfig);
      const builder = factory.getTransferBuilder();

      builder
        .sender(Accounts.account1.address)
        .nonce('0x0')
        .chainId(SandboxTransferData.chainId)
        .receiverId(Accounts.account2.address)
        .amount('1000000000000000000');

      const tx = (await builder.build()) as Transaction;
      const broadcast = tx.toBroadcastFormat();
      const parsed = JSON.parse(broadcast);

      parsed.type.should.equal('INVOKE');
      parsed.version.should.equal('0x3');
      parsed.sender_address.should.equal(Accounts.account1.address);
      parsed.calldata.should.be.Array();
      parsed.nonce.should.equal('0x0');
      parsed.resource_bounds.should.have.property('l2_gas');
      parsed.nonce_data_availability_mode.should.equal('L1');
      parsed.fee_data_availability_mode.should.equal('L1');
    });
  });

  describe('Bulk transfers', () => {
    const recipientA = { address: Accounts.account2.address, amount: '1000000000000000000' };
    const recipientB = { address: Accounts.account3.address, amount: '2000000000000000000' };
    const otherToken = Accounts.account3.address;

    const newBuilder = () =>
      new TransactionBuilderFactory(coinConfig)
        .getTransferBuilder()
        .sender(Accounts.account1.address)
        .nonce('0x0')
        .chainId(SandboxTransferData.chainId);

    it('should keep single-transfer edits working after build() and from(rawTx)', async () => {
      // An edit after build() must apply, not be shadowed by state written during the first build.
      const builder = newBuilder().receiverId(Accounts.account2.address).amount('1000');
      await builder.build();
      builder.tokenContractAddress(otherToken);
      const edited = (await builder.build()) as Transaction;
      edited.starknetTransactionData.calls[0].contractAddress.should.equal(otherToken);

      // After from(rawTx), editing only the receiver must keep the parsed amount and token.
      const original = (await newBuilder().receiverId(Accounts.account2.address).amount('1000').build()) as Transaction;
      const rebuilt = (await new TransactionBuilderFactory(coinConfig).from(
        original.toInternalHex()
      )) as TransferBuilder;
      rebuilt.receiverId(Accounts.account3.address);
      const explained = ((await rebuilt.build()) as Transaction).explainTransaction();
      explained.outputs.should.deepEqual([{ address: Accounts.account3.address, amount: '1000' }]);
    });

    it('should let the last of recipients() and receiverId()/amount() decide the mode', async () => {
      const single = (await newBuilder()
        .recipients([recipientA, recipientB])
        .receiverId(Accounts.account2.address)
        .amount('7')
        .build()) as Transaction;
      single.starknetTransactionData.calls.length.should.equal(1);

      const bulk = (await newBuilder()
        .receiverId(Accounts.account2.address)
        .amount('7')
        .recipients([recipientA, recipientB])
        .build()) as Transaction;
      bulk.starknetTransactionData.calls.length.should.equal(2);

      // The single-transfer fields are cleared by recipients(), so editing one of them alone is not enough.
      const rebuilt = (await new TransactionBuilderFactory(coinConfig).from(bulk.toInternalHex())) as TransferBuilder;
      await rebuilt
        .amount('5')
        .build()
        .should.be.rejectedWith(/Receiver is required/);
    });

    it('should reject invalid recipients', async () => {
      (() => newBuilder().recipients([])).should.throw(/At least one recipient/);
      (() => newBuilder().recipients([{ address: 'invalid', amount: '1' }])).should.throw(/Invalid receiver address/);
      for (const amount of ['abc', '1.5', '-1', '']) {
        (() => newBuilder().recipients([{ address: recipientA.address, amount }])).should.throw(BuildTransactionError);
        (() => newBuilder().recipients([{ address: recipientA.address, amount }])).should.throw(/Invalid amount/);
      }
      (() => newBuilder().amount('abc')).should.throw(/Invalid amount/);

      // Bulk transfers move the native STRK token only, whichever of the two calls comes first.
      (() => newBuilder().tokenContractAddress(otherToken).recipients([recipientA])).should.throw(/native STRK/);
      (() => newBuilder().recipients([recipientA]).tokenContractAddress(otherToken)).should.throw(/native STRK/);

      // A bulk transfer still needs a sender.
      await new TransactionBuilderFactory(coinConfig)
        .getTransferBuilder()
        .nonce('0x0')
        .chainId(SandboxTransferData.chainId)
        .recipients([recipientA])
        .build()
        .should.be.rejectedWith(/[Ss]ender/);
    });

    it('should refuse to rebuild a batch that contains anything but native STRK transfers', async () => {
      const bulk = (await newBuilder().recipients([recipientA, recipientB]).build()) as Transaction;
      const calls = bulk.starknetTransactionData.calls;
      const factory = new TransactionBuilderFactory(coinConfig);

      // A transfer next to an arbitrary call would be dropped by build(), which regenerates calls from transfers.
      await factory
        .from(rawTxWithCalls(bulk.toInternalHex(), [calls[0], nonTransferCall]))
        .should.be.rejectedWith(/native STRK transfer calls/);

      // A transfer on another token contract is not a native STRK bulk transfer either.
      const otherTokenTransfer = { ...calls[1], contractAddress: otherToken };
      await factory
        .from(rawTxWithCalls(bulk.toInternalHex(), [calls[0], otherTokenTransfer]))
        .should.be.rejectedWith(/native STRK transfer calls/);
    });
  });

  describe('Validation', () => {
    it('should reject build without sender', async () => {
      const factory = new TransactionBuilderFactory(coinConfig);
      const builder = factory.getTransferBuilder();
      builder
        .nonce('0x0')
        .chainId(SandboxTransferData.chainId)
        .receiverId(Accounts.account2.address)
        .amount('1000000000000000000');

      await builder.build().should.be.rejectedWith(/[Ss]ender/);
    });

    it('should reject build without nonce', async () => {
      const factory = new TransactionBuilderFactory(coinConfig);
      const builder = factory.getTransferBuilder();
      builder
        .sender(Accounts.account1.address)
        .chainId(SandboxTransferData.chainId)
        .receiverId(Accounts.account2.address)
        .amount('1000000000000000000');

      await builder.build().should.be.rejectedWith(/[Nn]once/);
    });

    it('should reject build without chainId', async () => {
      const factory = new TransactionBuilderFactory(coinConfig);
      const builder = factory.getTransferBuilder();
      builder
        .sender(Accounts.account1.address)
        .nonce('0x0')
        .receiverId(Accounts.account2.address)
        .amount('1000000000000000000');

      await builder.build().should.be.rejectedWith(/[Cc]hain/);
    });

    it('should reject build without receiver', async () => {
      const factory = new TransactionBuilderFactory(coinConfig);
      const builder = factory.getTransferBuilder();
      builder
        .sender(Accounts.account1.address)
        .nonce('0x0')
        .chainId(SandboxTransferData.chainId)
        .amount('1000000000000000000');

      await builder.build().should.be.rejectedWith(/[Rr]eceiver/);
    });

    it('should reject invalid sender address', () => {
      const factory = new TransactionBuilderFactory(coinConfig);
      const builder = factory.getTransferBuilder();
      (() => builder.sender('invalid')).should.throw(/[Ii]nvalid/);
    });

    it('should reject invalid receiver address', () => {
      const factory = new TransactionBuilderFactory(coinConfig);
      const builder = factory.getTransferBuilder();
      (() => builder.receiverId('invalid')).should.throw(/[Ii]nvalid/);
    });
  });
});
