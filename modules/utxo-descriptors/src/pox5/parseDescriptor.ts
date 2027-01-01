import { BIP32, Descriptor, ast, descriptorWallet } from '@bitgo/wasm-utxo';

import type { Pox5ScriptForm } from './descriptor';
import { assertDistinctStakerKeys } from './stakerKeys';

type Pattern = descriptorWallet.Pattern;

export type Pox5DescriptorInfo = {
  unlockHeight: number;
  stakerCommitment: Buffer;
  earlyExitKey: Buffer;
  stakerKeyStrings: [string, string, string];
  stakerKeys: [Buffer, Buffer, Buffer] | undefined;
  miniscriptNode: ast.MiniscriptNode;
  scriptForm: Pox5ScriptForm;
};

/** @deprecated Use Pox5DescriptorInfo instead. */
export type ParsedPox5LockupDescriptor = Pox5DescriptorInfo;

const COMPRESSED_KEY = /^(02|03)[0-9a-fA-F]{64}$/;
// OP_DUP..OP_CHECKSIG per key (25 + 28 + 28 bytes), then `2 OP_EQUAL`
const PKH_THRESH_UNLOCK_BYTES_LENGTH = 83;
const XPUB_WITH_INDEX = /^([1-9A-HJ-NP-Za-km-z]+)\/(\d+)$/;

function asNumber(value: unknown, field: string): number {
  if (typeof value !== 'number') {
    throw new Error(`${field} must be a number`);
  }
  return value;
}

function asString(value: unknown, field: string): string {
  if (typeof value !== 'string') {
    throw new Error(`${field} must be a string`);
  }
  return value;
}

function parseCompressedKey(value: string, field: string): Buffer {
  if (!COMPRESSED_KEY.test(value)) {
    throw new Error(`${field} must be a compressed public key`);
  }
  return Buffer.from(value, 'hex');
}

function resolveStakerKey(value: string): Buffer | undefined {
  if (COMPRESSED_KEY.test(value)) {
    return Buffer.from(value, 'hex');
  }
  const match = value.match(XPUB_WITH_INDEX);
  if (!match) {
    return undefined;
  }
  const [, xpub, indexString] = match;
  const index = Number.parseInt(indexString, 10);
  try {
    return Buffer.from(BIP32.fromBase58(xpub).derive(index).publicKey);
  } catch {
    return undefined;
  }
}

function matchStakerKeys(
  matcher: descriptorWallet.PatternMatcher,
  node: ast.MiniscriptNode
): { scriptForm: Pox5ScriptForm; keys: unknown[] } | undefined {
  const multi = matcher.match(node, { multi: { $var: 'stakerMulti' } });
  if (multi) {
    if (!Array.isArray(multi.stakerMulti) || multi.stakerMulti.length !== 4 || multi.stakerMulti[0] !== 2) {
      throw new Error('staker multi must be a 2-of-3 multisig');
    }
    return { scriptForm: 'multi', keys: multi.stakerMulti.slice(1) };
  }
  const thresh = matcher.match(node, {
    thresh: [2, { pkh: { $var: 'user' } }, { 'a:pkh': { $var: 'backup' } }, { 'a:pkh': { $var: 'bitgo' } }],
  });
  return thresh ? { scriptForm: 'pkhThresh', keys: [thresh.user, thresh.backup, thresh.bitgo] } : undefined;
}

/**
 * Parse only the canonical PoX-5 descriptor template. Other descriptors return
 * undefined; malformed fields within the template throw so callers cannot finalize
 * a script under an ambiguous policy.
 */
export function parsePox5LockupDescriptor(descriptor: Descriptor | ast.DescriptorNode): Pox5DescriptorInfo | undefined {
  const matcher = new descriptorWallet.PatternMatcher();
  const descriptorNode = descriptor instanceof Descriptor ? ast.fromDescriptor(descriptor) : descriptor;
  const matched = matcher.match(descriptorNode, { wsh: { $var: 'miniscript' } });
  if (!matched) {
    return undefined;
  }

  const miniscriptNode = matched.miniscript as ast.MiniscriptNode;
  const pattern: Pattern = {
    and_v: [
      {
        'v:or_i': [
          { after: { $var: 'unlockHeight' } },
          { and_v: [{ 'v:sha256': { $var: 'stakerCommitment' } }, { pk: { $var: 'earlyExitKey' } }] },
        ],
      },
      { $var: 'stakers' },
    ],
  };
  const fields = matcher.match(miniscriptNode, pattern);
  if (!fields) {
    return undefined;
  }
  const stakers = matchStakerKeys(matcher, fields.stakers as ast.MiniscriptNode);
  if (!stakers) {
    return undefined;
  }

  const unlockHeight = asNumber(fields.unlockHeight, 'after argument');
  if (!Number.isSafeInteger(unlockHeight) || unlockHeight <= 0 || unlockHeight >= 500_000_000) {
    throw new Error(`unlockHeight (${unlockHeight}) must be a positive block height below 500000000`);
  }
  const commitmentHex = asString(fields.stakerCommitment, 'sha256 commitment');
  if (!/^[0-9a-fA-F]{64}$/.test(commitmentHex)) {
    throw new Error('stakerCommitment must be 32 bytes');
  }
  const earlyExitKey = parseCompressedKey(asString(fields.earlyExitKey, 'early exit key'), 'earlyExitKey');

  const stakerKeyStrings = stakers.keys.map((key, index) => asString(key, `staker key ${index}`));
  assertDistinctStakerKeys(stakerKeyStrings);
  const resolvedKeys = stakerKeyStrings.map(resolveStakerKey);
  const concreteKeys = resolvedKeys.every((key): key is Buffer => key !== undefined)
    ? ([resolvedKeys[0], resolvedKeys[1], resolvedKeys[2]] as [Buffer, Buffer, Buffer])
    : undefined;
  if (concreteKeys) {
    // catches the same key written in different forms, e.g. `xpub/0` and its public key
    assertDistinctStakerKeys(concreteKeys.map((key) => key.toString('hex')));
  }

  return {
    unlockHeight,
    stakerCommitment: Buffer.from(commitmentHex, 'hex'),
    earlyExitKey,
    stakerKeyStrings: [stakerKeyStrings[0], stakerKeyStrings[1], stakerKeyStrings[2]],
    stakerKeys: concreteKeys,
    miniscriptNode,
    scriptForm: stakers.scriptForm,
  };
}

/**
 * The 2-of-3 staker subscript of a concrete PoX-5 descriptor, i.e. the witness script bytes
 * after `OP_ENDIF OP_VERIFY`.
 */
export function getPox5UnlockBytes(descriptor: Descriptor): Buffer {
  const parsed = parsePox5LockupDescriptor(descriptor);
  if (!parsed) {
    throw new Error('Descriptor is not a canonical PoX-5 lockup descriptor');
  }
  if (!parsed.stakerKeys) {
    throw new Error('PoX-5 descriptor keys must be concrete before deriving unlockBytes');
  }

  if (parsed.scriptForm === 'pkhThresh') {
    return Buffer.from(descriptor.encode()).subarray(-PKH_THRESH_UNLOCK_BYTES_LENGTH);
  }

  const keyPushes = parsed.stakerKeys.map((key, index) => {
    if (key.length !== 33 || (key[0] !== 0x02 && key[0] !== 0x03)) {
      throw new Error(`PoX-5 staker key ${index} must be a 33-byte compressed public key`);
    }
    return Buffer.concat([Buffer.of(key.length), key]);
  });

  return Buffer.concat([Buffer.of(0x52), ...keyPushes, Buffer.of(0x53, 0xae)]);
}
