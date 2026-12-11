import {
  DefaultKeys,
  isPrivateKey,
  isPublicKey,
  isSeed,
  KeyPairOptions,
  Secp256k1ExtendedKeyPair,
} from '@bitgo/sdk-core';
import { bip32 } from '@bitgo/secp256k1';
import { randomBytes } from 'crypto';
import { getAddressFromPublicKey } from './address';

export class KeyPair extends Secp256k1ExtendedKeyPair {
  constructor(source?: KeyPairOptions) {
    super(source);
    if (!source) {
      this.hdNode = bip32.fromSeed(randomBytes(64));
    } else if (isSeed(source)) {
      this.hdNode = bip32.fromSeed(source.seed);
    } else if (isPrivateKey(source)) {
      super.recordKeysFromPrivateKey(source.prv);
    } else if (isPublicKey(source)) {
      super.recordKeysFromPublicKey(source.pub);
    } else {
      throw new Error('Invalid key pair options');
    }
    if (this.hdNode) {
      this.keyPair = Secp256k1ExtendedKeyPair.toKeyPair(this.hdNode);
    }
  }

  /** @inheritdoc Public key is compressed hex. */
  getKeys(): DefaultKeys {
    return {
      pub: this.getPublicKey({ compressed: true }).toString('hex'),
      prv: this.getPrivateKey()?.toString('hex'),
    };
  }

  /** Mainnet address. Use `getAddressFromPublicKey(pub, 'testnet')` for a testnet address. */
  getAddress(): string {
    return getAddressFromPublicKey(this.getKeys().pub, 'mainnet');
  }
}
