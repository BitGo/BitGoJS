import * as assert from 'assert';
import { createHash } from 'crypto';

import {
  buildLockAddress,
  buildLockOutputScript,
  buildLockScript,
  buildUnlockScript,
  computeRegisterPreimage,
} from '@stacks/bitcoin-staking';
import { address, bip32, Descriptor } from '@bitgo/wasm-utxo';
import { getKeyTriple } from '@bitgo/wasm-utxo/testutils';

import {
  createPox5LockupDescriptor,
  createPox5LockupScriptPubKey,
  derivePox5StakerKeys,
  getPox5UnlockBytes,
  parsePox5LockupDescriptor,
  Pox5LockupDescriptorParams,
} from '../../../src/pox5';

type BIP32Interface = bip32.BIP32Interface;

const OPCODES: Record<string, number> = {
  OP_0: 0x00,
  OP_IF: 0x63,
  OP_ELSE: 0x67,
  OP_ENDIF: 0x68,
  OP_VERIFY: 0x69,
  OP_SIZE: 0x82,
  OP_EQUAL: 0x87,
  OP_EQUALVERIFY: 0x88,
  OP_SHA256: 0xa8,
  OP_CHECKSIG: 0xac,
  OP_CHECKMULTISIG: 0xae,
  OP_CLTV: 0xb1,
};

function getBip32Triple(): [BIP32Interface, BIP32Interface, BIP32Interface] {
  const [user, backup, bitgo] = getKeyTriple('default');
  return [user, backup, bitgo];
}

function sha256(value: Uint8Array): Buffer {
  return createHash('sha256').update(value).digest();
}

function params(overrides: Partial<Pox5LockupDescriptorParams> = {}): Pox5LockupDescriptorParams {
  const stakerKeys = getBip32Triple();
  const earlyExitKey = Buffer.from(stakerKeys[0].derive(9).publicKey);
  return {
    unlockHeight: 840_000,
    stakerCommitment: sha256(computeRegisterPreimage('SP000000000000000000002Q6VF78')),
    earlyExitKey,
    stakerKeys,
    ...overrides,
  };
}

function asmToScript(asm: string): Buffer {
  const tokens = asm.split(' ');
  const chunks: Buffer[] = [];
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index];
    const push = token.match(/^OP_PUSHBYTES_(\d+)$/);
    if (push) {
      const bytes = Buffer.from(tokens[++index], 'hex');
      assert.strictEqual(bytes.length, Number(push[1]));
      chunks.push(Buffer.of(bytes.length), bytes);
      continue;
    }
    const number = token.match(/^OP_PUSHNUM_(\d+)$/);
    if (number) {
      chunks.push(Buffer.of(0x50 + Number(number[1])));
      continue;
    }
    const opcode = OPCODES[token];
    assert.notStrictEqual(opcode, undefined, `unsupported ASM token ${token}`);
    chunks.push(Buffer.of(opcode));
  }
  return Buffer.concat(chunks);
}

function encodeTwoOfThreeUnlock(keys: [Buffer, Buffer, Buffer]): Buffer {
  return Buffer.concat([Buffer.of(0x52), ...keys.flatMap((key) => [Buffer.of(33), key]), Buffer.of(0x53, 0xae)]);
}

