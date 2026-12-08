import should from 'should';
import { coins, NetworkType, SuiCoin } from '@bitgo/statics';
import { Hashi } from '../../src/lib';
import { deriveHbtcDepositAddress, extractHbtcDepositKeys } from '../../src/lib/hashi/bitcoin';
import { hashiDepositAddressVectors as vectors } from '../resources/hashiDepositAddressVectors';
import { mainnetHashiObjectFields, testnetHashiObjectFields } from '../resources/hashiObject';

const {
  getHashiConfig,
  getHashiMainnetConfig,
  getHashiMainnetOriginalPackageId,
  getHashiTestnetOriginalPackageId,
  getHashiTestnetConfig,
  getHbtcDepositAddress,
  hbtcRedeemAddressToWitnessProgram,
  witnessProgramToHbtcRedeemAddress,
} = Hashi;

const toHex = (bytes: Uint8Array): string => Buffer.from(bytes).toString('hex');

const errorCode = (fn: () => unknown): string | undefined => {
  try {
    fn();
  } catch (e) {
    return (e as { code?: string }).code;
  }
  throw new Error('expected function to throw');
};

describe('Hashi config', function () {
  it('should expose the expected testnet constants', function () {
    getHashiTestnetOriginalPackageId().should.equal(
      '0x5e0b99c31f691742acea5de4ca1bf53c398d5639fed6503a51ffe8035dc68485'
    );
    getHashiTestnetConfig().should.deepEqual({
      hashiObject: {
        objectId: '0x342e908043db6090558ed7766df95bfc3609881b2eac7edb5343dd5bb3ddd1bb',
        initialSharedVersion: 1,
        mutable: true,
      },
      originalPackageId: '0x5e0b99c31f691742acea5de4ca1bf53c398d5639fed6503a51ffe8035dc68485',
      hbtcCoinType: '0x5e0b99c31f691742acea5de4ca1bf53c398d5639fed6503a51ffe8035dc68485::btc::BTC',
      hbtcTokenName: 'tsui:hbtc',
      clockObject: {
        objectId: '0x0000000000000000000000000000000000000000000000000000000000000006',
        initialSharedVersion: 1,
        mutable: false,
      },
      bitcoinNetwork: 'signet',
      depositKeys: {
        mpcMasterCompressed: '02f8d7d783e41fa1d3008f1fa33499fb07171732b8f413ce4431154318efac7bcb',
        guardianBtcXOnly: '7a708f475562163946faaa1626e65c8907ee1007a1916e7415940fdc33fe7cd3',
      },
    });
  });

  it('should derive the hBTC identifiers from the statics tsui:hbtc token entry', function () {
    const literalPackageId = '0x5e0b99c31f691742acea5de4ca1bf53c398d5639fed6503a51ffe8035dc68485';
    const hbtc = coins.get('tsui:hbtc') as SuiCoin;
    hbtc.packageId.should.equal(literalPackageId);
    hbtc.contractAddress.should.equal(`${literalPackageId}::btc::BTC`);
    getHashiTestnetOriginalPackageId().should.equal(hbtc.packageId);
    getHashiTestnetConfig().hbtcCoinType.should.equal(hbtc.contractAddress);
    getHashiTestnetConfig().hbtcTokenName.should.equal(hbtc.name);
  });

  it('should expose the expected mainnet constants', function () {
    getHashiMainnetOriginalPackageId().should.equal(
      '0xd30fb3f8914efdbeb7b8e85fae1d65dc584b44a1281f66737b92bb9f03a59d06'
    );
    getHashiMainnetConfig().should.deepEqual({
      hashiObject: {
        objectId: '0x8d110642d9b5133bd661cda4873edf135ab6b91ff6918601015880874b950e5d',
        initialSharedVersion: 920727622,
        mutable: true,
      },
      originalPackageId: '0xd30fb3f8914efdbeb7b8e85fae1d65dc584b44a1281f66737b92bb9f03a59d06',
      hbtcCoinType: '0xd30fb3f8914efdbeb7b8e85fae1d65dc584b44a1281f66737b92bb9f03a59d06::btc::BTC',
      hbtcTokenName: 'sui:hbtc',
      clockObject: {
        objectId: '0x0000000000000000000000000000000000000000000000000000000000000006',
        initialSharedVersion: 1,
        mutable: false,
      },
      bitcoinNetwork: 'mainnet',
      depositKeys: {
        mpcMasterCompressed: '0296f87c7ed4ee4b0ada70e6c66df253fffdbb62e17bc5466306d0e34e6cb71f83',
        guardianBtcXOnly: '5c478afca04c09b5c7cfd12afee3ca43d6dba0d5767576779ceedef6e34d4d4a',
      },
    });
  });

  it('should derive the mainnet hBTC identifiers from the statics sui:hbtc token entry', function () {
    const literalPackageId = '0xd30fb3f8914efdbeb7b8e85fae1d65dc584b44a1281f66737b92bb9f03a59d06';
    const hbtc = coins.get('sui:hbtc') as SuiCoin;
    hbtc.packageId.should.equal(literalPackageId);
    hbtc.contractAddress.should.equal(`${literalPackageId}::btc::BTC`);
    getHashiMainnetOriginalPackageId().should.equal(hbtc.packageId);
    getHashiMainnetConfig().hbtcCoinType.should.equal(hbtc.contractAddress);
    getHashiMainnetConfig().hbtcTokenName.should.equal(hbtc.name);
  });

  it('should return the testnet config for testnet coins', function () {
    getHashiConfig(NetworkType.TESTNET).should.equal(getHashiTestnetConfig());
  });

  it('should return the mainnet config for mainnet coins', function () {
    getHashiConfig(NetworkType.MAINNET).should.equal(getHashiMainnetConfig());
  });

  it('should throw for anything that is not a network type, including a coin config', function () {
    should(() => getHashiConfig(coins.get('sui') as never)).throw(/The SDK does not support Hashi on network type/);
    should(() => getHashiConfig(coins.get('tsui') as never)).throw(/The SDK does not support Hashi on network type/);
    should(() => getHashiConfig('devnet' as never)).throw('The SDK does not support Hashi on network type devnet');
    should(() => getHashiConfig(undefined as never)).throw(/The SDK does not support Hashi on network type/);
  });
});

