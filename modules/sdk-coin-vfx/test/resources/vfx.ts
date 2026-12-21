/**
 * Mined VerifiedX testnet transfers, read from https://data-testnet.verifiedx.io/api/transaction/<hash>/.
 * Each `fields` object is the internal signing format; the hash is the on-chain id, the fee the on-chain
 * fee and the signature the on-chain `Signature` field. Timestamp and nonce were recovered by matching
 * the on-chain hash; `f28bfa37…` was signed by the HSM sandbox (hsm-firmware#2473) from an MPC key.
 */
export const mined = {
  hsmSigned: {
    fields: {
      Timestamp: 1795277993,
      FromAddress: 'xKdSoeFquXyYfx5uoaQDesRVfTGBziWwTH',
      ToAddress: 'xBmJMd2ph2fzxdT5HX4YwXNaTt2Ln8u59w',
      Amount: '0.01',
      Fee: '0.00000602',
      Nonce: 0,
      TransactionType: 'TX' as const,
      Data: null,
    },
    hash: 'f28bfa372d0cc6a81f097d86cc4674516cdd06cd70311e617a57c02b751a01ed',
    feeSize: 308,
    signature:
      'MEUCIQCXPunvw1T2gcy6i27F1QjPNL86FgqOXKH9Zqts9Dsp0gIgBRbkOEWTDk2Ck5jodrIcA07Lo4zrsZBuf6pgxNO4FUY=.2v5LiGtkzie5oX86ydr9KVQUd7S1rNrnqjDrNpoQC587qtFYRurheK3qijneVuvC62kfUr3tdSjiBXaT7FCa48s9',
  },
  funding: {
    fields: {
      Timestamp: 1795277820,
      FromAddress: 'xNA1HVZrSVfT6KURmzoK8e4eejCNyQDSKZ',
      ToAddress: 'xKdSoeFquXyYfx5uoaQDesRVfTGBziWwTH',
      Amount: '0.1',
      Fee: '0.00000602',
      Nonce: 13,
      TransactionType: 'TX' as const,
      Data: null,
    },
    hash: 'c92330b63e16c91884aea903bfb740b9230307193ba7566b59c7180ffbd341aa',
    feeSize: 308,
    signature:
      'MEQCIBW4TnZpE/JRiUizmqhmomfuFTkfnqaPmypuk6oTjPXYAiB0lbTEfSSMX9av5SoM/huhdoVN99hNGRYQf0e5LJYfjg==.3QeWpEzutkXTSCnLfnaqDue8Wd3QT2vDzsHaUW45nhsR9qqxRnNx9wq1Mrm97GbRec2NYc8drF2PQD7NEkfC54Xq',
  },
};

/**
 * A testnet transfer that was hashed by the node but never mined: the HSM sandbox end-to-end test
 * (hsm-firmware#2473, `vfx-e2e-signed.json`) got this hash from the node's raw/hash route and signed it,
 * but the data API has no record of it. The hash is the node's own computation, so it still pins the
 * preimage, and its 307-character size is the only vector whose fee rounds to exactly 0.000006.
 */
export const nodeHashed = {
  fields: {
    Timestamp: 1795270339,
    FromAddress: 'xXRTJGroKQnd3Bn1iia1DQq595Tnt8qhLd',
    ToAddress: 'xBmJMd2ph2fzxdT5HX4YwXNaTt2Ln8u59w',
    Amount: '0.5',
    Fee: '0.000006',
    Nonce: 0,
    TransactionType: 'TX' as const,
    Data: null,
  },
  hash: '67cade44ca5c8be4833c5edef2dd4d92fde1367b53dd3ad1f1b554b7205a97e8',
  feeSize: 307,
};

/** VerifiedX docs, Address Creation: a worked mainnet example. */
export const docsAddress = {
  publicKey:
    '0450863ad64a87ae8a2fe83c1af1a8403cb53f53e486d8511dad8a04887e5b23522cd470243453a299fa9e77237716103abc11a1df38855ed6f2ee187e9c582ba6',
  address: 'R9Ng1rDS2YgB7R2bJMU3RKzVXSriXLRsBR',
};

/**
 * Canonical spellings, from VerifiedX-Core `CanonicalAmountFeeTests.cs` (branch feat/canonical-amount-fee).
 */
export const canonical = {
  accepted: ['1.0', '1.5', '0.00002', '0.000006', '0.0', '10.0', '123.456'],
  refused: ['1', '1.00', '0', '0.00', '10', '1.50', '0.00000600', '6e-6', '1E0', '.5', '01.0', '+1.0'],
};