describe('PoX-5 lockup descriptors', function () {
  it('renders the required byte-identical canonical script and P2WSH output', function () {
    const derivable = params();
    const stakerKeys = derivePox5StakerKeys(
      derivable.stakerKeys as [BIP32Interface, BIP32Interface, BIP32Interface],
      0
    );
    const definite = { ...derivable, stakerKeys };
    const descriptor = createPox5LockupDescriptor(definite);
    const localWitnessScript = asmToScript(descriptor.toAsmString());
    const unlockBytes = getPox5UnlockBytes(descriptor);
    assert.deepStrictEqual(unlockBytes, encodeTwoOfThreeUnlock(stakerKeys));
    const earlyUnlockBytes = buildUnlockScript(definite.earlyExitKey);
    const sdkWitnessScript = Buffer.from(
      buildLockScript({
        stxAddress: 'SP000000000000000000002Q6VF78',
        unlockHeight: definite.unlockHeight,
        unlockBytes,
        earlyUnlockBytes,
        validateEarlyUnlockBytes: false,
      })
    );

    assert.deepStrictEqual(localWitnessScript, sdkWitnessScript);
    assert.ok(descriptor.toAsmString().includes('OP_SHA256 OP_PUSHBYTES_32'));
    assert.ok(descriptor.toAsmString().includes('OP_EQUALVERIFY OP_PUSHBYTES_33'));

    const localScriptPubKey = createPox5LockupScriptPubKey(definite);
    const sdkScriptPubKey = Buffer.from(
      buildLockOutputScript({
        stxAddress: 'SP000000000000000000002Q6VF78',
        unlockHeight: definite.unlockHeight,
        unlockBytes,
        earlyUnlockBytes,
      })
    );
    assert.deepStrictEqual(localScriptPubKey, sdkScriptPubKey);
    assert.strictEqual(
      address.fromOutputScriptWithCoin(localScriptPubKey, 'btc'),
      buildLockAddress({
        stxAddress: 'SP000000000000000000002Q6VF78',
        unlockHeight: definite.unlockHeight,
        unlockBytes,
        earlyUnlockBytes,
        network: 'mainnet',
        validateEarlyUnlockBytes: false,
      })
    );
  });

  it('supports derivation and preserves wildcard keys until an index is selected', function () {
    const value = params();
    const descriptor = createPox5LockupDescriptor(value);
    const wildcard = parsePox5LockupDescriptor(descriptor);
    const derived = parsePox5LockupDescriptor(descriptor.atDerivationIndex(4));

    assert.ok(wildcard);
    assert.strictEqual(wildcard.stakerKeys, undefined);
    assert.ok(wildcard.stakerKeyStrings.every((key) => key.endsWith('/*')));
    assert.ok(derived?.stakerKeys);
    assert.deepStrictEqual(
      derived?.stakerKeys,
      derivePox5StakerKeys(value.stakerKeys as [BIP32Interface, BIP32Interface, BIP32Interface], 4)
    );
    assert.ok(derived?.stakerKeys);
    assert.deepStrictEqual(
      getPox5UnlockBytes(descriptor.atDerivationIndex(4)),
      encodeTwoOfThreeUnlock(derived.stakerKeys)
    );
    assert.throws(() => getPox5UnlockBytes(descriptor), /keys must be concrete/);
  });

  it('rejects noncanonical parameter values and descriptor templates', function () {
    assert.throws(() => createPox5LockupDescriptor(params({ unlockHeight: 0 })));
    assert.throws(() => createPox5LockupDescriptor(params({ unlockHeight: 500_000_000 })));
    assert.throws(() => createPox5LockupDescriptor(params({ stakerCommitment: Buffer.alloc(31) })));
    assert.throws(() => createPox5LockupDescriptor(params({ earlyExitKey: Buffer.alloc(32) })));
    assert.throws(() =>
      createPox5LockupDescriptor(
        params({ stakerKeys: [getBip32Triple()[0], Buffer.alloc(33, 2), Buffer.alloc(33, 2)] })
      )
    );
    const validKey = params().earlyExitKey.toString('hex');
    const nonPox5Descriptor = Descriptor.fromString(`wsh(pk(${validKey}))`, 'definite');
    assert.strictEqual(parsePox5LockupDescriptor(nonPox5Descriptor), undefined);
    assert.throws(() => getPox5UnlockBytes(nonPox5Descriptor), /not a canonical PoX-5/);
  });
});

