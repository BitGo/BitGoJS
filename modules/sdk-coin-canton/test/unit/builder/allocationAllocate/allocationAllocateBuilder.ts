import assert from 'assert';
import should from 'should';

import { coins } from '@bitgo/statics';

import { AllocationAllocateBuilder, Transaction } from '../../../../src';
import { CantonAllocationAllocateRequest } from '../../../../src/lib/iface';
import {
  CantonAllocationAllocateNativePrepareResponse,
  CantonAllocationAllocatePrepareResponse,
} from '../../../resources';

const commandId = 'a1b2c3d4-e5f6-7890-abcd-ef1234567890';
const amount = 100;
const token = 'canton:amulet-usd';
const operatorId = '12205::12205b4e3537a95126d90604592344d8ad3c3ddccda4f79901954280ee19c576714d';
const contractId =
  '001b549bfa833bab661ab30e4d0a3ab0ec01fcc4a2bef5369795f4928147706353ca1112205a8d0e780cf3b3115cf8be0d6315f4aed6a1c25b67e8c5d64cf9848d0458fd17';
const tradeId = 'trade-9988776655';
const transferLegId = 'trade-9988776655-security-leg';
const allocateBefore = '2026-05-06T16:46:17.184609Z';
const settleBefore = '2026-05-07T16:46:17.184609Z';
const receiverPartyId = '12206::12206a4e3537a95126d90604592344d8ad3c3ddccda4f79901954280ee19c576714d';
const senderPartyId = '12207::12207a4e3537a95126d90604592344d8ad3c3ddccda4f79901954280ee19c576714d';
const comment = 'test allocation comment';

// Helper to build with all required fields set
function buildWithAllRequired(txBuilder: AllocationAllocateBuilder): AllocationAllocateBuilder {
  return txBuilder
    .commandId(commandId)
    .amount(amount)
    .token(token)
    .operatorId(operatorId)
    .contractId(contractId)
    .tradeId(tradeId)
    .transferLegId(transferLegId)
    .allocateBefore(allocateBefore)
    .settleBefore(settleBefore)
    .receiverPartyId(receiverPartyId)
    .senderPartyId(senderPartyId);
}

// Helper to create an initialised builder with no fields set
function newAllocationBuilder(): AllocationAllocateBuilder {
  const txBuilder = new AllocationAllocateBuilder(coins.get('tcanton'));
  txBuilder.initBuilder(new Transaction(coins.get('tcanton')));
  return txBuilder;
}