describe('getHbtcDepositAddress', function () {
  const tsui = coins.get('tsui');
  const sui = coins.get('sui');
  const zeroAddress = '0x' + '00'.repeat(32);
  const otherAddress = '0x' + '01'.repeat(32);
  const fields = testnetHashiObjectFields;
  const toBase64 = (hex: string): string => Buffer.from(hex, 'hex').toString('base64');

  it('should match the Mysten deposit address vectors on mainnet and signet', function () {
    let checked = 0;
    for (const vector of vectors) {
      // mpc_public_key is already in the arkworks encoding the Hashi object stores on-chain
      const keys = extractHbtcDepositKeys({
        committee_set: { mpc_public_key: toBase64(vector.mpc_public_key) },
        config: {
          config: {
            contents: [
              {
                key: 'guardian_btc_public_key',
                value: { '@variant': 'Bytes', pos0: toBase64(vector.guardian_btc_public_key) },
              },
            ],
          },
        },
      });
      for (const network of ['mainnet', 'signet'] as const) {
        deriveHbtcDepositAddress(vector.derivation_path, keys, network).should.equal(vector.address[network]);
        checked++;
      }
    }
    checked.should.equal(vectors.length * 2);
  });

  it('should read SEC1 and x-only keys from the on-chain Hashi object fields', function () {
    const keys = extractHbtcDepositKeys(fields);
    toHex(keys.mpcMasterCompressed).should.equal('02f8d7d783e41fa1d3008f1fa33499fb07171732b8f413ce4431154318efac7bcb');
    toHex(keys.guardianBtcXOnly).should.equal('7a708f475562163946faaa1626e65c8907ee1007a1916e7415940fdc33fe7cd3');
  });

  it('should return a signet Taproot address from the Hashi object keys', function () {
    const address = getHbtcDepositAddress(zeroAddress, fields, tsui);
    address.should.startWith('tb1p');
    address.should.equal('tb1p3657tkq550jsxxs853s90cjrtdrkwp5xk8q0qt3ns8efmp4w3alsfewzqm');
  });

  it('should derive a different address when the deposit keys change', function () {
    const rotated = { ...fields, committee_set: { mpc_public_key: toBase64(vectors[0].mpc_public_key) } };
    deriveHbtcDepositAddress(zeroAddress, extractHbtcDepositKeys(rotated), 'signet').should.not.equal(
      deriveHbtcDepositAddress(zeroAddress, extractHbtcDepositKeys(fields), 'signet')
    );
  });

  it('should reject a committee key that does not match the pinned value on testnet and mainnet', function () {
    const withOtherCommittee = (f: typeof fields): typeof fields => ({
      ...f,
      committee_set: { mpc_public_key: toBase64(vectors[0].mpc_public_key) },
    });
    should(() => getHbtcDepositAddress(zeroAddress, withOtherCommittee(fields), tsui)).throw(
      /committee key does not match the pinned value/
    );
    should(() => getHbtcDepositAddress(zeroAddress, withOtherCommittee(mainnetHashiObjectFields), sui)).throw(
      /committee key does not match the pinned value/
    );
  });

  it('should reject a guardian key that does not match the pinned value on testnet and mainnet', function () {
    const withOtherGuardian = (f: typeof fields): typeof fields => ({
      ...f,
      config: {
        config: {
          contents: f.config.config.contents.map((entry) =>
            entry.key === 'guardian_btc_public_key'
              ? { ...entry, value: { '@variant': 'Bytes', pos0: toBase64(vectors[0].guardian_btc_public_key) } }
              : entry
          ),
        },
      },
    });
    should(() => getHbtcDepositAddress(zeroAddress, withOtherGuardian(fields), tsui)).throw(
      /guardian key does not match the pinned value/
    );
    should(() => getHbtcDepositAddress(zeroAddress, withOtherGuardian(mainnetHashiObjectFields), sui)).throw(
      /guardian key does not match the pinned value/
    );
  });

  it('should be deterministic and differ per Sui address', function () {
    getHbtcDepositAddress(otherAddress, fields, tsui).should.equal(getHbtcDepositAddress(otherAddress, fields, tsui));
    getHbtcDepositAddress(otherAddress, fields, tsui).should.not.equal(
      getHbtcDepositAddress(zeroAddress, fields, tsui)
    );
  });

  it('should reject anything but a full-length 0x-prefixed Sui address', function () {
    const invalidAddresses = [
      '',
      '0x2',
      '00'.repeat(32),
      '0x' + '00'.repeat(31),
      '0x' + '00'.repeat(33),
      '0x' + 'zz'.repeat(32),
    ];
    for (const invalid of invalidAddresses) {
      should(() => getHbtcDepositAddress(invalid, fields, tsui)).throw(/Invalid Sui address/);
    }
  });

  it('should reject a Hashi object without usable keys', function () {
    const guardianEntry = fields.config.config.contents[1];
    const withConfig = (contents: typeof fields.config.config.contents) => ({
      ...fields,
      config: { config: { contents } },
    });

    should(() => getHbtcDepositAddress(zeroAddress, { ...fields, committee_set: {} as never }, tsui)).throw(
      /committee_set.mpc_public_key/
    );
    should(() =>
      getHbtcDepositAddress(
        zeroAddress,
        { ...fields, committee_set: { mpc_public_key: toBase64('02' + '00'.repeat(5)) } },
        tsui
      )
    ).throw(/must be 33 bytes/);
    should(() => getHbtcDepositAddress(zeroAddress, withConfig([]), tsui)).throw(/guardian_btc_public_key is missing/);
    should(() =>
      getHbtcDepositAddress(
        zeroAddress,
        withConfig([{ ...guardianEntry, value: { '@variant': 'String', pos0: 'x' } }]),
        tsui
      )
    ).throw(/missing or not a Bytes value/);
    should(() =>
      getHbtcDepositAddress(
        zeroAddress,
        withConfig([{ ...guardianEntry, value: { '@variant': 'Bytes', pos0: toBase64('7a70') } }]),
        tsui
      )
    ).throw(/must be 32 bytes/);
  });

  it('should accept the pinned object id in a different case', function () {
    const upperCased = { ...fields, id: '0x' + fields.id.slice(2).toUpperCase() };
    getHbtcDepositAddress(zeroAddress, upperCased, tsui).should.equal(getHbtcDepositAddress(zeroAddress, fields, tsui));
  });

  it('should reject a well-formed Hashi object from a different deployment', function () {
    const otherId = '0x' + '11'.repeat(32);
    should(() => getHbtcDepositAddress(zeroAddress, { ...fields, id: otherId }, tsui)).throw(
      `Invalid Hashi object: id is ${otherId}, expected ${getHashiTestnetConfig().hashiObject.objectId}`
    );
  });

  it('should accept an object that still has package version 1 enabled', function () {
    const withVersions = (contents: string[]) => ({ ...fields, versioning: { enabled_versions: { contents } } });
    getHbtcDepositAddress(zeroAddress, withVersions(['1']), tsui).should.equal(
      getHbtcDepositAddress(zeroAddress, fields, tsui)
    );
    getHbtcDepositAddress(zeroAddress, withVersions(['1', '2']), tsui).should.equal(
      getHbtcDepositAddress(zeroAddress, fields, tsui)
    );
  });

  it('should reject an object that has package version 1 disabled', function () {
    const withVersions = (contents: string[]) => ({ ...fields, versioning: { enabled_versions: { contents } } });
    should(() => getHbtcDepositAddress(zeroAddress, withVersions(['2']), tsui)).throw(
      /versioning.enabled_versions is \["2"\], expected it to include package version 1/
    );
    should(() => getHbtcDepositAddress(zeroAddress, withVersions([]), tsui)).throw(
      /versioning.enabled_versions is \[\], expected it to include package version 1/
    );
  });

  it('should reject a Hashi object without identity fields', function () {
    should(() => getHbtcDepositAddress(zeroAddress, { ...fields, id: undefined } as never, tsui)).throw(
      /Invalid Hashi object: id is undefined/
    );
    should(() => getHbtcDepositAddress(zeroAddress, { ...fields, versioning: undefined } as never, tsui)).throw(
      /versioning.enabled_versions.contents is missing or not an array/
    );
    should(() =>
      getHbtcDepositAddress(
        zeroAddress,
        { ...fields, versioning: { enabled_versions: { contents: '1' } } } as never,
        tsui
      )
    ).throw(/versioning.enabled_versions.contents is missing or not an array/);
    should(() => getHbtcDepositAddress(zeroAddress, {} as never, tsui)).throw(/Invalid Hashi object: id is undefined/);
  });

  it('should return a mainnet Taproot address from the mainnet Hashi object keys', function () {
    const address = getHbtcDepositAddress(zeroAddress, mainnetHashiObjectFields, sui);
    address.should.equal('bc1ppjgtr9vnszzl9qcusukye4lehqu32vg7rxulccxgwrzjvlllzyws7wgs97');
    address.should.equal(
      deriveHbtcDepositAddress(zeroAddress, extractHbtcDepositKeys(mainnetHashiObjectFields), 'mainnet')
    );
  });

  it('should reject the testnet Hashi object on mainnet and the mainnet object on testnet', function () {
    should(() => getHbtcDepositAddress(zeroAddress, fields, sui)).throw(
      `Invalid Hashi object: id is ${fields.id}, expected ${getHashiMainnetConfig().hashiObject.objectId}`
    );
    should(() => getHbtcDepositAddress(zeroAddress, mainnetHashiObjectFields, tsui)).throw(
      `Invalid Hashi object: id is ${mainnetHashiObjectFields.id}, expected ${
        getHashiTestnetConfig().hashiObject.objectId
      }`
    );
  });
});

