// Pure validation and ordering logic for a Goal Sequencer plan.
// No Forge imports here so it can be unit tested with plain Node.

export const SHORT_TERM_MAX_DAYS = 30;
export const MAX_ITEMS = 40;
export const MAX_LONG_TERM_DAYS = 3650;
export const VERDICTS = ['actionable', 'stretch', 'dream'];

const ID_PATTERN = /^[A-Za-z][A-Za-z0-9_-]{0,19}$/;

/**
 * Plan shape:
 * {
 *   goal: string,
 *   realityCheck: { verdict: 'actionable' | 'stretch' | 'dream', summary: string },
 *   shortTerm: [{ id, title, description?, durationDays (1..30), dependsOn?: [shortTermId] }],
 *   longTerm:  [{ id, title, description?, durationDays (>30), supportedBy: [shortTermId, ...],
 *                 dependsOn?: [anyId] }]
 * }
 */

function err(code, path, message) {
  return { code, path, message };
}

function isNonEmptyString(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

function parseInput(input) {
  if (typeof input !== 'string') return { plan: input };
  try {
    return { plan: JSON.parse(input) };
  } catch (e) {
    return { parseError: `planJson is not valid JSON: ${e.message}` };
  }
}

function asIdList(value, path, errors) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    errors.push(err('BAD_ID_LIST', path, `${path} must be an array of ids.`));
    return [];
  }
  const out = [];
  for (const v of value) {
    if (typeof v !== 'string') {
      errors.push(err('BAD_ID_LIST', path, `${path} must contain only string ids.`));
      continue;
    }
    if (!out.includes(v)) out.push(v);
  }
  return out;
}

function checkItem(item, kind, index, errors) {
  const path = `${kind}[${index}]`;
  if (item === null || typeof item !== 'object' || Array.isArray(item)) {
    errors.push(err('BAD_ITEM', path, `${path} must be an object.`));
    return null;
  }
  if (typeof item.id !== 'string' || !ID_PATTERN.test(item.id)) {
    errors.push(
      err('BAD_ID', `${path}.id`, `${path}.id must be 1-20 characters, start with a letter, and use only letters, digits, "-" or "_".`)
    );
    return null;
  }
  if (!isNonEmptyString(item.title)) {
    errors.push(err('MISSING_TITLE', `${path}.title`, `${item.id} needs a non-empty title.`));
  } else if (item.title.trim().length > 200) {
    errors.push(err('TITLE_TOO_LONG', `${path}.title`, `${item.id} title is longer than 200 characters.`));
  }
  if (item.description !== undefined && typeof item.description !== 'string') {
    errors.push(err('BAD_DESCRIPTION', `${path}.description`, `${item.id} description must be a string.`));
  }
  if (!Number.isInteger(item.durationDays) || item.durationDays < 1) {
    errors.push(
      err('BAD_DURATION', `${path}.durationDays`, `${item.id} durationDays must be a whole number of days, at least 1.`)
    );
  }
  return {
    id: item.id,
    title: typeof item.title === 'string' ? item.title.trim() : '',
    description: typeof item.description === 'string' ? item.description.trim() : '',
    durationDays: item.durationDays,
    dependsOn: asIdList(item.dependsOn, `${path}.dependsOn`, errors),
    supportedBy: kind === 'longTerm' ? asIdList(item.supportedBy, `${path}.supportedBy`, errors) : [],
    type: kind === 'shortTerm' ? 'short' : 'long',
  };
}

/** Stable topological sort (Kahn). Ties are broken by original position. Returns { order, cycle }. */
export function topologicalOrder(nodes) {
  const position = new Map(nodes.map((n, i) => [n.id, i]));
  const remaining = new Map(nodes.map((n) => [n.id, new Set(n.requires)]));
  const order = [];
  while (remaining.size > 0) {
    const ready = [...remaining.entries()]
      .filter(([, deps]) => deps.size === 0)
      .map(([id]) => id)
      .sort((a, b) => position.get(a) - position.get(b));
    if (ready.length === 0) return { order, cycle: [...remaining.keys()] };
    const next = ready[0];
    order.push(next);
    remaining.delete(next);
    for (const deps of remaining.values()) deps.delete(next);
  }
  return { order, cycle: null };
}

