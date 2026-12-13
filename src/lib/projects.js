// Lists the Jira projects for the "Create Jira issues" dropdown on the global page.
// The Jira clients are injected so this file can be tested without Forge.

const PAGE_SIZE = 50;
const MAX_PAGES = 20;

// Accepts both the paginated /project/search shape ({ values: [...] }) and the
// plain array returned by /rest/api/3/project.
export function projectsFromBody(body) {
  const list = Array.isArray(body) ? body : body && Array.isArray(body.values) ? body.values : [];
  return list
    .filter((p) => p && typeof p.key === 'string' && !p.archived && !p.deleted)
    .map((p) => ({ key: p.key, name: p.name || p.key }));
}

async function readJson(res) {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

async function searchProjects(requestJira, notes, who) {
  const projects = [];
  let startAt = 0;
  for (let page = 0; page < MAX_PAGES; page++) {
    const res = await requestJira(`/rest/api/3/project/search?startAt=${startAt}&maxResults=${PAGE_SIZE}&orderBy=name`);
    const body = await readJson(res);
    if (!res.ok) {
      notes.push(`${who} project/search HTTP ${res.status}`);
      return null;
    }
    const batch = projectsFromBody(body);
    projects.push(...batch);
    const got = body && Array.isArray(body.values) ? body.values.length : batch.length;
    if (!body || body.isLast !== false || got === 0) break;
    startAt += got;
  }
  notes.push(`${who} project/search HTTP 200, ${projects.length} project(s)`);
  return projects;
}

async function allProjects(requestJira, notes, who) {
  const res = await requestJira('/rest/api/3/project');
  const body = await readJson(res);
  if (!res.ok) {
    notes.push(`${who} /project HTTP ${res.status}`);
    return null;
  }
  const projects = projectsFromBody(body);
  notes.push(`${who} /project HTTP 200, ${projects.length} project(s)`);
  return projects;
}

async function attempt(label, requestJira, notes) {
  try {
    const found = await searchProjects(requestJira, notes, label);
    if (found && found.length > 0) return found;
  } catch (e) {
    notes.push(`${label} project/search failed: ${e && e.message ? e.message : e}`);
  }
  try {
    const found = await allProjects(requestJira, notes, label);
    if (found && found.length > 0) return found;
  } catch (e) {
    notes.push(`${label} /project failed: ${e && e.message ? e.message : e}`);
  }
  return null;
}

/**
 * Returns { projects: [{ key, name }], source } or { projects: [], error }.
 * Tries the current user first; if that fails or finds nothing, tries the app,
 * because on the Custom UI global page the user-context call can fail or come
 * back empty even when the same user can use the project through Rovo.
 */
export async function listProjects({ asUser, asApp }) {
  const notes = [];
  const byUser = await attempt('asUser', asUser, notes);
  if (byUser) return { projects: byUser, source: 'asUser', notes };
  const byApp = await attempt('asApp', asApp, notes);
  if (byApp) return { projects: byApp, source: 'asApp', notes };
  const failed = notes.some((n) => /HTTP [45]\d\d|failed/.test(n));
  return failed
    ? { projects: [], error: `Could not list Jira projects (${notes.join('; ')}).`, notes }
    : { projects: [], notes };
}