describe('hbtcRedeemAddressToWitnessProgram', function () {
  const tsui = coins.get('tsui');
  const sui = coins.get('sui');
  const signetTaproot = vectors[0].address.signet;
  const p2wpkh = 'tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx';
  const mainnetP2wpkh = 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4';

  it('should accept a P2WPKH address', function () {
    const { version, program } = hbtcRedeemAddressToWitnessProgram(p2wpkh, tsui);
    version.should.equal(0);
    toHex(program).should.equal('751e76e8199196d454941c45d1b3a323f1433bd6');
  });

  it('should accept a P2TR address', function () {
    const { version, program } = hbtcRedeemAddressToWitnessProgram(signetTaproot, tsui);
    version.should.equal(1);
    program.length.should.equal(32);
  });

  it('should reject P2WSH (v0 with a 32-byte program)', function () {
    const p2wsh = 'tb1qrp33g0q5c5txsp9arysrx4k6zdkfs4nce4xj0gdcccefvpysxf3q0sl5k7';
    should(errorCode(() => hbtcRedeemAddressToWitnessProgram(p2wsh, tsui))).equal('bad-program-length');
  });

  it('should reject legacy base58 addresses', function () {
    should(errorCode(() => hbtcRedeemAddressToWitnessProgram('mipcBbFg9gMiCh81Kj8tqqdgoZub1ZJRfn', tsui))).equal(
      'malformed'
    );
    should(errorCode(() => hbtcRedeemAddressToWitnessProgram('1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2', tsui))).equal(
      'malformed'
    );
  });

  it('should reject addresses for another network', function () {
    should(
      errorCode(() => hbtcRedeemAddressToWitnessProgram('bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4', tsui))
    ).equal('wrong-network');
    should(errorCode(() => hbtcRedeemAddressToWitnessProgram(vectors[0].address.mainnet, tsui))).equal('wrong-network');
    should(errorCode(() => hbtcRedeemAddressToWitnessProgram(vectors[0].address.regtest, tsui))).equal('wrong-network');
  });

  it('should reject a witness v0 address encoded with a bech32m checksum', function () {
    const bech32mV0 = 'tb1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqrzs3me';
    should(() => hbtcRedeemAddressToWitnessProgram(bech32mV0, tsui)).throw();
  });

  it('should accept mainnet P2WPKH and P2TR addresses on mainnet', function () {
    const { version, program } = hbtcRedeemAddressToWitnessProgram(mainnetP2wpkh, sui);
    version.should.equal(0);
    toHex(program).should.equal('751e76e8199196d454941c45d1b3a323f1433bd6');
    hbtcRedeemAddressToWitnessProgram(vectors[0].address.mainnet, sui).version.should.equal(1);
  });

  it('should reject testnet and regtest addresses on mainnet', function () {
    should(errorCode(() => hbtcRedeemAddressToWitnessProgram(p2wpkh, sui))).equal('wrong-network');
    should(errorCode(() => hbtcRedeemAddressToWitnessProgram(signetTaproot, sui))).equal('wrong-network');
    should(errorCode(() => hbtcRedeemAddressToWitnessProgram(vectors[0].address.regtest, sui))).equal('wrong-network');
  });
});

