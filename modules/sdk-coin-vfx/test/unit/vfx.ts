import assert from 'assert';
import { BitGoAPI } from '@bitgo/sdk-api';
import { TestBitGo, TestBitGoAPI } from '@bitgo/sdk-test';
import { coins } from '@bitgo/statics';
import { createHash } from 'crypto';
import { Transaction, TransactionBuilderFactory, Vfx } from '../../src';
import { mined } from '../resources/vfx';

/** secp256k1 MPC common keychain (shared with the ICP tests); addresses derived independently. */
const commonKeychain =
  '036b38ca5e63e9800b5040af498eb6e9a9c77e244ac2858edafa4bd0926a635731c3fabde9007a5771e93621d9fcb1c879660208dc79cc609fe8ddd189f7a955ab';
const keychains = [{ commonKeychain }, { commonKeychain }, { commonKeychain }];
const derived = {
  testnet: { 0: 'xE9FTsd5W9L1TUEz4GRmmsHiKHGcHNMayH', 1: 'xLeXPmfYdFSycA75ebcNeRr93vzvp7HMgh' },
  mainnet: { 0: 'RF7oeWftqFeYV6WKAxnESDL8rSRyZGzABi' },
};

const internalHex = (fields: Record<string, unknown>): string =>
  Buffer.from(JSON.stringify(fields), 'utf8').toString('hex');

