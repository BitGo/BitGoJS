import assert from 'assert';
import { AbstractEthLikeNewCoins, OfflineVaultTxInfo, optionalDeps } from '@bitgo/abstract-eth';
import { BitGoAPI } from '@bitgo/sdk-api';
import { Util } from '@bitgo/sdk-core';
import { TestBitGo, TestBitGoAPI } from '@bitgo/sdk-test';
import { bip32 } from '@bitgo/secp256k1';
import sinon from 'sinon';

import { Erc20Token, Hteth } from '../../src';

describe('Recovery with externally held keys', function () {
  const userKey = bip32.fromSeed(Buffer.alloc(32, 1));
  const backupKey = bip32.fromSeed(Buffer.alloc(32, 2));
  const userXpub = userKey.neutered().toBase58();
  const backupXpub = backupKey.neutered().toBase58();
  const walletContractAddress = '0x8f977e912ef500548a0c3be6ddde9899f1199b81';
  const recoveryDestination = '0x19645032c7f1533395d44a629462e751084d3e4c';
  const eip1559 = { maxFeePerGas: 20000000000, maxPriorityFeePerGas: 10000000000 };
  const chainId = 560048;
  const sequenceId = 7;
  const amounts = { native: '1000000000000000000', token: '2500000' };

  let bitgo: TestBitGoAPI;
  let hteth: AbstractEthLikeNewCoins;
  let token: AbstractEthLikeNewCoins;

  function sign(key: typeof userKey, hash: string): string {
    return Util.ethSignMsgHash(hash, Util.xprvToEthPrivateKey(key.toBase58()));
  }

  function parseTx(txHex: string) {
    const common = AbstractEthLikeNewCoins.getCustomChainCommon(chainId);
    common.setHardfork('london');
    return optionalDeps.EthTx.TransactionFactory.fromSerializedData(optionalDeps.ethUtil.toBuffer(txHex), { common });
  }

  function toHighS(signature: string): string {
    const order = BigInt('0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141');
    const s = order - BigInt(`0x${signature.slice(66, 130)}`);
    return signature.slice(0, 66) + s.toString(16).padStart(64, '0') + (signature.endsWith('1b') ? '1c' : '1b');
  }

  async function getUnsignedSweep(coin: AbstractEthLikeNewCoins, isEip1559 = true): Promise<OfflineVaultTxInfo> {
    const sweep = await coin.recover({
      userKey: userXpub,
      backupKey: backupXpub,
      walletContractAddress,
      recoveryDestination,
      gasLimit: 500000,
      gasPrice: 20000000000,
      ...(isEip1559 && { eip1559 }),
    });
    assert('recipients' in sweep);
    return sweep;
  }

  before(function () {
    bitgo = TestBitGo.decorate(BitGoAPI, { env: 'test' });
    bitgo.safeRegister('hteth', Hteth.createInstance);
    bitgo.initializeTestVars();
    const coin = bitgo.coin('hteth');
    assert(coin instanceof Hteth);
    hteth = coin;
    const tokenConstructor = Erc20Token.createTokenConstructors().find(({ name }) => name === 'hteth:bgerchv2');
    assert(tokenConstructor);
    const tokenCoin = tokenConstructor.coinConstructor(bitgo);
    assert(tokenCoin instanceof Erc20Token);
    token = tokenCoin;
  });

  beforeEach(function () {
    const word = (value: number) => '0x' + value.toString(16).padStart(64, '0');
    for (const coin of [hteth, token]) {
      sinon.stub(coin, 'recoveryBlockchainExplorerQuery').callsFake(async function ({ action, data }) {
        switch (action) {
          case 'txlist':
            return { result: [] };
          case 'balance':
            return { result: amounts.native };
          case 'tokenbalance':
            return { result: amounts.token };
          case 'eth_call':
            return { result: data.startsWith('a0b7967b') ? word(sequenceId) : word(1) };
          default:
            throw new Error(`Unexpected explorer query: ${action}`);
        }
      });
    }
  });

  afterEach(function () {
    sinon.restore();
  });

  for (const isEip1559 of [true, false]) {
    it(`should build and finalize a native recovery (${isEip1559 ? 'EIP-1559' : 'legacy'})`, async function () {
      const sweep = await getUnsignedSweep(hteth, isEip1559);
      const userSignature = sign(userKey, hteth.getRecoveryOperationHash(sweep));

      const { txHash, txHex } = await hteth.buildRecoveryTxForBackupSigning(sweep, userSignature);
      const unsignedTx = parseTx(txHex);
      assert.strictEqual(unsignedTx.isSigned(), false);

      const signedTx = parseTx(await hteth.finalizeRecoveryTx(txHex, sign(backupKey, txHash)));
      assert.strictEqual(signedTx.getSenderAddress().toString(), Util.xpubToEthAddress(backupXpub));
      assert.strictEqual(signedTx.common.chainIdBN().toNumber(), chainId);
      assert.strictEqual(signedTx.type, isEip1559 ? 2 : 0);
      assert.strictEqual(signedTx.to?.toString(), walletContractAddress);
      assert.strictEqual(signedTx.nonce.toNumber(), sweep.backupKeyNonce);
      assert.strictEqual(signedTx.gasLimit.toNumber(), 500000);
      assert.strictEqual(signedTx.value.toNumber(), 0);

      const types = ['address', 'uint', 'bytes', 'uint', 'uint', 'bytes'];
      assert.deepStrictEqual(signedTx.data.slice(0, 4), optionalDeps.ethAbi.methodID('sendMultiSig', types));
      const [to, amount, data, expireTime, sequence, signature] = optionalDeps.ethAbi.rawDecode(
        types,
        signedTx.data.slice(4)
      );
      assert.strictEqual(`0x${to}`, recoveryDestination);
      assert.strictEqual(amount.toString(), amounts.native);
      assert.strictEqual(data.length, 0);
      assert.strictEqual(expireTime.toNumber(), sweep.expireTime);
      assert.strictEqual(sequence.toNumber(), sequenceId);
      assert.strictEqual(`0x${signature.toString('hex')}`, userSignature);
    });
  }

  it('should build and finalize a token recovery', async function () {
    const sweep = await getUnsignedSweep(token);
    const userSignature = sign(userKey, token.getRecoveryOperationHash(sweep));

    const { txHash, txHex } = await token.buildRecoveryTxForBackupSigning(sweep, userSignature);
    const signedTx = parseTx(await token.finalizeRecoveryTx(txHex, sign(backupKey, txHash)));

    assert.strictEqual(signedTx.getSenderAddress().toString(), Util.xpubToEthAddress(backupXpub));
    const types = ['address', 'uint', 'address', 'uint', 'uint', 'bytes'];
    assert.deepStrictEqual(signedTx.data.slice(0, 4), optionalDeps.ethAbi.methodID('sendMultiSigToken', types));
    const [to, amount, , , , signature] = optionalDeps.ethAbi.rawDecode(types, signedTx.data.slice(4));
    assert.strictEqual(`0x${to}`, recoveryDestination);
    assert.strictEqual(amount.toString(), amounts.token);
    assert.strictEqual(`0x${signature.toString('hex')}`, userSignature);
  });

  it('should accept unprefixed signatures with a 0 or 1 recovery id', async function () {
    const sweep = await getUnsignedSweep(hteth);
    const toRecoveryId = (signature: string) =>
      signature.slice(2, 130) + (parseInt(signature.slice(130), 16) - 27).toString(16).padStart(2, '0');
    const userSignature = sign(userKey, hteth.getRecoveryOperationHash(sweep));

    const expected = await hteth.buildRecoveryTxForBackupSigning(sweep, userSignature);
    const actual = await hteth.buildRecoveryTxForBackupSigning(sweep, toRecoveryId(userSignature));
    assert.deepStrictEqual(actual, expected);

    const backupSignature = sign(backupKey, expected.txHash);
    assert.strictEqual(
      await hteth.finalizeRecoveryTx(expected.txHex, toRecoveryId(backupSignature)),
      await hteth.finalizeRecoveryTx(expected.txHex, backupSignature)
    );
  });

  it('should reject a user signature from another key', async function () {
    const sweep = await getUnsignedSweep(hteth);
    const signature = sign(backupKey, hteth.getRecoveryOperationHash(sweep));
    await assert.rejects(
      hteth.buildRecoveryTxForBackupSigning(sweep, signature),
      /User signature does not match the user key/
    );
  });

  it('should reject a sweep that is missing signing details', async function () {
    const sweep = await getUnsignedSweep(hteth);
    const signature = sign(userKey, hteth.getRecoveryOperationHash(sweep));
    for (const field of ['userKey', 'expireTime', 'contractSequenceId']) {
      await assert.rejects(
        hteth.buildRecoveryTxForBackupSigning({ ...sweep, [field]: undefined }, signature),
        /Unsigned sweep must include/
      );
    }
  });

  it('should reject a sweep with more than one recipient', async function () {
    const sweep = await getUnsignedSweep(hteth);
    assert.throws(
      () => hteth.getRecoveryOperationHash({ ...sweep, recipients: [...sweep.recipients, ...sweep.recipients] }),
      /must include exactly 1 recipient/
    );
  });

  it('should normalize high s signatures', async function () {
    const sweep = await getUnsignedSweep(hteth);
    const userSignature = sign(userKey, hteth.getRecoveryOperationHash(sweep));
    const expected = await hteth.buildRecoveryTxForBackupSigning(sweep, userSignature);
    assert.deepStrictEqual(await hteth.buildRecoveryTxForBackupSigning(sweep, toHighS(userSignature)), expected);

    const backupSignature = sign(backupKey, expected.txHash);
    assert.strictEqual(
      await hteth.finalizeRecoveryTx(expected.txHex, toHighS(backupSignature)),
      await hteth.finalizeRecoveryTx(expected.txHex, backupSignature)
    );
  });

  it('should reject malformed signatures', async function () {
    const sweep = await getUnsignedSweep(hteth);
    const { txHex } = await hteth.buildRecoveryTxForBackupSigning(
      sweep,
      sign(userKey, hteth.getRecoveryOperationHash(sweep))
    );
    for (const signature of ['', '0x1234', `0x${'zz'.repeat(65)}`, `0x${'11'.repeat(66)}`]) {
      await assert.rejects(hteth.buildRecoveryTxForBackupSigning(sweep, signature), /expected 65 bytes of hex/);
      await assert.rejects(hteth.finalizeRecoveryTx(txHex, signature), /expected 65 bytes of hex/);
    }
    const invalidSignature = `0x${'00'.repeat(64)}1b`;
    await assert.rejects(hteth.buildRecoveryTxForBackupSigning(sweep, invalidSignature));
    await assert.rejects(hteth.finalizeRecoveryTx(txHex, invalidSignature), /Invalid backup signature/);
  });

  it('should reject an unsupported transaction type', async function () {
    const common = AbstractEthLikeNewCoins.getCustomChainCommon(chainId);
    common.setHardfork('london');
    const tx = optionalDeps.EthTx.AccessListEIP2930Transaction.fromTxData({ gasLimit: 21000 }, { common });
    await assert.rejects(
      hteth.finalizeRecoveryTx(tx.serialize().toString('hex'), sign(backupKey, `0x${'11'.repeat(32)}`)),
      /Unsupported recovery transaction type/
    );
  });
});