describe('PoX-5 lockup descriptors with scriptForm', function () {
  // Test keys only. Fixed vector of the SI-2977 HSM firmware proposal.
  const user = '0318b490452cc2e9857d92c3306c39c77e4674f725d3640e421f3644bf7659170b';
  const backup = '038097cdf7e9a7710ae8b3ab47a54b0db6f857c07e4d511cad5b30cc6355f35938';
  const bitgo = '0227e2c7ebe4f0bd6548f18575655cc8c5419a35f3afbfdf2e7d5959eff9aa72f9';
  const cosigner = '039bf5c9e525c31b0b11c2c600ecfcc4454e9acc1cab278d35707f06207af76463';
  const commitment = sha256(Buffer.alloc(32, 0x42));
  const branches = `v:or_i(after(840000),and_v(v:sha256(${commitment.toString('hex')}),pk(${cosigner})))`;
  const multiString = `wsh(and_v(${branches},multi(2,${user},${backup},${bitgo})))`;
  const pkhThreshString = `wsh(and_v(${branches},thresh(2,pkh(${user}),a:pkh(${backup}),a:pkh(${bitgo}))))`;
  const pkhThreshWitnessScript =
    '630340d10cb16782012088a820425ed4e4a36b30ea21b90e21c712c649e8214c29b7eaf68089d1039c6e55384c882103' +
    '9bf5c9e525c31b0b11c2c600ecfcc4454e9acc1cab278d35707f06207af76463ac686976a914fccd4ecaf9396f5f2816' +
    '3f99561e6a2d6705055088ac6b76a9145682c4ef0eb8107a22ade22713460ae10967d2f888ac6c936b76a914e4741f8e' +
    '6d1d5f933a4d0699e6b71b8a146a660f88ac6c935287';

  function vectorParams(scriptForm?: 'multi' | 'pkhThresh'): Pox5LockupDescriptorParams {
    return {
      unlockHeight: 840_000,
      stakerCommitment: commitment,
      earlyExitKey: Buffer.from(cosigner, 'hex'),
      stakerKeys: [Buffer.from(user, 'hex'), Buffer.from(backup, 'hex'), Buffer.from(bitgo, 'hex')],
      ...(scriptForm ? { scriptForm } : {}),
    };
  }

  function withoutChecksum(descriptor: Descriptor): string {
    return descriptor.toString().split('#')[0];
  }

  it('keeps the default form byte-identical, also when multi is explicit', function () {
    assert.strictEqual(withoutChecksum(createPox5LockupDescriptor(vectorParams())), multiString);
    assert.strictEqual(withoutChecksum(createPox5LockupDescriptor(vectorParams('multi'))), multiString);
    const [a, b, c] = getBip32Triple().map((key) => key.neutered().toBase58() + '/*');
    assert.ok(withoutChecksum(createPox5LockupDescriptor(params())).endsWith(`,multi(2,${a},${b},${c})))`));
  });

  it('builds the pkhThresh form with the vector witness script', function () {
    const descriptor = createPox5LockupDescriptor(vectorParams('pkhThresh'));
    assert.strictEqual(withoutChecksum(descriptor), pkhThreshString);
    assert.strictEqual(Buffer.from(descriptor.encode()).toString('hex'), pkhThreshWitnessScript);
    assert.strictEqual(
      createPox5LockupScriptPubKey(vectorParams('pkhThresh')).toString('hex'),
      '0020dbfcf5fe8653af6f08bd2516df63ffbf4bc8c4f56f2317e66d69822267984ca8'
    );
  });

  it('parses both forms and reports the scriptForm', function () {
    for (const scriptForm of ['multi', 'pkhThresh'] as const) {
      const info = parsePox5LockupDescriptor(createPox5LockupDescriptor(vectorParams(scriptForm)));
      assert.ok(info, `${scriptForm} is not parsed`);
      assert.strictEqual(info.scriptForm, scriptForm);
    }
    const info = parsePox5LockupDescriptor(Descriptor.fromString(pkhThreshString, 'definite'));
    assert.ok(info, 'pkhThresh descriptor string is not parsed');
    assert.strictEqual(info.unlockHeight, 840_000);
    assert.deepStrictEqual(info.stakerCommitment, commitment);
    assert.strictEqual(info.earlyExitKey.toString('hex'), cosigner);
    assert.deepStrictEqual(info.stakerKeyStrings, [user, backup, bitgo]);
    assert.deepStrictEqual(info.stakerKeys, vectorParams().stakerKeys);
  });

  it('returns the 83 bytes after OP_ENDIF OP_VERIFY as pkhThresh unlock bytes', function () {
    const descriptor = Descriptor.fromString(pkhThreshString, 'definite');
    const unlockBytes = getPox5UnlockBytes(descriptor);
    const witnessScript = Buffer.from(descriptor.encode());

    assert.strictEqual(unlockBytes.length, 83);
    assert.deepStrictEqual(witnessScript.subarray(-85, -83), Buffer.of(OPCODES.OP_ENDIF, OPCODES.OP_VERIFY));
    assert.deepStrictEqual(unlockBytes, witnessScript.subarray(-83));
    assert.deepStrictEqual(
      Buffer.from(
        buildLockScript({
          stxAddress: 'SP000000000000000000002Q6VF78',
          unlockHeight: 840_000,
          unlockBytes,
          earlyUnlockBytes: buildUnlockScript(Buffer.from(cosigner, 'hex')),
          validateEarlyUnlockBytes: false,
        })
      ),
      Buffer.from(
        createPox5LockupDescriptor({
          ...vectorParams('pkhThresh'),
          stakerCommitment: sha256(computeRegisterPreimage('SP000000000000000000002Q6VF78')),
        }).encode()
      )
    );
  });

  it('supports derivation of the pkhThresh form', function () {
    const value = params({ scriptForm: 'pkhThresh' });
    const descriptor = createPox5LockupDescriptor(value);
    assert.ok(descriptor.toString().includes('thresh(2,pkh('), 'descriptor is not pkhThresh');

    const wildcard = parsePox5LockupDescriptor(descriptor);
    assert.ok(wildcard);
    assert.strictEqual(wildcard.stakerKeys, undefined);
    assert.ok(wildcard.stakerKeyStrings.every((key) => key.endsWith('/*')));
    const derived = parsePox5LockupDescriptor(descriptor.atDerivationIndex(4));
    assert.deepStrictEqual(
      derived?.stakerKeys,
      derivePox5StakerKeys(value.stakerKeys as [BIP32Interface, BIP32Interface, BIP32Interface], 4)
    );
    assert.strictEqual(getPox5UnlockBytes(descriptor.atDerivationIndex(4)).length, 83);
    assert.throws(() => getPox5UnlockBytes(descriptor), /keys must be concrete/);
  });

  const duplicateError = /duplicate|distinct|unique/i;
  const duplicatePositions = [
    [0, 1],
    [0, 2],
    [1, 2],
  ];

  for (const scriptForm of ['multi', 'pkhThresh'] as const) {
    it(`rejects duplicate staker keys when building the ${scriptForm} form`, function () {
      for (const [from, to] of duplicatePositions) {
        const bufferKeys = vectorParams().stakerKeys;
        bufferKeys[to] = bufferKeys[from];
        assert.throws(
          () => createPox5LockupDescriptor({ ...vectorParams(scriptForm), stakerKeys: bufferKeys }),
          duplicateError
        );
        const bip32Keys = getBip32Triple();
        bip32Keys[to] = bip32Keys[from];
        assert.throws(() => createPox5LockupDescriptor(params({ scriptForm, stakerKeys: bip32Keys })), duplicateError);
      }
    });
  }

  it('rejects duplicate staker keys when parsing the multi form', function () {
    const descriptor = Descriptor.fromString(multiString.replace(backup, user), 'definite');
    assert.throws(() => parsePox5LockupDescriptor(descriptor), duplicateError);
  });

  it('rejects duplicate staker keys when parsing the pkhThresh form', function () {
    const descriptor = Descriptor.fromString(pkhThreshString.replace(backup, user), 'definite');
    assert.throws(() => parsePox5LockupDescriptor(descriptor), duplicateError);
  });
});
