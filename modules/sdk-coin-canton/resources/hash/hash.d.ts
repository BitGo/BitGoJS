import type { IPreparedTransaction } from '../../src/lib/iface';

declare module '../../resources/hash/hash.js' {
  export function computePreparedTransaction(
    preparedTransaction: IPreparedTransaction,
    hashingSchemeVersion?: string
  ): Promise<Uint8Array>;
}
