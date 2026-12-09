import test from 'node:test';
import assert from 'node:assert/strict';
import { savePlan, listPlans, getPlan, deletePlan, recordIssues } from '../src/lib/storage.js';

// Minimal in-memory stand-in for @forge/kvs.
function fakeStore() {
  const data = new Map();
  return {
    data,
    async set(k, v) { data.set(k, JSON.parse(JSON.stringify(v))); },
    async get(k) { return data.get(k); },
    async delete(k) { data.delete(k); },
    query() {
      let prefix = '';
      const q = {
        where(_f, cond) { prefix = cond.value !== undefined ? cond.value : (cond.values && cond.values[0]); return q; },
        limit() { return q; },
        async getMany() {
          return { results: [...data.entries()].filter(([k]) => k.startsWith(prefix)).map(([key, value]) => ({ key, value })) };
        },
      };
      return q;
    },
  };
}

const plan = {
  goal: 'Learn to run a 10k',
  realityCheck: { verdict: 'actionable', summary: 'Twelve weeks is enough for a beginner.' },
  shortTerm: [{ id: 'S1', title: 'Get shoes', durationDays: 3 }],
  longTerm: [{ id: 'L1', title: 'Run 10k', durationDays: 84, supportedBy: ['S1'] }],
};

test('saves, lists, reads, and deletes a plan for one user', async () => {
  const store = fakeStore();
  const saved = await savePlan('acc-1', plan, store);
  assert.equal(saved.saved, true);
  const list = await listPlans('acc-1', store);
  assert.equal(list.length, 1);
  assert.equal(list[0].goal, 'Learn to run a 10k');
  assert.equal(list[0].issuesCreated, false);
  const rec = await getPlan('acc-1', saved.planId, store);
  assert.equal(rec.validation.firstStep, 'S1');
  assert.equal(await deletePlan('acc-1', saved.planId, store), true);
  assert.equal(await getPlan('acc-1', saved.planId, store), null);
});

test('one user cannot read another user\'s plan', async () => {
  const store = fakeStore();
  const saved = await savePlan('acc-1', plan, store);
  assert.equal(await getPlan('acc-2', saved.planId, store), null);
  assert.deepEqual(await listPlans('acc-2', store), []);
});

test('an invalid plan is not saved', async () => {
  const store = fakeStore();
  const out = await savePlan('acc-1', { ...plan, shortTerm: [{ id: 'S1', title: 'Big', durationDays: 90 }] }, store);
  assert.equal(out.saved, false);
  assert.equal(store.data.size, 0);
});

test('missing account id is refused; odd plan ids are ignored', async () => {
  const store = fakeStore();
  await assert.rejects(() => savePlan('', plan, store));
  assert.equal(await getPlan('acc-1', '../../x', store), null);
  assert.equal(await deletePlan('acc-1', 'a#b', store), false);
});

test('recordIssues marks the plan as having issues', async () => {
  const store = fakeStore();
  const saved = await savePlan('acc-1', plan, store);
  await recordIssues('acc-1', saved.planId, { projectKey: 'ABC', created: [{ planItem: 'S1', key: 'ABC-1' }] }, store);
  assert.equal((await listPlans('acc-1', store))[0].issuesCreated, true);
});