describe('VerifiedX coin', function () {
  let bitgo: TestBitGoAPI;
  let vfx: Vfx;
  let tvfx: Vfx;

  before(function () {
    bitgo = TestBitGo.decorate(BitGoAPI, { env: 'test' });
    bitgo.safeRegister('vfx', Vfx.createInstance);
    bitgo.safeRegister('tvfx', Vfx.createInstance);
    bitgo.initializeTestVars();
    vfx = bitgo.coin('vfx') as Vfx;
    tvfx = bitgo.coin('tvfx') as Vfx;
  });

  it('describes the coin', function () {
    assert.strictEqual(vfx.getChain(), 'vfx');
    assert.strictEqual(tvfx.getChain(), 'tvfx');
    assert.strictEqual(vfx.getFamily(), 'vfx');
    assert.strictEqual(vfx.getFullName(), 'VerifiedX');
    assert.strictEqual(tvfx.getFullName(), 'Testnet VerifiedX');
    assert.strictEqual(vfx.getBaseFactor(), 1e8);
    assert.strictEqual(vfx.supportsTss(), true);
    assert.strictEqual(vfx.getDefaultMultisigType(), 'tss');
    assert.strictEqual(vfx.getMPCAlgorithm(), 'ecdsa');
  });

  it('hashes the signable hex with SHA-256, giving the on-chain signing digest', function () {
    const tx = new Transaction(coins.get('tvfx'));
    tx.fromRawTransaction(internalHex(mined.hsmSigned.fields));
    const digest = vfx.getHashFunction().update(Buffer.from(tx.signableHex, 'hex')).digest('hex');
    assert.strictEqual(digest, createHash('sha256').update(mined.hsmSigned.hash, 'utf8').digest('hex'));
  });

  it('validates addresses for its own network only', function () {
    assert.strictEqual(tvfx.isValidAddress(mined.hsmSigned.fields.FromAddress), true);
    assert.strictEqual(vfx.isValidAddress(mined.hsmSigned.fields.FromAddress), false);
    assert.strictEqual(vfx.isValidAddress(derived.mainnet[0]), true);
  });

  it('generates key pairs with a valid compressed public key', function () {
    const { pub, prv } = vfx.generateKeyPair(Buffer.alloc(64, 7));
    assert.ok(pub && vfx.isValidPub(pub));
    assert.strictEqual(vfx.isValidPrv(prv), true);
    assert.deepStrictEqual(vfx.generateKeyPair(Buffer.alloc(64, 7)), { pub, prv });
  });

  it('refuses single-key signing', async function () {
    await assert.rejects(vfx.signTransaction({} as never));
  });

  describe('isWalletAddress', function () {
    it('accepts the addresses derived from the common keychain', async function () {
      assert.strictEqual(await tvfx.isWalletAddress({ address: derived.testnet[0], keychains, index: 0 }), true);
      assert.strictEqual(await tvfx.isWalletAddress({ address: derived.testnet[1], keychains, index: 1 }), true);
      assert.strictEqual(await vfx.isWalletAddress({ address: derived.mainnet[0], keychains, index: 0 }), true);
    });

    it('rejects an address at the wrong index or from another key', async function () {
      await assert.rejects(
        tvfx.isWalletAddress({ address: derived.testnet[1], keychains, index: 0 }),
        /is not a wallet address/
      );
      await assert.rejects(
        tvfx.isWalletAddress({ address: mined.hsmSigned.fields.FromAddress, keychains, index: 0 }),
        /is not a wallet address/
      );
    });

    it('rejects an invalid address', async function () {
      await assert.rejects(
        tvfx.isWalletAddress({ address: derived.mainnet[0], keychains, index: 0 }),
        /invalid address/
      );
    });
  });

  describe('verifyTransaction', function () {
    const factory = new TransactionBuilderFactory(coins.get('tvfx'));
    const fields = mined.hsmSigned.fields;
    const txHex = internalHex({ ...fields, Hash: mined.hsmSigned.hash });
    const signableHex = Buffer.from(mined.hsmSigned.hash, 'utf8').toString('hex');
    const recipients = [{ address: fields.ToAddress, amount: '1000000' }];
    const wallet = { coinSpecific: () => ({ rootAddress: fields.FromAddress }) };
    const verify = (overrides: Record<string, unknown> = {}) =>
      tvfx.verifyTransaction({
        txParams: { recipients },
        txPrebuild: { txHex, txInfo: signableHex },
        wallet,
        ...overrides,
      } as never);

    it('accepts the transaction that matches the intent', async function () {
      assert.strictEqual(await verify(), true);
    });

    it('rejects a signableHex that is not the transaction hash', async function () {
      const spoofed = Buffer.from(mined.funding.hash, 'utf8').toString('hex');
      await assert.rejects(verify({ txPrebuild: { txHex, txInfo: spoofed } }), /signableHex does not match/);
    });

    it('rejects a different recipient or amount', async function () {
      await assert.rejects(
        verify({ txParams: { recipients: [{ address: mined.funding.fields.FromAddress, amount: '1000000' }] } }),
        /does not match/
      );
      await assert.rejects(
        verify({ txParams: { recipients: [{ address: fields.ToAddress, amount: '1000001' }] } }),
        /does not match/
      );
    });

    it('rejects more than one recipient', async function () {
      await assert.rejects(
        verify({ txParams: { recipients: [...recipients, ...recipients] } }),
        /more than 1 destination/
      );
    });

    it('rejects a fee that is not the formula fee', async function () {
      const tx = factory.from(internalHex(fields)).transaction;
      tx.fields = { ...fields, Fee: '0.0001' };
      await assert.rejects(verify({ txPrebuild: { txHex: tx.toInternalHex() } }), /fee/);
    });

    it('rejects a sender that is not the wallet root address', async function () {
      await assert.rejects(
        verify({ wallet: { coinSpecific: () => ({ rootAddress: mined.funding.fields.FromAddress }) } }),
        /is not the wallet address/
      );
    });

    it('fails closed when the wallet root address is unknown', async function () {
      await assert.rejects(verify({ wallet: { coinSpecific: () => ({}) } }), /missing wallet root address/);
      await assert.rejects(verify({ wallet: undefined }), /missing wallet root address/);
    });

    it('fails closed without exactly one recipient', async function () {
      await assert.rejects(verify({ txParams: {} }), /missing recipients/);
      await assert.rejects(verify({ txParams: { recipients: [] } }), /missing recipients/);
      await assert.rejects(verify({ txParams: undefined }), /missing recipients/);
    });

    it('rejects serialized bytes that are not the canonical form', async function () {
      const json = Buffer.from(txHex, 'hex').toString('utf8');
      const variants = {
        'keys reordered': JSON.stringify({ Hash: mined.hsmSigned.hash, ...fields }),
        'whitespace added': JSON.stringify(JSON.parse(json), null, 1),
        'Hash omitted': JSON.stringify(fields),
        'duplicate Amount': json.replace('"Amount":"0.01"', '"Amount":"9.0","Amount":"0.01"'),
      };
      for (const [what, variant] of Object.entries(variants)) {
        await assert.rejects(
          verify({ txPrebuild: { txHex: Buffer.from(variant, 'utf8').toString('hex'), txInfo: signableHex } }),
          /not in canonical form/,
          what
        );
      }
    });

    it('accepts the canonical hex in upper case', async function () {
      assert.strictEqual(await verify({ txPrebuild: { txHex: txHex.toUpperCase(), txInfo: signableHex } }), true);
    });

    it('explains the transaction and checks signableHex', async function () {
      const explained = await tvfx.explainTransaction({ transactionHex: txHex, signableHex });
      assert.deepStrictEqual(explained.outputs, recipients);
      assert.strictEqual(explained.id, mined.hsmSigned.hash);
      const built = await factory.from(txHex).build();
      assert.strictEqual(built.id, mined.hsmSigned.hash);
    });
  });
});
