import { kvs, WhereConditions } from '@forge/kvs';
import { validatePlan, normalizePlan } from './validate.js';

// Plans are stored per user: key = plan#<accountId>#<planId>.
// The account id always comes from the Forge context, never from agent or UI input.

const MAX_PLANS_LISTED = 50;

const keyFor = (accountId, planId) => `plan#${accountId}#${planId}`;

function newPlanId() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

function requireAccount(accountId) {
  if (typeof accountId !== 'string' || accountId.length === 0) {
    throw new Error('No signed-in user was found in the request context.');
  }
}

export async function savePlan(accountId, planInput, store = kvs) {
  requireAccount(accountId);
  const validation = validatePlan(planInput);
  if (!validation.valid) return { saved: false, validation };
  const plan = normalizePlan(planInput);
  const id = newPlanId();
  const record = {
    id,
    createdAt: new Date().toISOString(),
    goal: plan.goal,
    plan,
    validation,
    issues: null,
  };
  await store.set(keyFor(accountId, id), record);
  return { saved: true, planId: id, validation, record };
}

export async function listPlans(accountId, store = kvs) {
  requireAccount(accountId);
  const { results } = await store
    .query()
    .where('key', WhereConditions.beginsWith(`plan#${accountId}#`))
    .limit(MAX_PLANS_LISTED)
    .getMany();
  return results
    .map((r) => r.value)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .map((r) => ({
      id: r.id,
      goal: r.goal,
      createdAt: r.createdAt,
      verdict: r.plan.realityCheck.verdict,
      steps: r.validation.steps.length,
      totalDays: r.validation.totalDays,
      issuesCreated: Boolean(r.issues),
    }));
}

export async function getPlan(accountId, planId, store = kvs) {
  requireAccount(accountId);
  if (typeof planId !== 'string' || !/^[a-z0-9]{6,40}$/.test(planId)) return null;
  const record = await store.get(keyFor(accountId, planId));
  return record || null;
}

export async function deletePlan(accountId, planId, store = kvs) {
  requireAccount(accountId);
  if (typeof planId !== 'string' || !/^[a-z0-9]{6,40}$/.test(planId)) return false;
  await store.delete(keyFor(accountId, planId));
  return true;
}

export async function recordIssues(accountId, planId, issues, store = kvs) {
  const record = await getPlan(accountId, planId, store);
  if (!record) return null;
  record.issues = issues;
  await store.set(keyFor(accountId, planId), record);
  return record;
}
