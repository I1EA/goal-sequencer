import test from 'node:test';
import assert from 'node:assert/strict';
import { listProjects, projectsFromBody } from '../src/lib/projects.js';

const CL = { key: 'CL', name: 'Course Launch', projectTypeKey: 'software', style: 'next-gen' };
const reply = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

// Fake Jira client: routes by path prefix.
function client(routes) {
  return async (path) => {
    for (const [prefix, handler] of Object.entries(routes)) {
      if (path.startsWith(prefix)) return typeof handler === 'function' ? handler(path) : handler;
    }
    throw new Error(`unexpected path ${path}`);
  };
}

test('reads the paginated search shape and the plain array shape', () => {
  assert.deepEqual(projectsFromBody({ values: [CL] }), [{ key: 'CL', name: 'Course Launch' }]);
  assert.deepEqual(projectsFromBody([CL]), [{ key: 'CL', name: 'Course Launch' }]);
  assert.deepEqual(projectsFromBody({}), []);
});

test('uses the user result when it lists projects', async () => {
  const out = await listProjects({
    asUser: client({ '/rest/api/3/project/search': reply(200, { values: [CL], isLast: true }) }),
    asApp: async () => { throw new Error('should not be called'); },
  });
  assert.equal(out.source, 'asUser');
  assert.deepEqual(out.projects, [{ key: 'CL', name: 'Course Launch' }]);
});

test('falls back to the app when the user call throws', async () => {
  const out = await listProjects({
    asUser: async () => { throw new Error('AUTH_TYPE_UNAVAILABLE'); },
    asApp: client({ '/rest/api/3/project/search': reply(200, { values: [CL], isLast: true }) }),
  });
  assert.equal(out.source, 'asApp');
  assert.equal(out.projects[0].key, 'CL');
});

test('falls back to the app when the user call returns an empty list', async () => {
  const out = await listProjects({
    asUser: client({ '/rest/api/3/project/search': reply(200, { values: [], isLast: true }), '/rest/api/3/project': reply(200, []) }),
    asApp: client({ '/rest/api/3/project/search': reply(200, { values: [CL], isLast: true }) }),
  });
  assert.equal(out.source, 'asApp');
  assert.equal(out.projects[0].key, 'CL');
});

test('falls back to /rest/api/3/project when search fails', async () => {
  const out = await listProjects({
    asUser: client({ '/rest/api/3/project/search': reply(401, { errorMessages: ['x'] }), '/rest/api/3/project': reply(200, [CL]) }),
    asApp: async () => { throw new Error('should not be called'); },
  });
  assert.equal(out.source, 'asUser');
  assert.equal(out.projects[0].key, 'CL');
});

test('follows pagination', async () => {
  const out = await listProjects({
    asUser: client({
      '/rest/api/3/project/search': (path) => path.includes('startAt=0')
        ? reply(200, { values: [{ key: 'AAA', name: 'A' }], isLast: false })
        : reply(200, { values: [CL], isLast: true }),
    }),
    asApp: async () => { throw new Error('should not be called'); },
  });
  assert.deepEqual(out.projects.map((p) => p.key), ['AAA', 'CL']);
});

test('reports an error when every attempt fails', async () => {
  const bad = client({ '/rest/api/3/project': reply(403, {}), '/rest/api/3/project/search': reply(403, {}) });
  const out = await listProjects({ asUser: bad, asApp: bad });
  assert.deepEqual(out.projects, []);
  assert.match(out.error, /HTTP 403/);
});
