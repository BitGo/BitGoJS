import { BIP32 } from '@bitgo/wasm-utxo';

const EXTENDED_KEY = /^([1-9A-HJ-NP-Za-km-z]+)\/(\*|\d+)$/;

/** Ignore BIP32 serialization metadata that does not affect derivation. */
function keyIdentity(key: string): string {
  const match = key.match(EXTENDED_KEY);
  if (!match) {
    return key.toLowerCase();
  }
  const node = BIP32.fromBase58(match[1]);
  return [node.publicKey, node.chainCode].map((v) => Buffer.from(v).toString('hex')).join(':') + '/' + match[2];
}

/** A repeated key would let fewer than two stakers satisfy the 2-of-3 threshold. */
export function assertDistinctStakerKeys(keys: string[]): void {
  if (new Set(keys.map(keyIdentity)).size !== keys.length) {
    throw new Error('PoX-5 staker keys must be distinct (duplicate key found)');
  }
}
