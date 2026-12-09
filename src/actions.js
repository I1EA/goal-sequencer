import api, { assumeTrustedRoute } from '@forge/api';
import { validatePlan, summarize } from './lib/validate.js';
import { savePlan, getPlan, recordIssues } from './lib/storage.js';
import { createIssuesForPlan } from './lib/jira.js';

export function accountIdOf(context) {
  return context && (context.accountId || (context.principal && context.principal.accountId));
}

/* ------------------------------------------------------------------ */
/* Rovo agent actions (the agent passes plain string inputs)           */
/* ------------------------------------------------------------------ */

export async function validatePlanAction(payload) {
  const result = validatePlan(payload && payload.planJson);
  return { ...result, summary: summarize(result) };
}

export async function savePlanAction(payload, context) {
  const accountId = accountIdOf(context);
  if (!accountId) return { saved: false, message: 'Could not tell which user is asking, so nothing was saved.' };
  const out = await savePlan(accountId, payload && payload.planJson);
  if (!out.saved) {
    return { saved: false, errors: out.validation.errors, message: `Not saved. ${summarize(out.validation)}` };
  }
  return {
    saved: true,
    planId: out.planId,
    message: 'Saved. The plan is on the Goal Sequencer page under Apps in the Jira top navigation.',
    warnings: out.validation.warnings,
  };
}

export async function createIssuesAction(payload, context) {
  const accountId = accountIdOf(context);
  if (!accountId) return { ok: false, message: 'Could not tell which user is asking, so no issues were created.' };
  return createIssues(accountId, payload && payload.planId, payload && payload.projectKey);
}

/* ------------------------------------------------------------------ */
/* Shared by the agent actions and the UI resolver                     */
/* ------------------------------------------------------------------ */

export async function createIssues(accountId, planId, projectKey) {
  const record = await getPlan(accountId, planId);
  if (!record) return { ok: false, error: 'That plan was not found.' };
  // Paths here are built by lib/jira.js from fixed strings and a project key that was checked against /^[A-Z][A-Z0-9_]{1,9}$/.
  const requestJira = (path, init) => api.asUser().requestJira(assumeTrustedRoute(path), init);
  const result = await createIssuesForPlan({ record, projectKey, requestJira });
  if (result.issues && result.issues.length > 0 && !record.issues) {
    // Record partial runs too, so a retry cannot create duplicates.
    await recordIssues(accountId, planId, { projectKey, created: result.issues, links: result.links, partial: !result.ok });
  }
  return result;
}

