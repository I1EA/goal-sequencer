import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePlanAction, savePlanAction, createIssuesAction, accountIdOf } from '../src/actions.js';

const plan = {
  goal: 'Learn guitar',
  realityCheck: { verdict: 'actionable', summary: 'Possible with 20 minutes a day.' },
  shortTerm: [{ id: 'S1', title: 'Buy a guitar', durationDays: 7 }],
  longTerm: [{ id: 'L1', title: 'Play three songs', durationDays: 90, supportedBy: ['S1'] }],
};

test('validate-plan action returns order and a readable summary', async () => {
  const out = await validatePlanAction({ planJson: JSON.stringify(plan) });
  assert.equal(out.valid, true);
  assert.deepEqual(out.order, ['S1', 'L1']);
  assert.match(out.summary, /Plan is valid/);
});

test('validate-plan action explains what to fix', async () => {
  const bad = { ...plan, shortTerm: [{ id: 'S1', title: 'Buy a guitar', durationDays: 45 }] };
  const out = await validatePlanAction({ planJson: JSON.stringify(bad) });
  assert.equal(out.valid, false);
  assert.match(out.summary, /45 days/);
});

test('validate-plan action survives a missing input', async () => {
  const out = await validatePlanAction(undefined);
  assert.equal(out.valid, false);
});

test('save and create actions refuse to act without a user in the context', async () => {
  assert.equal((await savePlanAction({ planJson: JSON.stringify(plan) }, {})).saved, false);
  assert.equal((await createIssuesAction({ planId: 'abc123', projectKey: 'ABC' }, undefined)).ok, false);
});

test('accountIdOf reads the account id from the Forge context', () => {
  assert.equal(accountIdOf({ accountId: 'a1' }), 'a1');
  assert.equal(accountIdOf({ principal: { accountId: 'p1' } }), 'p1');
  assert.equal(accountIdOf(null), null);
});
