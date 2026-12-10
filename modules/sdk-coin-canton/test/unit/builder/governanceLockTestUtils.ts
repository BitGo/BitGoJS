import * as fs from 'fs';
import * as path from 'path';

import { PreparedTransaction } from '../../../resources/proto/preparedTransaction.js';
import { PreparedTransactionWithMemo } from '../../resources';

export interface GovernanceLockV3Capture {
  owner: string;
  lockKind: string;
  memo: string;
  hashingSchemeVersion: string;
  preparedTransactionBase64: string;
  preparedTransactionHashBase64: string;
}

export type GovernanceLockV3CaptureKey = 'create-lock' | 'unlock' | 'withdraw-vested';

export function loadGovernanceLockV3Captures(): Record<GovernanceLockV3CaptureKey, GovernanceLockV3Capture> {
  return JSON.parse(fs.readFileSync(path.join(__dirname, '../../fixtures/governanceLockV3.json'), 'utf8')) as Record<
    GovernanceLockV3CaptureKey,
    GovernanceLockV3Capture
  >;
}

export const SENDER = '1220b::1220bab6ef3eec37b1b3816099befe72b43bf6c1380077d6349254c41ffb7f7753bb';
export const FA_SUBJECT = 'fa-provider::1220ade60300cf7d0b18ffaa2ffe4f492ad1ad601cfc162b20f77ec99d16c2c2f158';
export const SV_SUBJECT = 'Example-SV-1';
export const TOKEN_ADMIN =
  'DigitalAsset-UtilityOperator::12202679f2bbe57d8cba9ef3cee847ac8239df0877105ab1f01a77d47477fdce1204';
export const COMMAND_ID = '9d4fbb39-9bf0-4864-a209-66c53b429828';
export const EXPIRY = 1770289758686;

/** Untrusted caller input: builders and the verifier decode it with the public-types codec. */
export type LockIntentInput = Record<string, unknown>;

export interface TransferOverrides {
  sender?: string;
  receiver?: string;
  amount?: string;
  memo?: string;
  admin?: string;
  instrument?: string;
}

/** Rewrites the TransferFactory_Transfer fields of a real prepared transaction and wraps it as a txHex. */
export function txHexWith(overrides: TransferOverrides): string {
  const decoded = PreparedTransaction.fromBinary(Buffer.from(PreparedTransactionWithMemo, 'base64'));
  for (const node of decoded.transaction?.nodes ?? []) {
    const versioned = node.versionedNode;
    if (versioned.oneofKind !== 'v1' || versioned.v1.nodeType.oneofKind !== 'exercise') continue;
    const exercise = versioned.v1.nodeType.exercise;
    if (exercise.choiceId !== 'TransferFactory_Transfer' || exercise.chosenValue?.sum.oneofKind !== 'record') continue;
    const transfer = exercise.chosenValue.sum.record.fields.find((f) => f.label === 'transfer')?.value?.sum;
    if (transfer?.oneofKind !== 'record') continue;
    const fields = transfer.record.fields;
    const set = (label: string, sum: NonNullable<(typeof fields)[number]['value']>['sum']) => {
      const field = fields.find((f) => f.label === label);
      if (!field?.value) throw new Error(`fixture has no ${label}`);
      field.value.sum = sum;
    };
    if (overrides.sender) set('sender', { oneofKind: 'party', party: overrides.sender });
    if (overrides.receiver) set('receiver', { oneofKind: 'party', party: overrides.receiver });
    if (overrides.amount) set('amount', { oneofKind: 'numeric', numeric: overrides.amount });
    if (overrides.memo !== undefined) {
      const meta = fields.find((f) => f.label === 'meta')?.value?.sum;
      if (meta?.oneofKind !== 'record') throw new Error('fixture has no meta');
      const values = meta.record.fields.find((f) => f.label === 'values')?.value?.sum;
      if (values?.oneofKind !== 'textMap') throw new Error('fixture has no meta values');
      values.textMap.entries[0].value = { sum: { oneofKind: 'text', text: overrides.memo } };
    }
    const instrument = fields.find((f) => f.label === 'instrumentId')?.value?.sum;
    if (instrument?.oneofKind === 'record') {
      if (overrides.admin) {
        const admin = instrument.record.fields.find((f) => f.label === 'admin');
        if (admin?.value) admin.value.sum = { oneofKind: 'party', party: overrides.admin };
      }
      if (overrides.instrument) {
        const id = instrument.record.fields.find((f) => f.label === 'id');
        if (id?.value) id.value.sum = { oneofKind: 'text', text: overrides.instrument };
      }
    }
  }
  const preparedTransaction = Buffer.from(PreparedTransaction.toBinary(decoded)).toString('base64');
  return Buffer.from(
    JSON.stringify({
      txType: 'Send',
      submissionId: COMMAND_ID,
      prepareCommandResponse: {
        preparedTransaction,
        preparedTransactionHash: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
      },
    })
  ).toString('base64');
}
