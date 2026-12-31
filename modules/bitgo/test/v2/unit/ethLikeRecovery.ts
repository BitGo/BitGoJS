import * as assert from 'assert';
import { AbstractEthLikeNewCoins, KeyPair, optionalDeps } from '@bitgo/sdk-coin-eth';
import { Util } from '@bitgo/sdk-core';
import { TestBitGo, TestBitGoAPI } from '@bitgo/sdk-test';

import { BitGo } from '../../../src';

// Prefixes and encodings are those of the wallet contracts. They are written out here, rather than read from
// the SDK, so that a wrong SDK value fails the test.
const chains = [
  { coin: 'eth', chainId: 1, prefix: 'ETHER', tokenPrefix: 'ERC20', isPacked: true, token: 'eth:iq' },
  { coin: 'hteth', chainId: 560048, prefix: 'ETHER', tokenPrefix: 'ERC20', isPacked: true, token: 'hteth:bgerchv2' },
  { coin: 'polygon', chainId: 137, prefix: 'POLYGON', isPacked: true, token: 'polygon:usdc' },
  { coin: 'tpolygon', chainId: 80002, prefix: 'POLYGON', isPacked: false, token: 'tpolygon:derc20' },
  { coin: 'avaxc', chainId: 43114, prefix: 'AVAX', isPacked: true, token: 'avaxc:qi' },
  { coin: 'tavaxc', chainId: 43113, prefix: 'AVAX', isPacked: true, token: 'tavaxc:link' },
  { coin: 'arbeth', chainId: 42161, prefix: '42161', isPacked: false, token: 'arbeth:usdplus' },
  { coin: 'tarbeth', chainId: 421614, prefix: '421614', isPacked: false, token: 'tarbeth:link' },
  { coin: 'opeth', chainId: 10, prefix: '10', isPacked: false, token: 'opeth:usdc' },
  { coin: 'topeth', chainId: 11155420, prefix: '11155420', isPacked: false, token: 'topeth:wct' },
  { coin: 'soneium', chainId: 1868, prefix: '1868', isPacked: false },
  { coin: 'tsoneium', chainId: 1946, prefix: '1946', isPacked: false },
  { coin: 'flr', chainId: 14, prefix: '14', isPacked: false, token: 'flr:wflr' },
  { coin: 'tflr', chainId: 114, prefix: '114', isPacked: false, token: 'tflr:wflr' },
  { coin: 'zketh', chainId: 324, prefix: '324', isPacked: false, token: 'zketh:link' },
];

describe('ETH-like recovery with externally held keys', function () {
  const { ethAbi, ethUtil, EthTx } = optionalDeps;
  const userKey = new KeyPair({ seed: Buffer.alloc(32, 1) });
  const backupKey = new KeyPair({ seed: Buffer.alloc(32, 2) });
  const address = '0x19645032c7f1533395d44a629462e751084d3e4c';
  const amount = '1000000000000000000';
  const expireTime = 1744049633;
  const sequenceId = 7;
  const sweep = {
    userKey: userKey.getExtendedKeys().xpub,
    recipients: [{ address, amount }],
    expireTime,
    contractSequenceId: sequenceId.toString(),
    walletContractAddress: '0x8f977e912ef500548a0c3be6ddde9899f1199b81',
    backupKeyNonce: 3,
    gasPrice: 20000000000,
    gasLimit: 500000,
    eip1559: { maxFeePerGas: 20000000000, maxPriorityFeePerGas: 10000000000 },
  };

  let bitgo: TestBitGoAPI;

  function getCoin(name: string): AbstractEthLikeNewCoins {
    const coin = bitgo.coin(name);
    assert.ok(coin instanceof AbstractEthLikeNewCoins);
    return coin;
  }

  function sign(key: KeyPair, hash: string): string {
    const { prv } = key.getKeys();
    assert.ok(prv);
    return Util.ethSignMsgHash(hash, prv);
  }

  async function assertRecovery(
    coin: AbstractEthLikeNewCoins,
    unsignedSweep: Parameters<AbstractEthLikeNewCoins['getRecoveryOperationHash']>[0],
    expected: { chainId: number; operationHash: Buffer; method: string; types: string[]; values: unknown[] }
  ): Promise<void> {
    const operationHash = coin.getRecoveryOperationHash(unsignedSweep);
    assert.strictEqual(operationHash, ethUtil.bufferToHex(expected.operationHash));

    const userSignature = sign(userKey, operationHash);
    const { txHash, txHex } = await coin.buildRecoveryTxForBackupSigning(unsignedSweep, userSignature);
    const signedTx = await coin.finalizeRecoveryTx(txHex, sign(backupKey, txHash));

    const common = AbstractEthLikeNewCoins.getCustomChainCommon(expected.chainId);
    common.setHardfork('london');
    const tx = EthTx.TransactionFactory.fromSerializedData(ethUtil.toBuffer(signedTx), { common });
    assert.strictEqual(tx.getSenderAddress().toString(), backupKey.getAddress());
    assert.strictEqual(tx.to?.toString(), sweep.walletContractAddress);
    assert.strictEqual(
      tx.data.toString('hex'),
      Buffer.concat([
        ethAbi.methodID(expected.method, expected.types),
        ethAbi.rawEncode(expected.types, [...expected.values, ethUtil.toBuffer(userSignature)]),
      ]).toString('hex')
    );
  }

  before(function () {
    bitgo = TestBitGo.decorate(BitGo, { env: 'test' });
    bitgo.initializeTestVars();
  });

  for (const { coin, chainId, prefix, tokenPrefix = `${prefix}-ERC20`, isPacked, token } of chains) {
    for (const data of [undefined, '0x1234']) {
      it(`should recover ${coin}${data ? ' with call data' : ''}`, async function () {
        const values = [address, amount, ethUtil.toBuffer(data ?? '0x'), expireTime, sequenceId];
        const hashTypes = ['string', 'address', 'uint256', 'bytes', 'uint256', 'uint256'];
        await assertRecovery(
          getCoin(coin),
          { ...sweep, recipients: [{ address, amount, data }] },
          {
            chainId,
            operationHash: isPacked
              ? ethAbi.soliditySHA3(hashTypes, [prefix, ...values])
              : ethUtil.keccak256(ethAbi.rawEncode(hashTypes, [prefix, ...values])),
            method: 'sendMultiSig',
            types: ['address', 'uint256', 'bytes', 'uint256', 'uint256', 'bytes'],
            values,
          }
        );
      });
    }

    if (token) {
      it(`should recover ${token}`, async function () {
        const tokenCoin = getCoin(token);
        assert.ok('tokenContractAddress' in tokenCoin && typeof tokenCoin.tokenContractAddress === 'string');
        const { tokenContractAddress } = tokenCoin;
        const values = [address, amount, tokenContractAddress, expireTime, sequenceId];
        const expected = {
          chainId,
          // token transfers use packed encoding on every chain
          operationHash: ethAbi.soliditySHA3(
            ['string', 'address', 'uint256', 'address', 'uint256', 'uint256'],
            [tokenPrefix, ...values]
          ),
          method: 'sendMultiSigToken',
          types: ['address', 'uint256', 'address', 'uint256', 'uint256', 'bytes'],
          values,
        };
        await assertRecovery(tokenCoin, sweep, expected);
        await assertRecovery(getCoin(coin), { ...sweep, tokenContractAddress }, expected);
      });
    }
  }
});
