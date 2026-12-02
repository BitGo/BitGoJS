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