describe('witnessProgramToHbtcRedeemAddress', function () {
  const tsui = coins.get('tsui');
  const sui = coins.get('sui');
  const p2wpkh = 'tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx';
  const p2tr = vectors[0].address.signet;

  it('should round trip a P2WPKH address', function () {
    witnessProgramToHbtcRedeemAddress(hbtcRedeemAddressToWitnessProgram(p2wpkh, tsui).program, tsui).should.equal(
      p2wpkh
    );
  });

  it('should round trip a P2TR address', function () {
    witnessProgramToHbtcRedeemAddress(hbtcRedeemAddressToWitnessProgram(p2tr, tsui).program, tsui).should.equal(p2tr);
  });

  it('should reject a witness program that is not 20 or 32 bytes', function () {
    should(() => witnessProgramToHbtcRedeemAddress(new Uint8Array(21), tsui)).throw(
      /Unsupported witness program length 21/
    );
  });

  it('should round trip mainnet P2WPKH and P2TR addresses on mainnet', function () {
    const mainnetP2wpkh = 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4';
    const mainnetP2tr = vectors[0].address.mainnet;
    witnessProgramToHbtcRedeemAddress(hbtcRedeemAddressToWitnessProgram(mainnetP2wpkh, sui).program, sui).should.equal(
      mainnetP2wpkh
    );
    witnessProgramToHbtcRedeemAddress(hbtcRedeemAddressToWitnessProgram(mainnetP2tr, sui).program, sui).should.equal(
      mainnetP2tr
    );
  });
});
