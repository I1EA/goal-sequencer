import { invoke, rovo } from '@forge/bridge';

export const listPlans = () => invoke('listPlans');
export const getPlan = (planId) => invoke('getPlan', { planId });
export const deletePlan = (planId) => invoke('deletePlan', { planId });
export const importPlan = (planJson) => invoke('importPlan', { planJson });
export const listProjects = () => invoke('listProjects');
export const createIssues = (planId, projectKey) => invoke('createIssues', { planId, projectKey });

export async function planWithRovo(goal) {
  const enabled = await rovo.isEnabled();
  if (!enabled) return { ok: false, reason: 'Rovo is not enabled on this site.' };
  await rovo.open({
    type: 'forge',
    agentName: 'Goal Sequencer',
    agentKey: 'goal-sequencer-agent',
    prompt: `Plan this goal: ${goal}`,
  });
  return { ok: true };
}
