import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePlan, normalizePlan, topologicalOrder, summarize } from '../src/lib/validate.js';

const base = () => ({
  goal: 'Save $10,000 in a year',
  realityCheck: { verdict: 'actionable', summary: 'About $834 a month. Possible if income covers it.' },
  shortTerm: [
    { id: 'S1', title: 'List income and fixed costs', durationDays: 3 },
    { id: 'S2', title: 'Open a separate savings account', durationDays: 7, dependsOn: ['S1'] },
    { id: 'S3', title: 'Set up automatic monthly transfer', durationDays: 5, dependsOn: ['S2'] },
  ],
  longTerm: [
    { id: 'L1', title: 'Reach $5,000 saved', durationDays: 180, supportedBy: ['S3'] },
    { id: 'L2', title: 'Reach $10,000 saved', durationDays: 180, supportedBy: ['S3'], dependsOn: ['L1'] },
  ],
});

const codes = (r) => r.errors.map((e) => e.code);

test('a valid plan is accepted and ordered by dependency', () => {
  const r = validatePlan(base());
  assert.equal(r.valid, true, JSON.stringify(r.errors));
  assert.deepEqual(r.order, ['S1', 'S2', 'S3', 'L1', 'L2']);
  assert.equal(r.firstStep, 'S1');
  assert.equal(r.steps[0].startDay, 0);
  assert.equal(r.steps[2].endDay, 15);
  assert.equal(r.steps[4].endDay, 15 + 180 + 180);
  assert.equal(r.totalDays, 375);
});

test('accepts the plan as a JSON string', () => {
  assert.equal(validatePlan(JSON.stringify(base())).valid, true);
});

test('reordering the input does not break the dependency order', () => {
  const p = base();
  p.shortTerm.reverse();
  const r = validatePlan(p);
  assert.equal(r.valid, true);
  assert.deepEqual(r.order, ['S1', 'S2', 'S3', 'L1', 'L2']);
});

test('invalid JSON is reported, not thrown', () => {
  const r = validatePlan('{nope');
  assert.equal(r.valid, false);
  assert.deepEqual(codes(r), ['BAD_JSON']);
});

test('non-object input is rejected', () => {
  assert.deepEqual(codes(validatePlan('[]')), ['BAD_PLAN']);
  assert.deepEqual(codes(validatePlan(null)), ['BAD_PLAN']);
});

test('short-term item over 30 days is rejected', () => {
  const p = base();
  p.shortTerm[0].durationDays = 31;
  assert.ok(codes(validatePlan(p)).includes('SHORT_TERM_TOO_LONG'));
});

test('short-term item of exactly 30 days is accepted', () => {
  const p = base();
  p.shortTerm[0].durationDays = 30;
  assert.equal(validatePlan(p).valid, true);
});

test('long-term item of 30 days or less is rejected', () => {
  const p = base();
  p.longTerm[0].durationDays = 30;
  assert.ok(codes(validatePlan(p)).includes('LONG_TERM_TOO_SHORT'));
});

test('long-term item without supporting short-term items is rejected', () => {
  const p = base();
  p.longTerm[0].supportedBy = [];
  assert.ok(codes(validatePlan(p)).includes('UNSUPPORTED_LONG_TERM'));
  delete p.longTerm[0].supportedBy;
  assert.ok(codes(validatePlan(p)).includes('UNSUPPORTED_LONG_TERM'));
});

test('long-term item supported by a long-term id or unknown id is rejected', () => {
  const p = base();
  p.longTerm[1].supportedBy = ['L1'];
  assert.ok(codes(validatePlan(p)).includes('SUPPORT_NOT_SHORT_TERM'));
  p.longTerm[1].supportedBy = ['S99'];
  assert.ok(codes(validatePlan(p)).includes('UNKNOWN_SUPPORT'));
});

test('unknown, self and duplicate ids are rejected', () => {
  let p = base();
  p.shortTerm[1].dependsOn = ['S77'];
  assert.ok(codes(validatePlan(p)).includes('UNKNOWN_DEPENDENCY'));
  p = base();
  p.shortTerm[1].dependsOn = ['S2'];
  assert.ok(codes(validatePlan(p)).includes('SELF_DEPENDENCY'));
  p = base();
  p.shortTerm[1].id = 'S1';
  assert.ok(codes(validatePlan(p)).includes('DUPLICATE_ID'));
});

test('a short-term item cannot depend on a long-term item', () => {
  const p = base();
  p.shortTerm[0].dependsOn = ['L1'];
  assert.ok(codes(validatePlan(p)).includes('SHORT_DEPENDS_ON_LONG'));
});

