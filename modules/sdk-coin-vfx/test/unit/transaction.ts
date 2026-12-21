import assert from 'assert';
import { coins } from '@bitgo/statics';
import { decodeSignature } from '../../src/lib/signature';
import { Transaction } from '../../src/lib/transaction';
import { TransactionBuilderFactory } from '../../src/lib/transactionBuilderFactory';
import { mined } from '../resources/vfx';

const tvfx = coins.get('tvfx');
const factory = new TransactionBuilderFactory(tvfx);
const internalHex = (fields: Record<string, unknown>): string =>
  Buffer.from(JSON.stringify(fields), 'utf8').toString('hex');

describe('VFX transaction', function () {
  it('parses the internal format, recomputes the hash and exposes the signable hash text', function () {
    const tx = new Transaction(tvfx);
    tx.fromRawTransaction(internalHex(mined.hsmSigned.fields));
    assert.strictEqual(tx.id, mined.hsmSigned.hash);
    assert.strictEqual(Buffer.from(tx.signableHex, 'hex').toString('utf8'), mined.hsmSigned.hash);
    assert.deepStrictEqual(JSON.parse(Buffer.from(tx.toInternalHex(), 'hex').toString('utf8')), {
      ...mined.hsmSigned.fields,
      Hash: mined.hsmSigned.hash,
    });
  });

  it('accepts a matching Hash and rejects a wrong one', function () {
    const tx = new Transaction(tvfx);
    tx.fromRawTransaction(internalHex({ ...mined.funding.fields, Hash: mined.funding.hash }));
    assert.throws(
      () => tx.fromRawTransaction(internalHex({ ...mined.funding.fields, Hash: mined.hsmSigned.hash })),
      /does not match/
    );
  });

  const rejected: [string, Record<string, unknown>][] = [
    ['a whole number without .0', { Amount: '1' }],
    ['a trailing zero', { Amount: '0.010' }],
    ['a numeric Amount', { Amount: 0.01 }],
    ['an exponent fee', { Fee: '6.02e-6' }],
    ['more than 8 decimals', { Amount: '0.000000001' }],
    ['Data as the string "null"', { Data: 'null' }],
    ['a non-TX type', { TransactionType: 'VBTC_V2_TRANSFER' }],
    ['a mainnet recipient on testnet', { ToAddress: 'R9Ng1rDS2YgB7R2bJMU3RKzVXSriXLRsBR' }],
    ['a negative nonce', { Nonce: -1 }],
    ['an unexpected field', { Memo: 'x' }],
    ['a Signature field', { Signature: mined.hsmSigned.signature }],
    ['a zero amount', { Amount: '0.0' }],
  ];
  rejected.forEach(([what, change]) => {
    it(`rejects ${what}`, function () {
      const tx = new Transaction(tvfx);
      assert.throws(() => tx.fromRawTransaction(internalHex({ ...mined.hsmSigned.fields, ...change })));
    });
  });

  it('adds the on-chain signature and writes the node broadcast JSON', function () {
    const tx = new Transaction(tvfx);
    tx.fromRawTransaction(internalHex(mined.hsmSigned.fields));
    const { r, s, publicKey } = decodeSignature(mined.hsmSigned.signature);
    tx.addSignature(r, s, publicKey);
    const body = tx.toBroadcastFormat();
    assert.match(body, /"Amount":0\.01,/);
    assert.match(body, /"Fee":0\.00000602,/);
    assert.match(body, /"Data":null,/);
    assert.match(body, /"TransactionType":0\}$/);
    const parsed = JSON.parse(body);
    assert.strictEqual(parsed.Hash, mined.hsmSigned.hash);
    assert.strictEqual(parsed.Signature, mined.hsmSigned.signature);
  });

  it('refuses a signature from a key that does not own the sender address, or over another hash', function () {
    const tx = new Transaction(tvfx);
    tx.fromRawTransaction(internalHex(mined.hsmSigned.fields));
    const other = decodeSignature(mined.funding.signature);
    assert.throws(() => tx.addSignature(other.r, other.s, other.publicKey), /sender address/);
    const own = decodeSignature(mined.hsmSigned.signature);
    assert.throws(() => tx.addSignature(other.r, other.s, own.publicKey), /does not verify/);
  });

  it('refuses to broadcast an unsigned transaction', function () {
    const tx = new Transaction(tvfx);
    tx.fromRawTransaction(internalHex(mined.hsmSigned.fields));
    assert.throws(() => tx.toBroadcastFormat(), /not signed/);
  });

  it('explains amount and fee in base units', function () {
    const tx = new Transaction(tvfx);
    tx.fromRawTransaction(internalHex(mined.halfVfx.fields));
    const explained = tx.explainTransaction();
    assert.deepStrictEqual(explained.outputs, [{ address: mined.halfVfx.fields.ToAddress, amount: '50000000' }]);
    assert.strictEqual(explained.outputAmount, '50000000');
    assert.deepStrictEqual(explained.fee, { fee: '600' });
  });
});

describe('VFX transfer builder', function () {
  const build = async (amount: string, nonce: number) =>
    factory
      .getTransferBuilder()
      .sender(mined.halfVfx.fields.FromAddress)
      .to(mined.halfVfx.fields.ToAddress, amount)
      .nonce(nonce)
      .timestamp(mined.halfVfx.fields.Timestamp)
      .build();

  it('rebuilds a mined transaction: same hash and fee', async function () {
    const tx = (await build('50000000', 0)) as Transaction;
    assert.strictEqual(tx.id, mined.halfVfx.hash);
    assert.strictEqual(tx.fields.Fee, mined.halfVfx.fields.Fee);
  });

  it('writes a whole-number amount as 1.0 everywhere', async function () {
    const tx = (await build('100000000', 3)) as Transaction;
    assert.strictEqual(tx.fields.Amount, '1.0');
    assert.match(Buffer.from(tx.toInternalHex(), 'hex').toString('utf8'), /"Amount":"1\.0"/);
  });

  it('round-trips through from(internal hex)', async function () {
    const tx = (await build('123456789', 7)) as Transaction;
    const rebuilt = (await factory.from(tx.toInternalHex()).build()) as Transaction;
    assert.strictEqual(rebuilt.id, tx.id);
    assert.strictEqual(rebuilt.toInternalHex(), tx.toInternalHex());
  });

  it('rejects a bad recipient, a non-positive or fractional amount and missing fields', async function () {
    const builder = factory.getTransferBuilder();
    assert.throws(() => builder.to('R9Ng1rDS2YgB7R2bJMU3RKzVXSriXLRsBR', '1'), /Invalid address/);
    assert.throws(() => builder.to(mined.halfVfx.fields.ToAddress, '0'), /Invalid amount/);
    assert.throws(() => builder.to(mined.halfVfx.fields.ToAddress, '1.5'), /Invalid amount/);
    assert.throws(() => builder.nonce(-1), /Invalid nonce/);
    await assert.rejects(builder.to(mined.halfVfx.fields.ToAddress, '1').build(), /Sender is required/);
  });
});
