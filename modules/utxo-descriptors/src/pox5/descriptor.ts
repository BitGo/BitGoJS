import { ast, bip32, Descriptor } from '@bitgo/wasm-utxo';

import { assertDistinctStakerKeys } from './stakerKeys';

type BIP32Interface = bip32.BIP32Interface;

export type Pox5StakerKey = BIP32Interface | Buffer;

/** Staker subscript encoding: `multi(2,...)` or `thresh(2,pkh,a:pkh,a:pkh)`, which hides the staker keys. */
export type Pox5ScriptForm = 'multi' | 'pkhThresh';

export type Pox5LockupDescriptorParams = {
  unlockHeight: number;
  /** sha256(sha256(Clarity consensus principal bytes)). */
  stakerCommitment: Buffer;
  earlyExitKey: Buffer;
  /** User, backup, and BitGo keys, all BIP32 or all concrete compressed keys. */
  stakerKeys: [Pox5StakerKey, Pox5StakerKey, Pox5StakerKey];
  /** Defaults to `multi`. */
  scriptForm?: Pox5ScriptForm;
};

function validateCompressedKey(key: Buffer, field: string): void {
  if (key.length !== 33 || (key[0] !== 0x02 && key[0] !== 0x03)) {
    throw new Error(`${field} must be a 33-byte compressed public key`);
  }
}

function isBip32Triple(
  keys: Pox5LockupDescriptorParams['stakerKeys']
): keys is [BIP32Interface, BIP32Interface, BIP32Interface] {
  return keys.every((key) => !Buffer.isBuffer(key));
}

function asDescriptorKey(key: Pox5StakerKey, field: string): string {
  if (Buffer.isBuffer(key)) {
    validateCompressedKey(key, field);
    return key.toString('hex');
  }
  return key.neutered().toBase58() + '/*';
}

function validateParams(params: Pox5LockupDescriptorParams): void {
  if (!Number.isSafeInteger(params.unlockHeight) || params.unlockHeight <= 0 || params.unlockHeight >= 500_000_000) {
    throw new Error(`unlockHeight (${params.unlockHeight}) must be a positive block height below 500000000`);
  }
  if (params.stakerCommitment.length !== 32) {
    throw new Error(`stakerCommitment must be 32 bytes (got ${params.stakerCommitment.length})`);
  }
  validateCompressedKey(params.earlyExitKey, 'earlyExitKey');

  const bufferCount = params.stakerKeys.filter(Buffer.isBuffer).length;
  if (bufferCount !== 0 && bufferCount !== params.stakerKeys.length) {
    throw new Error('stakerKeys must contain either three BIP32 keys or three compressed public keys');
  }
  params.stakerKeys.forEach((key, index) => {
    if (Buffer.isBuffer(key)) {
      validateCompressedKey(key, `stakerKeys[${index}]`);
    }
  });
}

/**
 * Build the canonical PoX-5 P2WSH descriptor. The post-CLTV and early-exit
 * paths share a 2-of-3 compressed-key tail, encoded according to `scriptForm`.
 */
export function createPox5LockupDescriptor(params: Pox5LockupDescriptorParams): Descriptor {
  validateParams(params);
  const stakerKeys = params.stakerKeys.map((key, index) => asDescriptorKey(key, `stakerKeys[${index}]`));
  assertDistinctStakerKeys(stakerKeys);
  const [user, backup, bitgo] = stakerKeys;
  const stakerNode: ast.MiniscriptNode =
    params.scriptForm === 'pkhThresh'
      ? { thresh: [2, { pkh: user }, { 'a:pkh': backup }, { 'a:pkh': bitgo }] }
      : { multi: [2, ...stakerKeys] };
  const miniscript: ast.MiniscriptNode = {
    and_v: [
      {
        'v:or_i': [
          { after: params.unlockHeight },
          {
            and_v: [
              { 'v:sha256': params.stakerCommitment.toString('hex') },
              { pk: params.earlyExitKey.toString('hex') },
            ],
          },
        ],
      },
      stakerNode,
    ],
  };
  const descriptorString = ast.formatNode({ wsh: miniscript });
  return Descriptor.fromString(descriptorString, isBip32Triple(params.stakerKeys) ? 'derivable' : 'definite');
}

/** Compile the PoX-5 P2WSH scriptPubKey at a BIP32 derivation index. */
export function createPox5LockupScriptPubKey(params: Pox5LockupDescriptorParams, derivationIndex = 0): Buffer {
  const descriptor = createPox5LockupDescriptor(params);
  if (isBip32Triple(params.stakerKeys)) {
    return Buffer.from(descriptor.atDerivationIndex(derivationIndex).scriptPubkey());
  }
  return Buffer.from(descriptor.scriptPubkey());
}

/** Derive the compressed staker keys needed to prepare a witness at an index. */
export function derivePox5StakerKeys(
  stakerKeys: [BIP32Interface, BIP32Interface, BIP32Interface],
  index: number
): [Buffer, Buffer, Buffer] {
  const keys = stakerKeys.map((key) => Buffer.from(key.derive(index).publicKey));
  return [keys[0], keys[1], keys[2]];
}
