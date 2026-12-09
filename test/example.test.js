import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { validatePlan } from '../src/lib/validate.js';

test('docs/example-plan.json is a valid plan', () => {
  const text = fs.readFileSync(new URL('../docs/example-plan.json', import.meta.url), 'utf8');
  const r = validatePlan(text);
  assert.equal(r.valid, true, JSON.stringify(r.errors));
  assert.deepEqual(r.order, ['S1', 'S2', 'S3', 'S4', 'L1', 'L2']);
  assert.equal(r.firstStep, 'S1');
});
