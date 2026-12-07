import assert from 'assert';
import should from 'should';

import { coins } from '@bitgo/statics';

import { TransferBuilder, Transaction } from '../../../../src';
import { CantonTransferRequest } from '../../../../src/lib/iface';
import { HASHING_SCHEME_VERSION_V3 } from '../../../../src/lib/constant';
import utils from '../../../../src/lib/utils';

import { CantonTokenTransferPrepareResponse, TransferObj, TrasferPrepareResponse } from '../../../resources';

describe('Transfer Builder', () => {
  it('should get the transfer request object', function () {
    const txBuilder = new TransferBuilder(coins.get('tcanton'));
    const transferTx = new Transaction(coins.get('tcanton'));
    txBuilder.initBuilder(transferTx);
    txBuilder.setTransaction(TrasferPrepareResponse);
    const { commandId, senderPartyId, receiverPartyId, amount, sendOneStep, expiryEpoch } = TransferObj;
    txBuilder
      .commandId(commandId)
      .senderId(senderPartyId)
      .receiverId(receiverPartyId)
      .amount(amount)
      .sendOneStep(sendOneStep)
      .expiryEpoch(expiryEpoch);
    const requestObj: CantonTransferRequest = txBuilder.toRequestObject();
    should.exist(requestObj);
    assert.equal(requestObj.commandId, commandId);
    assert.equal(requestObj.senderPartyId, senderPartyId);
    assert.equal(requestObj.receiverPartyId, receiverPartyId);
    assert.equal(requestObj.amount, amount);
    assert.equal(requestObj.expiryEpoch, expiryEpoch);
  });

  it('should get the token transfer request object', function () {
    const txBuilder = new TransferBuilder(coins.get('tcanton'));
    const transferTx = new Transaction(coins.get('tcanton'));
    txBuilder.initBuilder(transferTx);
    txBuilder.setTransaction(CantonTokenTransferPrepareResponse);
    const { commandId, senderPartyId, receiverPartyId, amount, sendOneStep, expiryEpoch } = TransferObj;
    txBuilder
      .commandId(commandId)
      .senderId(senderPartyId)
      .receiverId(receiverPartyId)
      .amount(amount)
      .sendOneStep(sendOneStep)
      .expiryEpoch(expiryEpoch);
    const requestObj: CantonTransferRequest = txBuilder.toRequestObject();
    should.exist(requestObj);
    assert.equal(requestObj.commandId, commandId);
    assert.equal(requestObj.senderPartyId, senderPartyId);
    assert.equal(requestObj.receiverPartyId, receiverPartyId);
    assert.equal(requestObj.amount, amount);
    assert.equal(requestObj.expiryEpoch, expiryEpoch);
  });
  it('should preserve a large transfer amount', function () {
    const txBuilder = new TransferBuilder(coins.get('tcanton'));
    const transferTx = new Transaction(coins.get('tcanton'));
    txBuilder.initBuilder(transferTx);
    txBuilder.setTransaction(TrasferPrepareResponse);
    const { commandId, senderPartyId, receiverPartyId, sendOneStep, expiryEpoch } = TransferObj;
    const amount = '36868615888941900';
    txBuilder
      .commandId(commandId)
      .senderId(senderPartyId)
      .receiverId(receiverPartyId)
      .amount(amount)
      .sendOneStep(sendOneStep)
      .expiryEpoch(expiryEpoch);

    assert.strictEqual(txBuilder.toRequestObject().amount, amount);
  });

  it('should validate raw transaction', function () {
    const txBuilder = new TransferBuilder(coins.get('tcanton'));
    const transferTx = new Transaction(coins.get('tcanton'));
    txBuilder.initBuilder(transferTx);
    txBuilder.setTransaction(TrasferPrepareResponse);
    txBuilder.validateRawTransaction(TrasferPrepareResponse.preparedTransaction);
  });

  it('should validate raw transaction with hashing scheme V3 from the prepare response', async function () {
    const v3PrepareResponse = {
      ...TrasferPrepareResponse,
      hashingSchemeVersion: HASHING_SCHEME_VERSION_V3,
      preparedTransactionHash: await utils.computeHashFromPrepareSubmissionResponse(
        TrasferPrepareResponse.preparedTransaction,
        HASHING_SCHEME_VERSION_V3
      ),
    };
    const txBuilder = new TransferBuilder(coins.get('tcanton'));
    const transferTx = new Transaction(coins.get('tcanton'));
    txBuilder.initBuilder(transferTx);
    txBuilder.setTransaction(v3PrepareResponse);
    await txBuilder.validateRawTransaction(v3PrepareResponse.preparedTransaction);
  });

  it('should validate the transaction', function () {
    const txBuilder = new TransferBuilder(coins.get('tcanton'));
    const transferTx = new Transaction(coins.get('tcanton'));
    transferTx.prepareCommand = TrasferPrepareResponse;
    txBuilder.initBuilder(transferTx);
    txBuilder.setTransaction(TrasferPrepareResponse);
    txBuilder.validateTransaction(transferTx);
  });

  it('should throw error in validating raw transaction', function () {
    const txBuilder = new TransferBuilder(coins.get('tcanton'));
    const transferAcceptanceTx = new Transaction(coins.get('tcanton'));
    txBuilder.initBuilder(transferAcceptanceTx);
    const invalidPrepareResponse = TrasferPrepareResponse;
    invalidPrepareResponse.preparedTransactionHash = 'y12u05viQ8euhNh9c21KK8lbn/7wM4aeG5U4ouanTWZ=';
    txBuilder.setTransaction(invalidPrepareResponse);
    try {
      txBuilder.validateRawTransaction(invalidPrepareResponse.preparedTransaction);
    } catch (e) {
      assert.equal(e.message, 'invalid raw transaction, hash not matching');
    }
  });
});
