import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DepositAction,
  DepositLeg,
  VaultOperationStages,
  VaultProtocolStates,
  VaultSubmissionStatuses,
} from './vaultTypes.ts';

test('VaultProtocolState includes the unconfirmed redemption baseline', () => {
  assert.equal(VaultProtocolStates.none, 'none');
  assert.equal(VaultProtocolStates.quarantined, 'quarantined');
});

test('Vault wire vocabulary preserves its external names and values', () => {
  assert.deepEqual(DepositAction, {
    Sign: 'sign',
    Armed: 'armed',
    CallRegistered: 'call_registered',
    HashRegistered: 'hash_registered',
    Wait: 'wait',
    Completed: 'completed',
    Cancelled: 'cancelled',
  });
  assert.deepEqual(DepositLeg, {
    Cleanup: 'cleanup',
    Approval: 'approval',
    Pull: 'pull',
  });
  assert.deepEqual(new Set(Object.values(VaultSubmissionStatuses)), new Set([
    'pending',
    'submitted',
    'confirmed',
    'failed',
  ]));
  assert.deepEqual(new Set(Object.values(VaultOperationStages)), new Set([
    'awaiting_signature',
    'signing_or_submitting',
    'detected_provisional',
    'expired',
    'rejected',
    'abandoned',
    'created',
    'submitted',
    'confirmed',
    'failed',
  ]));
});