describe('AllocationAllocate Builder', () => {
  it('should build the allocation allocate request object with all fields', function () {
    const txBuilder = new AllocationAllocateBuilder(coins.get('tcanton'));
    const tx = new Transaction(coins.get('tcanton'));
    txBuilder.initBuilder(tx);
    buildWithAllRequired(txBuilder).comment(comment);
    const requestObj: CantonAllocationAllocateRequest = txBuilder.toRequestObject();
    should.exist(requestObj);
    assert.equal(requestObj.commandId, commandId);
    assert.equal(requestObj.amount, amount);
    assert.equal(requestObj.token, token);
    assert.equal(requestObj.operatorId, operatorId);
    assert.equal(requestObj.contractId, contractId);
    assert.equal(requestObj.tradeId, tradeId);
    assert.equal(requestObj.transferLegId, transferLegId);
    assert.equal(requestObj.allocateBefore, allocateBefore);
    assert.equal(requestObj.settleBefore, settleBefore);
    assert.equal(requestObj.receiverPartyId, receiverPartyId);
    assert.equal(requestObj.senderPartyId, senderPartyId);
    assert.equal(requestObj.comment, comment);
  });
  it('should preserve a large allocation amount', function () {
    const txBuilder = new AllocationAllocateBuilder(coins.get('tcanton'));
    const tx = new Transaction(coins.get('tcanton'));
    txBuilder.initBuilder(tx);
    const amount = '123456789012345678901234567890';
    buildWithAllRequired(txBuilder).amount(amount);

    assert.strictEqual(txBuilder.toRequestObject().amount, amount);
  });

  it('should build the allocation allocate request object without optional comment', function () {
    const txBuilder = new AllocationAllocateBuilder(coins.get('tcanton'));
    const tx = new Transaction(coins.get('tcanton'));
    txBuilder.initBuilder(tx);
    buildWithAllRequired(txBuilder);
    const requestObj: CantonAllocationAllocateRequest = txBuilder.toRequestObject();
    should.exist(requestObj);
    assert.equal(requestObj.comment, undefined);
  });

  it('should build an unfunded receive-only allocation with amount 0', function () {
    const txBuilder = newAllocationBuilder();
    buildWithAllRequired(txBuilder.allocationRole('receive')).amount(0);
    const requestObj = txBuilder.toRequestObject();
    assert.equal(requestObj.amount, 0);
    assert.equal(requestObj.allocationRole, 'receive');
  });

  it('should accept a zero string amount for a receive-only allocation', function () {
    const txBuilder = newAllocationBuilder();
    buildWithAllRequired(txBuilder.allocationRole('receive')).amount('0');
    assert.equal(txBuilder.toRequestObject().amount, '0');
  });

  it('should build a receive-only allocation when amount() is called before allocationRole()', function () {
    const txBuilder = newAllocationBuilder();
    buildWithAllRequired(txBuilder).amount(0).allocationRole('receive');
    const requestObj = txBuilder.toRequestObject();
    assert.equal(requestObj.amount, 0);
    assert.equal(requestObj.allocationRole, 'receive');
  });

  it('should build a receive-only allocation with a zero string amount set before the role', function () {
    const txBuilder = newAllocationBuilder();
    buildWithAllRequired(txBuilder).amount('0').allocationRole('receive');
    assert.equal(txBuilder.toRequestObject().amount, '0');
  });

  it('should still reject a zero amount for a send allocation, naming the receive role', function () {
    const txBuilder = newAllocationBuilder();
    buildWithAllRequired(txBuilder).amount(0);
    assert.throws(() => txBuilder.toRequestObject(), /allocationRole\('receive'\)/);
  });

  it('should still reject an explicit send allocation with a zero string amount, naming the receive role', function () {
    const txBuilder = newAllocationBuilder();
    buildWithAllRequired(txBuilder).amount('0').allocationRole('send');
    assert.throws(() => txBuilder.toRequestObject(), /allocationRole\('receive'\)/);
  });

  it('should reject a negative or empty amount with no receive role, naming the receive role', function () {
    for (const badAmount of [-1, '-1', '']) {
      assert.throws(
        () => newAllocationBuilder().amount(badAmount),
        /allocationRole\('receive'\)/,
        `amount ${JSON.stringify(badAmount)} should name allocationRole('receive')`
      );
    }
  });

  it('should reject a negative amount even for a receive-only allocation', function () {
    for (const badAmount of [-1, '-1']) {
      assert.throws(
        () => newAllocationBuilder().allocationRole('receive').amount(badAmount),
        /amount must be a positive number/
      );
    }
  });

  it('should not set allocationRole on a send allocation request', function () {
    const txBuilder = new AllocationAllocateBuilder(coins.get('tcanton'));
    const tx = new Transaction(coins.get('tcanton'));
    txBuilder.initBuilder(tx);
    buildWithAllRequired(txBuilder);
    assert.equal(txBuilder.toRequestObject().allocationRole, undefined);
  });

  it('should reject an unknown allocation role', function () {
    const txBuilder = new AllocationAllocateBuilder(coins.get('tcanton'));
    assert.throws(() => txBuilder.allocationRole('other' as 'send'), /allocationRole must be/);
  });

  it('should set the transaction id to the commandId', function () {
    const txBuilder = new AllocationAllocateBuilder(coins.get('tcanton'));
    const tx = new Transaction(coins.get('tcanton'));
    txBuilder.initBuilder(tx);
    txBuilder.commandId(commandId);
    assert.equal(tx.id, commandId);
  });

  it('should throw if commandId is missing', function () {
    const txBuilder = new AllocationAllocateBuilder(coins.get('tcanton'));
    const tx = new Transaction(coins.get('tcanton'));
    txBuilder.initBuilder(tx);
    txBuilder
      .amount(amount)
      .token(token)
      .operatorId(operatorId)
      .contractId(contractId)
      .tradeId(tradeId)
      .transferLegId(transferLegId)
      .allocateBefore(allocateBefore)
      .settleBefore(settleBefore)
      .receiverPartyId(receiverPartyId)
      .senderPartyId(senderPartyId);
    assert.throws(() => txBuilder.toRequestObject(), /commandId is missing/);
  });

  it('should throw if amount is missing', function () {
    const txBuilder = new AllocationAllocateBuilder(coins.get('tcanton'));
    const tx = new Transaction(coins.get('tcanton'));
    txBuilder.initBuilder(tx);
    txBuilder
      .commandId(commandId)
      .token(token)
      .operatorId(operatorId)
      .contractId(contractId)
      .tradeId(tradeId)
      .transferLegId(transferLegId)
      .allocateBefore(allocateBefore)
      .settleBefore(settleBefore)
      .receiverPartyId(receiverPartyId)
      .senderPartyId(senderPartyId);
    assert.throws(() => txBuilder.toRequestObject(), /amount is missing/);
  });

  it('should throw if token is missing', function () {
    const txBuilder = new AllocationAllocateBuilder(coins.get('tcanton'));
    const tx = new Transaction(coins.get('tcanton'));
    txBuilder.initBuilder(tx);
    txBuilder
      .commandId(commandId)
      .amount(amount)
      .operatorId(operatorId)
      .contractId(contractId)
      .tradeId(tradeId)
      .transferLegId(transferLegId)
      .allocateBefore(allocateBefore)
      .settleBefore(settleBefore)
      .receiverPartyId(receiverPartyId)
      .senderPartyId(senderPartyId);
    assert.throws(() => txBuilder.toRequestObject(), /token is missing/);
  });

  it('should throw if operatorId is missing', function () {
    const txBuilder = new AllocationAllocateBuilder(coins.get('tcanton'));
    const tx = new Transaction(coins.get('tcanton'));
    txBuilder.initBuilder(tx);
    txBuilder
      .commandId(commandId)
      .amount(amount)
      .token(token)
      .contractId(contractId)
      .tradeId(tradeId)
      .transferLegId(transferLegId)
      .allocateBefore(allocateBefore)
      .settleBefore(settleBefore)
      .receiverPartyId(receiverPartyId)
      .senderPartyId(senderPartyId);
    assert.throws(() => txBuilder.toRequestObject(), /operatorId is missing/);
  });

  it('should throw if contractId is missing', function () {
    const txBuilder = new AllocationAllocateBuilder(coins.get('tcanton'));
    const tx = new Transaction(coins.get('tcanton'));
    txBuilder.initBuilder(tx);
    txBuilder
      .commandId(commandId)
      .amount(amount)
      .token(token)
      .operatorId(operatorId)
      .tradeId(tradeId)
      .transferLegId(transferLegId)
      .allocateBefore(allocateBefore)
      .settleBefore(settleBefore)
      .receiverPartyId(receiverPartyId)
      .senderPartyId(senderPartyId);
    assert.throws(() => txBuilder.toRequestObject(), /contractId is missing/);
  });

  it('should throw if tradeId is missing', function () {
    const txBuilder = new AllocationAllocateBuilder(coins.get('tcanton'));
    const tx = new Transaction(coins.get('tcanton'));
    txBuilder.initBuilder(tx);
    txBuilder
      .commandId(commandId)
      .amount(amount)
      .token(token)
      .operatorId(operatorId)
      .contractId(contractId)
      .transferLegId(transferLegId)
      .allocateBefore(allocateBefore)
      .settleBefore(settleBefore)
      .receiverPartyId(receiverPartyId)
      .senderPartyId(senderPartyId);
    assert.throws(() => txBuilder.toRequestObject(), /tradeId is missing/);
  });

  it('should throw if transferLegId is missing', function () {
    const txBuilder = new AllocationAllocateBuilder(coins.get('tcanton'));
    const tx = new Transaction(coins.get('tcanton'));
    txBuilder.initBuilder(tx);
    txBuilder
      .commandId(commandId)
      .amount(amount)
      .token(token)
      .operatorId(operatorId)
      .contractId(contractId)
      .tradeId(tradeId)
      .allocateBefore(allocateBefore)
      .settleBefore(settleBefore)
      .receiverPartyId(receiverPartyId)
      .senderPartyId(senderPartyId);
    assert.throws(() => txBuilder.toRequestObject(), /transferLegId is missing/);
  });

  it('should throw if allocateBefore is missing', function () {
    const txBuilder = new AllocationAllocateBuilder(coins.get('tcanton'));
    const tx = new Transaction(coins.get('tcanton'));
    txBuilder.initBuilder(tx);
    txBuilder
      .commandId(commandId)
      .amount(amount)
      .token(token)
      .operatorId(operatorId)
      .contractId(contractId)
      .tradeId(tradeId)
      .transferLegId(transferLegId)
      .settleBefore(settleBefore)
      .receiverPartyId(receiverPartyId)
      .senderPartyId(senderPartyId);
    assert.throws(() => txBuilder.toRequestObject(), /allocateBefore is missing/);
  });

  it('should throw if settleBefore is missing', function () {
    const txBuilder = new AllocationAllocateBuilder(coins.get('tcanton'));
    const tx = new Transaction(coins.get('tcanton'));
    txBuilder.initBuilder(tx);
    txBuilder
      .commandId(commandId)
      .amount(amount)
      .token(token)
      .operatorId(operatorId)
      .contractId(contractId)
      .tradeId(tradeId)
      .transferLegId(transferLegId)
      .allocateBefore(allocateBefore)
      .receiverPartyId(receiverPartyId)
      .senderPartyId(senderPartyId);
    assert.throws(() => txBuilder.toRequestObject(), /settleBefore is missing/);
  });

  it('should throw if receiverPartyId is missing', function () {
    const txBuilder = new AllocationAllocateBuilder(coins.get('tcanton'));
    const tx = new Transaction(coins.get('tcanton'));
    txBuilder.initBuilder(tx);
    txBuilder
      .commandId(commandId)
      .amount(amount)
      .token(token)
      .operatorId(operatorId)
      .contractId(contractId)
      .tradeId(tradeId)
      .transferLegId(transferLegId)
      .allocateBefore(allocateBefore)
      .settleBefore(settleBefore)
      .senderPartyId(senderPartyId);
    assert.throws(() => txBuilder.toRequestObject(), /receiverPartyId is missing/);
  });

  it('should throw if senderPartyId is missing', function () {
    const txBuilder = new AllocationAllocateBuilder(coins.get('tcanton'));
    const tx = new Transaction(coins.get('tcanton'));
    txBuilder.initBuilder(tx);
    txBuilder
      .commandId(commandId)
      .amount(amount)
      .token(token)
      .operatorId(operatorId)
      .contractId(contractId)
      .tradeId(tradeId)
      .transferLegId(transferLegId)
      .allocateBefore(allocateBefore)
      .settleBefore(settleBefore)
      .receiverPartyId(receiverPartyId);
    assert.throws(() => txBuilder.toRequestObject(), /senderPartyId is missing/);
  });

  it('should throw if commandId is an empty string', function () {
    const txBuilder = new AllocationAllocateBuilder(coins.get('tcanton'));
    assert.throws(() => txBuilder.commandId(''), /commandId must be a non-empty string/);
  });

  it('should throw if token is an empty string', function () {
    const txBuilder = new AllocationAllocateBuilder(coins.get('tcanton'));
    assert.throws(() => txBuilder.token(''), /token must be a non-empty string/);
  });

  it('should throw if operatorId is an empty string', function () {
    const txBuilder = new AllocationAllocateBuilder(coins.get('tcanton'));
    assert.throws(() => txBuilder.operatorId(''), /operatorId must be a non-empty string/);
  });

  it('should throw if contractId is an empty string', function () {
    const txBuilder = new AllocationAllocateBuilder(coins.get('tcanton'));
    assert.throws(() => txBuilder.contractId(''), /contractId must be a non-empty string/);
  });

  it('should accept null contractId and omit it from the request object', function () {
    const txBuilder = new AllocationAllocateBuilder(coins.get('tcanton'));
    const tx = new Transaction(coins.get('tcanton'));
    txBuilder.initBuilder(tx);
    txBuilder
      .commandId(commandId)
      .amount(amount)
      .token(token)
      .operatorId(operatorId)
      .contractId(null)
      .tradeId(tradeId)
      .transferLegId(transferLegId)
      .allocateBefore(allocateBefore)
      .settleBefore(settleBefore)
      .receiverPartyId(receiverPartyId)
      .senderPartyId(senderPartyId);
    const requestObj = txBuilder.toRequestObject();
    assert.equal(requestObj.contractId, undefined, 'contractId should be absent when set to null');
  });

  it('should throw if tradeId is an empty string', function () {
    const txBuilder = new AllocationAllocateBuilder(coins.get('tcanton'));
    assert.throws(() => txBuilder.tradeId(''), /tradeId must be a non-empty string/);
  });

  it('should throw if transferLegId is an empty string', function () {
    const txBuilder = new AllocationAllocateBuilder(coins.get('tcanton'));
    assert.throws(() => txBuilder.transferLegId(''), /transferLegId must be a non-empty string/);
  });

  it('should throw if allocateBefore is an empty string', function () {
    const txBuilder = new AllocationAllocateBuilder(coins.get('tcanton'));
    assert.throws(() => txBuilder.allocateBefore(''), /allocateBefore must be a non-empty string/);
  });

  it('should throw if settleBefore is an empty string', function () {
    const txBuilder = new AllocationAllocateBuilder(coins.get('tcanton'));
    assert.throws(() => txBuilder.settleBefore(''), /settleBefore must be a non-empty string/);
  });

  it('should throw if receiverPartyId is an empty string', function () {
    const txBuilder = new AllocationAllocateBuilder(coins.get('tcanton'));
    assert.throws(() => txBuilder.receiverPartyId(''), /receiverPartyId must be a non-empty string/);
  });

  it('should set the prepareCommand via setTransaction', function () {
    const txBuilder = new AllocationAllocateBuilder(coins.get('tcanton'));
    const tx = new Transaction(coins.get('tcanton'));
    txBuilder.initBuilder(tx);
    const prepareCommandResponse = {
      preparedTransactionHash: 'abc123',
      hashingSchemeVersion: 'HASHING_SCHEME_VERSION_V2',
    };
    txBuilder.setTransaction(prepareCommandResponse);
    assert.deepEqual(tx.prepareCommand, prepareCommandResponse);
  });

  describe('Prepared transaction parsing', () => {
    it('should parse the allocation allocate prepared transaction', function () {
      const txBuilder = new AllocationAllocateBuilder(coins.get('tcanton'));
      const tx = new Transaction(coins.get('tcanton'));
      txBuilder.initBuilder(tx);
      txBuilder.commandId(commandId);
      txBuilder.setTransaction(CantonAllocationAllocatePrepareResponse);
      const txData = txBuilder.transaction.toJson();
      should.exist(txData);
      assert.equal(
        txData.sender,
        'ravi-2-step-party::122092e7d33ac10c0f3d55976342f37555df05da5b742956d56a62ae2367769079d2'
      );
      // receiver = transferLeg.receiver from DvpLegAllocation — the actual settlement counterparty
      assert.equal(
        txData.receiver,
        'ravi-2-step-party-new::122092e7d33ac10c0f3d55976342f37555df05da5b742956d56a62ae2367769079d2'
      );
      assert.equal(txData.amount, '50000000000');
    });

    it('should parse a native Canton Coin allocation with the base coin identity', function () {
      const txBuilder = new AllocationAllocateBuilder(coins.get('tcanton'));
      const tx = new Transaction(coins.get('tcanton'));
      txBuilder.initBuilder(tx);
      txBuilder.commandId(commandId);
      txBuilder.setTransaction(CantonAllocationAllocateNativePrepareResponse);
      const txData = txBuilder.transaction.toJson();
      should.exist(txData);
      assert.equal(txData.sender, '12204::122041049193fc30bb11a5c3d8cc5ce7fd1781e2bb29359ff2d6eae6db4df032157f');
      assert.equal(txData.receiver, '12207::122077264e6222a18a7b9fe94dad9a7ee00d545f5538b94a5344e79f584245cfe113');
      assert.equal(txData.amount, '5000000000');
      assert.equal(txData.token, undefined);
      // no token, so inputs and outputs are denominated in the base coin
      // (setTransaction does not populate them; the raw-parse path calls loadInputsAndOutputs)
      txBuilder.transaction.loadInputsAndOutputs();
      assert.equal(txBuilder.transaction.inputs[0].coin, 'tcanton');
      assert.equal(txBuilder.transaction.outputs[0].coin, 'tcanton');
    });

    it('should validate the raw native Canton Coin allocation transaction', async function () {
      const txBuilder = new AllocationAllocateBuilder(coins.get('tcanton'));
      const tx = new Transaction(coins.get('tcanton'));
      txBuilder.initBuilder(tx);
      txBuilder.commandId(commandId);
      txBuilder.setTransaction(CantonAllocationAllocateNativePrepareResponse);
      await txBuilder.validateRawTransaction(CantonAllocationAllocateNativePrepareResponse.preparedTransaction);
    });

    it('should validate the raw allocation allocate transaction', async function () {
      const txBuilder = new AllocationAllocateBuilder(coins.get('tcanton'));
      const tx = new Transaction(coins.get('tcanton'));
      txBuilder.initBuilder(tx);
      txBuilder.commandId(commandId);
      txBuilder.setTransaction(CantonAllocationAllocatePrepareResponse);
      await txBuilder.validateRawTransaction(CantonAllocationAllocatePrepareResponse.preparedTransaction);
    });

    it('should validate the allocation allocate transaction', async function () {
      const txBuilder = new AllocationAllocateBuilder(coins.get('tcanton'));
      const tx = new Transaction(coins.get('tcanton'));
      tx.prepareCommand = CantonAllocationAllocatePrepareResponse;
      txBuilder.initBuilder(tx);
      txBuilder.setTransaction(CantonAllocationAllocatePrepareResponse);
      await txBuilder.validateTransaction(tx);
    });
  });
});