test('a dependency cycle is detected', () => {
  const p = base();
  p.shortTerm[0].dependsOn = ['S3'];
  const r = validatePlan(p);
  assert.equal(r.valid, false);
  assert.ok(codes(r).includes('CYCLE'));
});

test('a cycle through a long-term milestone is detected', () => {
  const p = base();
  p.longTerm[0].dependsOn = ['L2'];
  assert.ok(codes(validatePlan(p)).includes('CYCLE'));
});

test('a missing reality check or bad verdict is rejected', () => {
  let p = base();
  delete p.realityCheck;
  assert.ok(codes(validatePlan(p)).includes('MISSING_REALITY_CHECK'));
  p = base();
  p.realityCheck.verdict = 'maybe';
  assert.ok(codes(validatePlan(p)).includes('BAD_VERDICT'));
  p = base();
  p.realityCheck.summary = '  ';
  assert.ok(codes(validatePlan(p)).includes('MISSING_REALITY_SUMMARY'));
});

test('missing goal, no short-term items, bad durations and bad ids are rejected', () => {
  let p = base();
  p.goal = '';
  assert.ok(codes(validatePlan(p)).includes('MISSING_GOAL'));
  p = base();
  p.shortTerm = [];
  p.longTerm = [];
  assert.ok(codes(validatePlan(p)).includes('NO_SHORT_TERM'));
  p = base();
  p.shortTerm[0].durationDays = 2.5;
  assert.ok(codes(validatePlan(p)).includes('BAD_DURATION'));
  p = base();
  p.shortTerm[0].id = '1 bad id';
  assert.ok(codes(validatePlan(p)).includes('BAD_ID'));
});

test('a plan with no long-term items is valid with a warning', () => {
  const p = base();
  p.longTerm = [];
  const r = validatePlan(p);
  assert.equal(r.valid, true);
  assert.ok(r.warnings.some((w) => w.code === 'NO_LONG_TERM'));
});

test('warns when a dependency chain runs past day 30 and when an item is orphaned', () => {
  const p = base();
  p.shortTerm[0].durationDays = 20;
  p.shortTerm[1].durationDays = 15;
  p.shortTerm.push({ id: 'S4', title: 'Unrelated side task', durationDays: 2 });
  const r = validatePlan(p);
  assert.equal(r.valid, true, JSON.stringify(r.errors));
  assert.ok(r.warnings.some((w) => w.code === 'SHORT_TERM_CHAIN_PAST_30'));
  assert.ok(r.warnings.some((w) => w.code === 'ORPHAN_SHORT_TERM' && w.path === 'S4'));
});

test('a dream verdict is valid but warns', () => {
  const p = base();
  p.realityCheck.verdict = 'dream';
  const r = validatePlan(p);
  assert.equal(r.valid, true);
  assert.ok(r.warnings.some((w) => w.code === 'DREAM_VERDICT'));
});

test('too many items are rejected', () => {
  const p = base();
  p.shortTerm = Array.from({ length: 41 }, (_, i) => ({ id: `S${i}`, title: 't', durationDays: 1 }));
  p.longTerm = [];
  assert.ok(codes(validatePlan(p)).includes('TOO_MANY_ITEMS'));
});

test('normalizePlan trims and defaults fields', () => {
  const n = normalizePlan({ ...base(), goal: '  Save money  ' });
  assert.equal(n.goal, 'Save money');
  assert.deepEqual(n.shortTerm[0].dependsOn, []);
  assert.equal(n.shortTerm[0].description, '');
  assert.deepEqual(n.longTerm[0].supportedBy, ['S3']);
});

test('topologicalOrder breaks ties by position and reports cycles', () => {
  const ok = topologicalOrder([
    { id: 'b', requires: [] },
    { id: 'a', requires: [] },
    { id: 'c', requires: ['a', 'b'] },
  ]);
  assert.deepEqual(ok.order, ['b', 'a', 'c']);
  const bad = topologicalOrder([
    { id: 'a', requires: ['b'] },
    { id: 'b', requires: ['a'] },
  ]);
  assert.deepEqual(bad.cycle.sort(), ['a', 'b']);
});

test('summarize lists steps in order, or the errors', () => {
  assert.match(summarize(validatePlan(base())), /1\. \[Short-term\] S1/);
  const p = base();
  p.shortTerm[0].durationDays = 99;
  assert.match(summarize(validatePlan(p)), /NOT valid/);
});
