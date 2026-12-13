import test from 'node:test';
import assert from 'node:assert/strict';
import { blocksLink, createIssuesForPlan, isValidProjectKey, pickIssueType, buildDescription } from '../src/lib/jira.js';
import { validatePlan, normalizePlan } from '../src/lib/validate.js';

const planInput = {
  goal: 'Launch a marketing campaign',
  realityCheck: { verdict: 'actionable', summary: 'Possible with a small budget and 3 months.' },
  shortTerm: [
    { id: 'S1', title: 'Define audience', durationDays: 5 },
    { id: 'S2', title: 'Draft messaging', durationDays: 10, dependsOn: ['S1'] },
  ],
  longTerm: [{ id: 'L1', title: 'Run the campaign for 8 weeks', durationDays: 56, supportedBy: ['S2'] }],
};

function makeRecord() {
  const validation = validatePlan(planInput);
  assert.equal(validation.valid, true);
  return { plan: normalizePlan(planInput), validation, goal: planInput.goal, issues: null };
}

function fakeJira({ failIssueNumber, failLabels = false } = {}) {
  const calls = [];
  let n = 0;
  const requestJira = async (path, init = {}) => {
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ path, method: init.method || 'GET', body });
    const res = (ok, status, json) => ({ ok, status, json: async () => json, text: async () => JSON.stringify(json) });
    if (path.startsWith('/rest/api/3/project/')) {
      return res(true, 200, { issueTypes: [{ id: '1', name: 'Epic', subtask: false }, { id: '3', name: 'Task', subtask: false }, { id: '5', name: 'Sub-task', subtask: true }] });
    }
    if (path === '/rest/api/3/issue') {
      if (failLabels && body.fields.labels) return res(false, 400, {});
      n += 1;
      if (failIssueNumber === n) return res(false, 500, {});
      return res(true, 201, { id: String(1000 + n), key: `ABC-${n}` });
    }
    if (path === '/rest/api/3/issueLink') return res(true, 201, {});
    return res(false, 404, {});
  };
  return { requestJira, calls };
}

test('project key validation', () => {
  assert.equal(isValidProjectKey('ABC'), true);
  assert.equal(isValidProjectKey('abc'), false);
  assert.equal(isValidProjectKey('A'), false);
  assert.equal(isValidProjectKey('AB/../x'), false);
  assert.equal(isValidProjectKey(undefined), false);
});

test('pickIssueType prefers Task and never picks a sub-task', () => {
  assert.equal(pickIssueType({ issueTypes: [{ id: '5', name: 'Sub-task', subtask: true }, { id: '3', name: 'Task', subtask: false }] }).id, '3');
  assert.equal(pickIssueType({ issueTypes: [{ id: '5', name: 'Sub-task', subtask: true }] }), null);
});

test('creates issues in dependency order and links each to its prerequisites', async () => {
  const { requestJira, calls } = fakeJira();
  const out = await createIssuesForPlan({ record: makeRecord(), projectKey: 'ABC', requestJira });
  assert.equal(out.ok, true, JSON.stringify(out));
  assert.deepEqual(out.issues, [
    { planItem: 'S1', key: 'ABC-1' },
    { planItem: 'S2', key: 'ABC-2' },
    { planItem: 'L1', key: 'ABC-3' },
  ]);
  const issueCalls = calls.filter((c) => c.path === '/rest/api/3/issue');
  assert.deepEqual(issueCalls.map((c) => c.body.fields.summary), ['S1: Define audience', 'S2: Draft messaging', 'L1: Run the campaign for 8 weeks']);
  assert.equal(issueCalls[0].body.fields.issuetype.id, '3');
  assert.deepEqual(issueCalls[2].body.fields.labels, ['goal-sequencer', 'long-term']);
  // L1 is supported by S2 only; S2 depends on S1.
  assert.deepEqual(out.links, [
    { blocked: 'ABC-2', blockedBy: 'ABC-1' },
    { blocked: 'ABC-3', blockedBy: 'ABC-2' },
  ]);
  const link = calls.find((c) => c.path === '/rest/api/3/issueLink');
  // ABC-2 (S2) depends on ABC-1 (S1): S1 blocks S2. The blocker is sent as inwardIssue.
  const linkCalls = calls.filter((c) => c.path === '/rest/api/3/issueLink');
  assert.deepEqual(linkCalls.map((c) => c.body), [
    { type: { name: 'Blocks' }, inwardIssue: { key: 'ABC-1' }, outwardIssue: { key: 'ABC-2' } },
    { type: { name: 'Blocks' }, inwardIssue: { key: 'ABC-2' }, outwardIssue: { key: 'ABC-3' } },
  ]);
});