describe('AllocationAllocate Builder - standing allocation', () => {
  const settlementId = 'sdk-parked-d1dbd39d';
  const admin = 'DigitalAsset-UtilityOperator::12202679f2bbe57d8cba9ef3cee847ac8239df0877105ab1f01a77d47477fdce1204';
  const funding = { TestToken: '0.1' };

  function newBuilder(): AllocationAllocateBuilder {
    const txBuilder = new AllocationAllocateBuilder(coins.get('tcanton'));
    txBuilder.initBuilder(new Transaction(coins.get('tcanton')));
    return txBuilder;
  }

  // A standing allocation has no transfer legs and no receiver: those leg-only fields must not be required.
  function buildStanding(txBuilder: AllocationAllocateBuilder): AllocationAllocateBuilder {
    return txBuilder
      .allocationShape('standing')
      .commandId(commandId)
      .amount(amount)
      .token(token)
      .operatorId(operatorId)
      .contractId(contractId)
      .tradeId(settlementId)
      .senderPartyId(senderPartyId)
      .nextIterationFunding(funding)
      .admin(admin)
      .committed(false)
      .settleAt(settleBefore)
      .requestedAt(allocateBefore);
  }

  it('should build a standing request object without any leg fields', function () {
    const requestObj: CantonAllocationAllocateRequest = buildStanding(newBuilder())
      .inputHoldingCids(['00abc', '00def'])
      .toRequestObject();

    assert.equal(requestObj.allocationShape, 'standing');
    assert.deepStrictEqual(requestObj.nextIterationFunding, funding);
    assert.equal(requestObj.admin, admin);
    assert.equal(requestObj.committed, false);
    assert.equal(requestObj.settleAt, settleBefore);
    assert.equal(requestObj.requestedAt, allocateBefore);
    assert.deepStrictEqual(requestObj.inputHoldingCids, ['00abc', '00def']);
    assert.equal(requestObj.tradeId, settlementId);
    assert.equal(requestObj.senderPartyId, senderPartyId);
    assert.equal(requestObj.contractId, contractId);

    assert.equal(requestObj.transferLegId, undefined);
    assert.equal(requestObj.allocateBefore, undefined);
    assert.equal(requestObj.settleBefore, undefined);
    assert.equal(requestObj.receiverPartyId, undefined);
    assert.equal(requestObj.allocationRole, undefined);
  });

  it('should keep the leg-based request object unchanged when no shape is selected', function () {
    const requestObj = buildWithAllRequired(newBuilder()).toRequestObject();

    assert.equal(requestObj.allocationShape, undefined);
    assert.equal(requestObj.nextIterationFunding, undefined);
    assert.equal(requestObj.transferLegId, transferLegId);
    assert.equal(requestObj.receiverPartyId, receiverPartyId);
  });

  it('should require the funding map for a standing allocation', function () {
    const txBuilder = buildStanding(newBuilder());
    (txBuilder as any)._nextIterationFunding = undefined;
    assert.throws(() => txBuilder.toRequestObject(), /nextIterationFunding is missing/);
  });

  it('should reject an empty funding map', function () {
    assert.throws(() => newBuilder().nextIterationFunding({}), /nextIterationFunding must be a non-empty map/);
  });

  it('should reject a non-positive funding amount', function () {
    assert.throws(() => newBuilder().nextIterationFunding({ TestToken: '0' }), /amounts must be positive/);
  });

  it("should reject an allocation shape other than 'standing'", function () {
    assert.throws(() => (newBuilder() as any).allocationShape('trade'), /allocationShape must be 'standing'/);
  });
});
