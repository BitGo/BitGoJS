import assert from 'assert';
import { coins } from '@bitgo/statics';
import { computeHashText } from '../../src/lib/hash';
import { Transaction } from '../../src/lib/transaction';
import { TransactionBuilderFactory } from '../../src/lib/transactionBuilderFactory';
import { TransferBuilder } from '../../src/lib/transferBuilder';
import { docsAddress, mined, nodeHashed } from '../resources/vfx';

const testnet = new TransactionBuilderFactory(coins.get('tvfx'));
const mainnet = new TransactionBuilderFactory(coins.get('vfx'));

/** A builder with every input set from a vector; the caller overrides what it tests. */
function from(vector: { fields: typeof mined.hsmSigned.fields }, amount: string): TransferBuilder {
  const f = vector.fields;
  return testnet
    .getTransferBuilder()
    .sender(f.FromAddress)
    .to(f.ToAddress, amount)
    .nonce(f.Nonce)
    .timestamp(f.Timestamp);
}

describe('VFX transfer builder', function () {
  describe('rebuilding known transactions', function () {
    it('rebuilds the mined HSM-signed transfer: same hash, fee and internal hex', async function () {
      const tx = (await from(mined.hsmSigned, '1000000').build()) as Transaction;
      assert.strictEqual(tx.id, mined.hsmSigned.hash);
      assert.strictEqual(tx.fields.Fee, mined.hsmSigned.fields.Fee);
      assert.deepStrictEqual(JSON.parse(Buffer.from(tx.toInternalHex(), 'hex').toString('utf8')), {
        ...mined.hsmSigned.fields,
        Hash: mined.hsmSigned.hash,
      });
    });

    it('rebuilds the mined funding transfer (nonce 13): same hash and fee', async function () {
      const tx = (await from(mined.funding, '10000000').build()) as Transaction;
      assert.strictEqual(tx.id, mined.funding.hash);
      assert.strictEqual(tx.fields.Fee, mined.funding.fields.Fee);
    });

    it('rebuilds the node-hashed transfer, whose fee rounds to exactly 0.000006', async function () {
      const tx = (await from(nodeHashed, '50000000').build()) as Transaction;
      assert.strictEqual(tx.id, nodeHashed.hash);
      assert.strictEqual(tx.fields.Fee, '0.000006');
    });
  });

  describe('output format', function () {
    it('writes a whole-number amount as 1.0 everywhere', async function () {
      const tx = (await from(mined.hsmSigned, '100000000').build()) as Transaction;
      assert.strictEqual(tx.fields.Amount, '1.0');
      assert.match(Buffer.from(tx.toInternalHex(), 'hex').toString('utf8'), /"Amount":"1\.0"/);
    });

    it('builds the smallest amount, 1 base unit, as 0.00000001', async function () {
      const tx = (await from(mined.hsmSigned, '1').build()) as Transaction;
      assert.strictEqual(tx.fields.Amount, '0.00000001');
    });

    it('always sets type TX and null Data', async function () {
      const tx = (await from(mined.hsmSigned, '1').build()) as Transaction;
      assert.strictEqual(tx.fields.TransactionType, 'TX');
      assert.strictEqual(tx.fields.Data, null);
    });

    it('round-trips through from(internal hex)', async function () {
      const tx = (await from(mined.hsmSigned, '123456789').nonce(7).build()) as Transaction;
      const rebuilt = (await testnet.from(tx.toInternalHex()).build()) as Transaction;
      assert.strictEqual(rebuilt.id, tx.id);
      assert.strictEqual(rebuilt.toInternalHex(), tx.toInternalHex());
    });
  });

  describe('sendMany as consecutive single transfers', function () {
    it('gives each nonce its own hash and a fee that matches its own size', async function () {
      const txs = await Promise.all(
        [0, 1, 9, 10].map(async (nonce) => (await from(mined.hsmSigned, '1000000').nonce(nonce).build()) as Transaction)
      );
      assert.strictEqual(new Set(txs.map((tx) => tx.id)).size, txs.length);
      txs.forEach((tx) => assert.strictEqual(tx.id, computeHashText(tx.fields)));
      // One more digit in the nonce adds one character to the size template: 308 → 309, fee unchanged at 8 places.
      assert.deepStrictEqual(
        txs.map((tx) => tx.fields.Fee),
        ['0.00000602', '0.00000602', '0.00000602', '0.00000604']
      );
    });
  });

  describe('mainnet', function () {
    it('builds with mainnet addresses and rejects testnet ones', async function () {
      const tx = (await mainnet
        .getTransferBuilder()
        .sender(docsAddress.address)
        .to(docsAddress.address, '100000000')
        .nonce(0)
        .timestamp(mined.hsmSigned.fields.Timestamp)
        .build()) as Transaction;
      assert.strictEqual(tx.fields.FromAddress, docsAddress.address);
      assert.throws(() => mainnet.getTransferBuilder().sender(mined.hsmSigned.fields.FromAddress), /Invalid address/);
    });
  });

  describe('input validation', function () {
    const builder = (): TransferBuilder => testnet.getTransferBuilder();

    it('rejects an invalid sender or recipient', function () {
      assert.throws(() => builder().sender(docsAddress.address), /Invalid address/);
      assert.throws(() => builder().sender('not-an-address'), /Invalid address/);
      assert.throws(() => builder().to(docsAddress.address, '1'), /Invalid address/);
    });

    it('rejects a zero, negative, fractional or non-numeric amount', function () {
      const to = mined.hsmSigned.fields.ToAddress;
      ['0', '-1', '1.5', 'abc'].forEach((amount) =>
        assert.throws(() => builder().to(to, amount), /Invalid amount/, amount)
      );
    });

    it('rejects a negative or fractional nonce', function () {
      assert.throws(() => builder().nonce(-1), /Invalid nonce/);
      assert.throws(() => builder().nonce(1.5), /Invalid nonce/);
    });

    it('rejects a zero, negative or fractional timestamp', function () {
      [0, -1, 1.5].forEach((timestamp) =>
        assert.throws(() => builder().timestamp(timestamp), /Invalid timestamp/, String(timestamp))
      );
    });

    it('requires sender, nonce, timestamp and recipient before building', async function () {
      const f = mined.hsmSigned.fields;
      await assert.rejects(
        builder().to(f.ToAddress, '1').nonce(0).timestamp(f.Timestamp).build(),
        /Sender is required/
      );
      await assert.rejects(
        builder().sender(f.FromAddress).to(f.ToAddress, '1').timestamp(f.Timestamp).build(),
        /Nonce is required/
      );
      await assert.rejects(
        builder().sender(f.FromAddress).to(f.ToAddress, '1').nonce(0).build(),
        /Timestamp is required/
      );
      await assert.rejects(
        builder().sender(f.FromAddress).nonce(0).timestamp(f.Timestamp).build(),
        /Recipient and amount are required/
      );
    });
  });

  describe('TSS only', function () {
    it('refuses single-key signing and wallet initialization', function () {
      assert.throws(() => testnet.getTransferBuilder().validateKey({ key: '00'.repeat(32) }), /TSS only/);
      assert.throws(() => testnet.getTransferBuilder().sign({ key: '00'.repeat(32) }), /TSS only/);
      assert.throws(() => testnet.getWalletInitializationBuilder(), /no initialization transaction/);
    });
  });
});