export function validatePlan(input) {
  const errors = [];
  const warnings = [];
  const parsed = parseInput(input);
  if (parsed.parseError) {
    return { valid: false, errors: [err('BAD_JSON', 'planJson', parsed.parseError)], warnings, order: [], steps: [] };
  }
  const plan = parsed.plan;
  if (plan === null || typeof plan !== 'object' || Array.isArray(plan)) {
    return { valid: false, errors: [err('BAD_PLAN', 'plan', 'The plan must be a JSON object.')], warnings, order: [], steps: [] };
  }

  if (!isNonEmptyString(plan.goal)) errors.push(err('MISSING_GOAL', 'goal', 'The plan needs a non-empty goal.'));

  const rc = plan.realityCheck;
  if (rc === null || typeof rc !== 'object' || Array.isArray(rc)) {
    errors.push(err('MISSING_REALITY_CHECK', 'realityCheck', 'The plan needs a realityCheck object with a verdict and summary.'));
  } else {
    if (!VERDICTS.includes(rc.verdict)) {
      errors.push(err('BAD_VERDICT', 'realityCheck.verdict', `realityCheck.verdict must be one of: ${VERDICTS.join(', ')}.`));
    }
    if (!isNonEmptyString(rc.summary)) {
      errors.push(err('MISSING_REALITY_SUMMARY', 'realityCheck.summary', 'realityCheck.summary must not be empty.'));
    }
    if (rc.verdict === 'dream') {
      warnings.push(err('DREAM_VERDICT', 'realityCheck.verdict', 'The Reality Check says the goal is a dream as stated. The plan should cover the closest actionable version of it.'));
    }
  }

  if (!Array.isArray(plan.shortTerm) || plan.shortTerm.length === 0) {
    errors.push(err('NO_SHORT_TERM', 'shortTerm', 'The plan needs at least one short-term action.'));
  }
  const longRaw = plan.longTerm === undefined ? [] : plan.longTerm;
  if (!Array.isArray(longRaw)) errors.push(err('BAD_LONG_TERM', 'longTerm', 'longTerm must be an array.'));

  const shortRaw = Array.isArray(plan.shortTerm) ? plan.shortTerm : [];
  const longList = Array.isArray(longRaw) ? longRaw : [];
  if (shortRaw.length + longList.length > MAX_ITEMS) {
    errors.push(err('TOO_MANY_ITEMS', 'plan', `A plan can have at most ${MAX_ITEMS} items in total.`));
  }

  const shorts = shortRaw.map((it, i) => checkItem(it, 'shortTerm', i, errors)).filter(Boolean);
  const longs = longList.map((it, i) => checkItem(it, 'longTerm', i, errors)).filter(Boolean);
  const all = [...shorts, ...longs];

  const byId = new Map();
  for (const it of all) {
    if (byId.has(it.id)) errors.push(err('DUPLICATE_ID', it.id, `The id ${it.id} is used more than once.`));
    else byId.set(it.id, it);
  }

  for (const s of shorts) {
    if (Number.isInteger(s.durationDays) && s.durationDays > SHORT_TERM_MAX_DAYS) {
      errors.push(err('SHORT_TERM_TOO_LONG', s.id, `${s.id} is short-term but takes ${s.durationDays} days. Short-term actions must be finishable in ${SHORT_TERM_MAX_DAYS} days or less. Split it, or move it to long-term.`));
    }
    for (const d of s.dependsOn) {
      if (d === s.id) errors.push(err('SELF_DEPENDENCY', s.id, `${s.id} depends on itself.`));
      else if (!byId.has(d)) errors.push(err('UNKNOWN_DEPENDENCY', s.id, `${s.id} depends on ${d}, which does not exist.`));
      else if (byId.get(d).type === 'long') {
        errors.push(err('SHORT_DEPENDS_ON_LONG', s.id, `${s.id} is short-term and cannot depend on long-term item ${d}. Short-term actions are the starting steps.`));
      }
    }
  }

  for (const l of longs) {
    if (Number.isInteger(l.durationDays)) {
      if (l.durationDays <= SHORT_TERM_MAX_DAYS) {
        errors.push(err('LONG_TERM_TOO_SHORT', l.id, `${l.id} is long-term but only takes ${l.durationDays} days. Anything of ${SHORT_TERM_MAX_DAYS} days or less belongs in short-term.`));
      } else if (l.durationDays > MAX_LONG_TERM_DAYS) {
        errors.push(err('LONG_TERM_TOO_LONG', l.id, `${l.id} is longer than ${MAX_LONG_TERM_DAYS} days.`));
      }
    }
    if (l.supportedBy.length === 0) {
      errors.push(err('UNSUPPORTED_LONG_TERM', l.id, `${l.id} is long-term and needs at least one short-term action in supportedBy.`));
    }
    for (const sid of l.supportedBy) {
      const target = byId.get(sid);
      if (!target) errors.push(err('UNKNOWN_SUPPORT', l.id, `${l.id} is supported by ${sid}, which does not exist.`));
      else if (target.type !== 'short') errors.push(err('SUPPORT_NOT_SHORT_TERM', l.id, `${l.id} is supported by ${sid}, which is not a short-term action.`));
    }
    for (const d of l.dependsOn) {
      if (d === l.id) errors.push(err('SELF_DEPENDENCY', l.id, `${l.id} depends on itself.`));
      else if (!byId.has(d)) errors.push(err('UNKNOWN_DEPENDENCY', l.id, `${l.id} depends on ${d}, which does not exist.`));
    }
  }

  // Everything below needs a clean graph.
  if (errors.length > 0) {
    return { valid: false, errors, warnings, order: [], steps: [] };
  }

  const nodes = all.map((it) => ({
    id: it.id,
    requires: [...new Set([...it.dependsOn, ...it.supportedBy])],
  }));
  const { order, cycle } = topologicalOrder(nodes);
  if (cycle) {
    errors.push(err('CYCLE', cycle.join(','), `These items depend on each other in a circle, so no order exists: ${cycle.join(', ')}.`));
    return { valid: false, errors, warnings, order: [], steps: [] };
  }

  // Schedule: an item starts when everything it requires has finished.
  const requires = new Map(nodes.map((n) => [n.id, n.requires]));
  const endDay = new Map();
  const steps = order.map((id, i) => {
    const it = byId.get(id);
    const req = requires.get(id);
    const startDay = req.reduce((m, r) => Math.max(m, endDay.get(r)), 0);
    endDay.set(id, startDay + it.durationDays);
    return {
      position: i + 1,
      id,
      type: it.type,
      title: it.title,
      description: it.description,
      durationDays: it.durationDays,
      dependsOn: req,
      startDay,
      endDay: startDay + it.durationDays,
    };
  });

  const lateShort = steps.filter((s) => s.type === 'short' && s.endDay > SHORT_TERM_MAX_DAYS);
  if (lateShort.length > 0) {
    warnings.push(err('SHORT_TERM_CHAIN_PAST_30', lateShort.map((s) => s.id).join(','), `The chain of dependencies pushes ${lateShort.map((s) => s.id).join(', ')} past day ${SHORT_TERM_MAX_DAYS}. Each item is 30 days or less, but the short-term phase as a whole runs longer.`));
  }

  if (longs.length === 0) {
    warnings.push(err('NO_LONG_TERM', 'longTerm', 'The plan has no long-term milestones. That is fine if the whole goal fits in 30 days.'));
  } else {
    const needed = new Set();
    const stack = longs.map((l) => l.id);
    while (stack.length) {
      const id = stack.pop();
      for (const r of requires.get(id)) {
        if (!needed.has(r)) {
          needed.add(r);
          stack.push(r);
        }
      }
    }
    const orphans = shorts.filter((s) => !needed.has(s.id)).map((s) => s.id);
    if (orphans.length > 0) {
      warnings.push(err('ORPHAN_SHORT_TERM', orphans.join(','), `${orphans.join(', ')} do not lead to any long-term milestone.`));
    }
  }

  return {
    valid: true,
    errors: [],
    warnings,
    order,
    firstStep: steps[0].id,
    totalDays: Math.max(...steps.map((s) => s.endDay)),
    steps,
  };
}