test('retries without labels when Jira rejects them', async () => {
  const { requestJira } = fakeJira({ failLabels: true });
  const out = await createIssuesForPlan({ record: makeRecord(), projectKey: 'ABC', requestJira });
  assert.equal(out.ok, true);
  assert.equal(out.issues.length, 3);
});

test('stops at the first failed issue so later steps are not created without prerequisites', async () => {
  const { requestJira } = fakeJira({ failIssueNumber: 2 });
  const out = await createIssuesForPlan({ record: makeRecord(), projectKey: 'ABC', requestJira });
  assert.equal(out.ok, false);
  assert.deepEqual(out.issues, [{ planItem: 'S1', key: 'ABC-1' }]);
  assert.match(out.errors[0], /S2/);
});

test('refuses a bad project key and a plan that already has issues', async () => {
  const { requestJira, calls } = fakeJira();
  const bad = await createIssuesForPlan({ record: makeRecord(), projectKey: 'x/y', requestJira });
  assert.equal(bad.ok, false);
  const rec = makeRecord();
  rec.issues = { projectKey: 'ABC', created: [] };
  const again = await createIssuesForPlan({ record: rec, projectKey: 'ABC', requestJira });
  assert.equal(again.ok, false);
  assert.equal(calls.length, 0);
});

test('reports an unreadable project', async () => {
  const requestJira = async () => ({ ok: false, status: 404, json: async () => ({}) });
  const out = await createIssuesForPlan({ record: makeRecord(), projectKey: 'ZZZ', requestJira });
  assert.equal(out.ok, false);
  assert.match(out.error, /404/);
});

test('description mentions phase, schedule and prerequisites', () => {
  const rec = makeRecord();
  const step = rec.validation.steps[1];
  const text = JSON.stringify(buildDescription(rec.plan, step));
  assert.match(text, /Short-term action/);
  assert.match(text, /day 5 to day 15/);
  assert.match(text, /Needs first: S1/);
});

test('Blocks link direction: the prerequisite blocks the dependent step', async () => {
  // S7 needs S5 and S6; L1 needs S7. Each link must read "S7 is blocked by S5, S6" and "S7 blocks L1".
  const plan = {
    goal: 'Launch a small online course',
    realityCheck: { verdict: 'actionable', summary: 'Fits in six weeks.' },
    shortTerm: [
      { id: 'S5', title: 'Edit course videos', durationDays: 4 },
      { id: 'S6', title: 'Set up course landing page', durationDays: 3 },
      { id: 'S7', title: 'Upload content and test', durationDays: 2, dependsOn: ['S5', 'S6'] },
    ],
    longTerm: [{ id: 'L1', title: 'Complete course launch', durationDays: 40, supportedBy: ['S7'] }],
  };
  const validation = validatePlan(plan);
  assert.equal(validation.valid, true, JSON.stringify(validation.errors));
  const { requestJira, calls } = fakeJira();
  const out = await createIssuesForPlan({ record: { plan: normalizePlan(plan), validation, issues: null }, projectKey: 'CL', requestJira });
  assert.equal(out.ok, true, JSON.stringify(out));
  const key = Object.fromEntries(out.issues.map((i) => [i.planItem, i.key]));
  const sent = calls.filter((c) => c.path === '/rest/api/3/issueLink').map((c) => `${c.body.inwardIssue.key} blocks ${c.body.outwardIssue.key}`);
  assert.deepEqual(sent.sort(), [`${key.S5} blocks ${key.S7}`, `${key.S6} blocks ${key.S7}`, `${key.S7} blocks ${key.L1}`].sort());
  assert.deepEqual(blocksLink('CL-5', 'CL-7'), { type: { name: 'Blocks' }, inwardIssue: { key: 'CL-5' }, outwardIssue: { key: 'CL-7' } });
});
