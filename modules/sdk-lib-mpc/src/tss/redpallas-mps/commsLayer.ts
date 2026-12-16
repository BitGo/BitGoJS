import * as pgpComms from '../pgpComms';

export type { VerifyMpsMessageOptions, ExtractKeyOptions } from '../pgpComms';

// Plain assignments, not `export { … } from`: TypeScript compiles a re-export into a getter-only
// property, which sinon cannot stub, and callers' tests stub these through the protocol namespace.
export const detachSignMpsMessage = pgpComms.detachSignMpsMessage;
export const verifyMpsMessage = pgpComms.verifyMpsMessage;
export const extractEd25519PublicKey = pgpComms.extractEd25519PublicKey;
export const extractEd25519KeyPair = pgpComms.extractEd25519KeyPair;
export const SIGNATURE_DATE_TOLERANCE_MS = pgpComms.SIGNATURE_DATE_TOLERANCE_MS;