/** Returns the parsed, trimmed plan object (not the validation result). Call after validatePlan says valid. */
export function normalizePlan(input) {
  const plan = typeof input === 'string' ? JSON.parse(input) : input;
  const clean = (it) => ({
    id: it.id,
    title: it.title.trim(),
    description: typeof it.description === 'string' ? it.description.trim() : '',
    durationDays: it.durationDays,
    dependsOn: [...new Set(it.dependsOn || [])],
    ...(Array.isArray(it.supportedBy) ? { supportedBy: [...new Set(it.supportedBy)] } : {}),
  });
  return {
    goal: plan.goal.trim(),
    realityCheck: { verdict: plan.realityCheck.verdict, summary: plan.realityCheck.summary.trim() },
    shortTerm: plan.shortTerm.map(clean),
    longTerm: (plan.longTerm || []).map(clean),
  };
}

/** Compact, human-readable summary for the agent to read back. */
export function summarize(result) {
  if (!result.valid) {
    return `Plan is NOT valid:\n${result.errors.map((e) => `- ${e.message}`).join('\n')}`;
  }
  const lines = result.steps.map(
    (s) => `${s.position}. [${s.type === 'short' ? 'Short-term' : 'Long-term'}] ${s.id} ${s.title} (${s.durationDays}d, day ${s.startDay}-${s.endDay})`
  );
  return `Plan is valid. Do these in this order:\n${lines.join('\n')}`;
}
