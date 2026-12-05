import { HashiObjectFields } from '../../src/lib/hashi/bitcoin';

// Relevant fields of the testnet Hashi object 0x342e9080...d1bb.
export const testnetHashiObjectFields: HashiObjectFields = {
  id: '0x342e908043db6090558ed7766df95bfc3609881b2eac7edb5343dd5bb3ddd1bb',
  versioning: {
    enabled_versions: { contents: ['1'] },
  },
  committee_set: {
    mpc_public_key: 'y3us7xhDFTFEzhP0uDIXFwf7mTSjH48A06Ef5IPX1/gA',
  },
  config: {
    config: {
      contents: [
        { key: 'paused', value: { '@variant': 'Bool', pos0: false } },
        {
          key: 'guardian_btc_public_key',
          value: { '@variant': 'Bytes', pos0: 'enCPR1ViFjlG+qoWJuZciQfuEAehkW50FZQP3DP+fNM=' },
        },
      ],
    },
  },
};

// Relevant fields of the mainnet Hashi object 0x8d110642...0e5d, read on 2026-12-05.
export const mainnetHashiObjectFields: HashiObjectFields = {
  id: '0x8d110642d9b5133bd661cda4873edf135ab6b91ff6918601015880874b950e5d',
  versioning: {
    enabled_versions: { contents: ['1'] },
  },
  committee_set: {
    mpc_public_key: 'gx+3bE7j0AZjRsV74WK7/f9T8m3G5nDaCkvu1H58+JYA',
  },
  config: {
    config: {
      contents: [
        { key: 'paused', value: { '@variant': 'Bool', pos0: false } },
        {
          key: 'guardian_btc_public_key',
          value: { '@variant': 'Bytes', pos0: 'XEeK/KBMCbXHz9Eq/uPKQ9bboNV2dXZ3nO7e9uNNTUo=' },
        },
      ],
    },
  },
};
