import React, { useEffect, useState } from 'react';
import * as api from './api.js';

const VERDICT_TEXT = { actionable: 'Actionable', stretch: 'Stretch', dream: 'Dream as stated' };

export default function PlanView({ planId, onChanged, onDeleted }) {
  const [record, setRecord] = useState(undefined);
  const [projects, setProjects] = useState([]);
  const [projectKey, setProjectKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    api.getPlan(planId).then((r) => live && setRecord(r)).catch((e) => live && setError(String(e.message || e)));
    api.listProjects().then((p) => {
      if (!live) return;
      setProjects(p.projects || []);
      if (p.projects && p.projects[0]) setProjectKey(p.projects[0].key);
      if (p.error) setError(p.error);
    }).catch((e) => live && setError(`Could not load Jira projects: ${e.message || e}`));
    return () => { live = false; };
  }, [planId]);

  if (record === undefined) return <div className="card"><p className="muted">Loading...</p></div>;
  if (record === null) return <div className="card"><p>This plan was not found.</p></div>;

  const { plan, validation } = record;
  const total = Math.max(validation.totalDays, 1);
  const first = validation.steps[0];

  async function onCreate() {
    setBusy(true);
    setResult(null);
    setError('');
    try {
      const out = await api.createIssues(planId, projectKey);
      setResult(out);
      const fresh = await api.getPlan(planId);
      setRecord(fresh);
      onChanged();
    } catch (e) {
      setError(String(e.message || e));
    } finally {
      setBusy(false);
    }
  }

  async function onDelete() {
    if (!window.confirm('Delete this saved plan? Jira issues that were already created are not deleted.')) return;
    await api.deletePlan(planId);
    onDeleted();
  }

  const issueByItem = Object.fromEntries(((record.issues && record.issues.created) || []).map((i) => [i.planItem, i.key]));

  return (
    <div className="card plan">
      <div className="row">
        <h2>{plan.goal}</h2>
        <button className="link danger" onClick={onDelete}>Delete plan</button>
      </div>

      <section>
        <h3>Reality Check <span className={`badge ${plan.realityCheck.verdict}`}>{VERDICT_TEXT[plan.realityCheck.verdict]}</span></h3>
        <p>{plan.realityCheck.summary}</p>
      </section>

      <section className="start">
        <strong>Start with:</strong> {first.id} {first.title} <span className="muted">({first.durationDays} days)</span>
      </section>

      {validation.warnings.length > 0 && (
        <ul className="warnings">{validation.warnings.map((w, i) => <li key={i}>{w.message}</li>)}</ul>
      )}

      <section>
        <h3>Plan in dependency order <span className="muted small">{validation.totalDays} days in total</span></h3>
        <ol className="steps">
          {validation.steps.map((s) => (
            <li key={s.id} className={`step ${s.type}`}>
              <div className="step-head">
                <span className="pos">{s.position}</span>
                <span className={`badge ${s.type}`}>{s.type === 'short' ? 'Short-term' : 'Long-term'}</span>
                <span className="step-title">{s.id} {s.title}</span>
                {issueByItem[s.id] && <span className="issue-key">{issueByItem[s.id]}</span>}
              </div>
              {s.description && <p className="muted small">{s.description}</p>}
              <div className="bar-track" aria-hidden="true">
                <div className={`bar ${s.type}`} style={{ marginLeft: `${(s.startDay / total) * 100}%`, width: `${Math.max((s.durationDays / total) * 100, 1.5)}%` }} />
              </div>
              <p className="muted small">
                Day {s.startDay} to {s.endDay} ({s.durationDays} days)
                {s.dependsOn.length > 0 && <> &middot; needs {s.dependsOn.join(', ')} first</>}
              </p>
            </li>
          ))}
        </ol>
      </section>

      <section>
        <h3>Create Jira issues</h3>
        {record.issues ? (
          <p>Issues were created in project {record.issues.projectKey}: {record.issues.created.map((i) => i.key).join(', ')}.</p>
        ) : (
          <div className="row">
            <label htmlFor="project" className="sr">Project</label>
            <select id="project" value={projectKey} onChange={(e) => setProjectKey(e.target.value)}>
              {projects.length === 0 && <option value="">No projects found</option>}
              {projects.map((p) => <option key={p.key} value={p.key}>{p.name} ({p.key})</option>)}
            </select>
            <button className="primary" disabled={busy || !projectKey} onClick={onCreate}>
              {busy ? 'Creating...' : `Create ${validation.steps.length} issues`}
            </button>
          </div>
        )}
        <p className="muted small">Each issue is linked as "is blocked by" the steps it needs, so Jira shows the same order.</p>
        {result && !result.ok && (
          <ul className="errors">
            {result.error && <li>{result.error}</li>}
            {(result.errors || []).map((e, i) => <li key={i}>{e}</li>)}
          </ul>
        )}
        {error && <p className="errors">{error}</p>}
      </section>
    </div>
  );
}
