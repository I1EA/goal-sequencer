import Resolver from '@forge/resolver';
import api, { assumeTrustedRoute } from '@forge/api';
import { validatePlan, summarize } from './lib/validate.js';
import { savePlan, listPlans, getPlan, deletePlan } from './lib/storage.js';
import { accountIdOf, createIssues } from './actions.js';
import { listProjects } from './lib/projects.js';

// Rovo agent actions. Each one is a function referenced from manifest.yml.
export { validatePlanAction, savePlanAction, createIssuesAction } from './actions.js';

/* ------------------------------------------------------------------ */
/* Resolver for the Custom UI global page                              */
/* ------------------------------------------------------------------ */

const resolver = new Resolver();

resolver.define('listPlans', async ({ context }) => listPlans(accountIdOf(context)));

resolver.define('getPlan', async ({ payload, context }) => getPlan(accountIdOf(context), payload.planId));

resolver.define('deletePlan', async ({ payload, context }) => ({ ok: await deletePlan(accountIdOf(context), payload.planId) }));

resolver.define('validatePlan', async ({ payload }) => {
  const result = validatePlan(payload.planJson);
  return { ...result, summary: summarize(result) };
});

resolver.define('importPlan', async ({ payload, context }) => {
  const out = await savePlan(accountIdOf(context), payload.planJson);
  return out.saved ? { saved: true, planId: out.planId, warnings: out.validation.warnings } : { saved: false, errors: out.validation.errors };
});

resolver.define('listProjects', async () => {
  // Paths are fixed strings, so assumeTrustedRoute is safe here.
  const client = (caller) => (path) => caller.requestJira(assumeTrustedRoute(path));
  const out = await listProjects({ asUser: client(api.asUser()), asApp: client(api.asApp()) });
  console.log(`listProjects: ${out.projects.length} project(s) via ${out.source || 'none'}; ${(out.notes || []).join('; ')}`);
  return { projects: out.projects, source: out.source, ...(out.error ? { error: out.error } : {}) };
});

resolver.define('createIssues', async ({ payload, context }) =>
  createIssues(accountIdOf(context), payload.planId, payload.projectKey)
);

export const handler = resolver.getDefinitions();
