// Creates Jira issues for a validated plan, in dependency order, and links them
// so that each issue "is blocked by" the issues it depends on.
// The Jira client is injected so this file can be tested without Forge.

const PROJECT_KEY = /^[A-Z][A-Z0-9_]{1,9}$/;

export function isValidProjectKey(key) {
  return typeof key === 'string' && PROJECT_KEY.test(key);
}

function adfParagraph(text) {
  return { type: 'paragraph', content: [{ type: 'text', text }] };
}

export function buildDescription(plan, step) {
  const phase = step.type === 'short' ? 'Short-term action' : 'Long-term milestone';
  const paragraphs = [
    adfParagraph(`${phase} from the Goal Sequencer plan for: ${plan.goal}`),
    adfParagraph(`Planned: day ${step.startDay} to day ${step.endDay} (${step.durationDays} days). Step ${step.position} in dependency order.`),
  ];
  if (step.description) paragraphs.push(adfParagraph(step.description));
  if (step.dependsOn.length > 0) paragraphs.push(adfParagraph(`Needs first: ${step.dependsOn.join(', ')}`));
  return { type: 'doc', version: 1, content: paragraphs };
}

export function pickIssueType(project, preferred = 'Task') {
  const types = (project.issueTypes || []).filter((t) => !t.subtask);
  const match = types.find((t) => t.name.toLowerCase() === preferred.toLowerCase());
  return (match || types[0] || null);
}

/**
 * Body for a Jira "Blocks" link saying that `blockerKey` blocks `blockedKey`.
 * Verified on Jira Cloud: the issue named as inwardIssue in the POST shows
 * "blocks <outwardIssue>", and the outwardIssue shows "is blocked by <inwardIssue>".
 * So the blocker goes in inwardIssue and the blocked issue in outwardIssue.
 */
export function blocksLink(blockerKey, blockedKey) {
  return {
    type: { name: 'Blocks' },
    inwardIssue: { key: blockerKey },
    outwardIssue: { key: blockedKey },
  };
}

/**
 * @param {object} args
 * @param {object} args.record     stored plan record ({ plan, validation, goal })
 * @param {string} args.projectKey
 * @param {(path: string, init?: object) => Promise<{ ok: boolean, status: number, json: () => Promise<any>, text: () => Promise<string> }>} args.requestJira
 */
export async function createIssuesForPlan({ record, projectKey, requestJira }) {
  if (!isValidProjectKey(projectKey)) {
    return { ok: false, error: 'Project key must look like "ABC": capital letters, digits or underscores.' };
  }
  if (record.issues) {
    return { ok: false, error: 'Issues were already created for this plan. They are listed on the plan page.', issues: record.issues };
  }

  const projRes = await requestJira(`/rest/api/3/project/${encodeURIComponent(projectKey)}`);
  if (!projRes.ok) {
    return { ok: false, error: `Could not read project ${projectKey} (HTTP ${projRes.status}). Check that it exists and that you can create issues in it.` };
  }
  const project = await projRes.json();
  const issueType = pickIssueType(project);
  if (!issueType) return { ok: false, error: `Project ${projectKey} has no usable issue type.` };

  const { plan, validation } = record;
  const created = {}; // plan item id -> { key, id }
  const links = [];
  const errors = [];

  for (const step of validation.steps) {
    const baseFields = {
      project: { key: projectKey },
      issuetype: { id: issueType.id },
      summary: `${step.id}: ${step.title}`.slice(0, 250),
      description: buildDescription(plan, step),
    };
    const labels = ['goal-sequencer', step.type === 'short' ? 'short-term' : 'long-term'];

    let res = await requestJira('/rest/api/3/issue', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ fields: { ...baseFields, labels } }),
    });
    if (!res.ok && res.status === 400) {
      // Labels may not be on the project's create screen. Retry without them.
      res = await requestJira('/rest/api/3/issue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ fields: baseFields }),
      });
    }
    if (!res.ok) {
      errors.push(`Could not create ${step.id} (HTTP ${res.status}). Stopped here so that later steps are not created without their prerequisites.`);
      break;
    }
    const body = await res.json();
    created[step.id] = { key: body.key, id: body.id };

    for (const dep of step.dependsOn) {
      const prerequisite = created[dep];
      if (!prerequisite) continue;
      const linkRes = await requestJira('/rest/api/3/issueLink', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(blocksLink(prerequisite.key, body.key)),
      });
      if (linkRes.ok) links.push({ blocked: body.key, blockedBy: prerequisite.key });
      else errors.push(`Created ${body.key} but could not link it to ${prerequisite.key} (HTTP ${linkRes.status}).`);
    }
  }

  const issues = Object.entries(created).map(([planId, v]) => ({ planItem: planId, key: v.key }));
  return { ok: errors.length === 0, issues, links, errors, projectKey };
}
