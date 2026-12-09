import React, { useCallback, useEffect, useState } from 'react';
import * as api from './api.js';
import PlanView from './PlanView.jsx';

const SAMPLE = {
  goal: 'Launch a marketing campaign',
  realityCheck: { verdict: 'actionable', summary: 'Achievable in about three months with a small budget. Assumes one person can spend a few hours a week on it.' },
  shortTerm: [
    { id: 'S1', title: 'Define the target audience', description: 'One page: who it is for and what they need.', durationDays: 5 },
    { id: 'S2', title: 'Write the core message', durationDays: 10, dependsOn: ['S1'] },
    { id: 'S3', title: 'Build the landing page', durationDays: 14, dependsOn: ['S2'] },
  ],
  longTerm: [
    { id: 'L1', title: 'Run the campaign for eight weeks', durationDays: 56, supportedBy: ['S3'] },
    { id: 'L2', title: 'Review results and plan the next quarter', durationDays: 35, supportedBy: ['S1'], dependsOn: ['L1'] },
  ],
};

export default function App() {
  const [plans, setPlans] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [goal, setGoal] = useState('');
  const [notice, setNotice] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState('');
  const [importErrors, setImportErrors] = useState([]);

  const refresh = useCallback(async (selectId) => {
    const list = await api.listPlans();
    setPlans(list);
    if (selectId) setSelectedId(selectId);
  }, []);

  useEffect(() => {
    refresh().catch((e) => setNotice(`Could not load plans: ${e.message || e}`));
  }, [refresh]);

  async function onPlan(e) {
    e.preventDefault();
    if (!goal.trim()) return;
    setNotice('');
    try {
      const out = await api.planWithRovo(goal.trim());
      if (!out.ok) setNotice(`${out.reason} You can still import a plan below.`);
      else setNotice('The Goal Sequencer agent is open in the Rovo chat panel. When you save the plan there, press Refresh here.');
    } catch (err) {
      setNotice(`Could not open Rovo: ${err.message || err}`);
    }
  }

  async function onImport() {
    setImportErrors([]);
    const out = await api.importPlan(importText);
    if (out.saved) {
      setImportText('');
      setShowImport(false);
      await refresh(out.planId);
    } else {
      setImportErrors(out.errors || []);
    }
  }

  return (
    <div className="gs">
      <header className="gs-header">
        <h1>Goal Sequencer</h1>
        <p>Turn a big goal into steps in the right order. You always know what to do first.</p>
      </header>

      <div className="gs-grid">
        <aside className="gs-side">
          <form onSubmit={onPlan} className="card">
            <label htmlFor="goal">Plan a new goal</label>
            <textarea id="goal" rows={3} value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="For example: Save $10,000 in a year" />
            <button className="primary" type="submit" disabled={!goal.trim()}>Plan with Rovo</button>
          </form>
          {notice && <p className="notice" role="status">{notice}</p>}

          <div className="card">
            <div className="row">
              <strong>Your plans</strong>
              <button className="link" onClick={() => refresh()}>Refresh</button>
            </div>
            {plans === null && <p className="muted">Loading...</p>}
            {plans && plans.length === 0 && <p className="muted">No saved plans yet. Plan a goal with Rovo, or import one.</p>}
            <ul className="plan-list">
              {(plans || []).map((p) => (
                <li key={p.id}>
                  <button className={`plan-item ${p.id === selectedId ? 'active' : ''}`} onClick={() => setSelectedId(p.id)}>
                    <span className="plan-goal">{p.goal}</span>
                    <span className="muted small">{p.steps} steps, {p.totalDays} days{p.issuesCreated ? ', issues created' : ''}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="card">
            <button className="link" onClick={() => setShowImport(!showImport)}>{showImport ? 'Hide import' : 'Import a plan as JSON'}</button>
            {showImport && (
              <>
                <textarea rows={8} value={importText} onChange={(e) => setImportText(e.target.value)} placeholder="Paste a plan in the Goal Sequencer JSON format" />
                <div className="row">
                  <button onClick={() => setImportText(JSON.stringify(SAMPLE, null, 2))}>Insert example</button>
                  <button className="primary" disabled={!importText.trim()} onClick={onImport}>Validate and save</button>
                </div>
                {importErrors.length > 0 && (
                  <ul className="errors">
                    {importErrors.map((er, i) => <li key={i}>{er.message}</li>)}
                  </ul>
                )}
              </>
            )}
          </div>
        </aside>

        <main className="gs-main">
          {selectedId ? (
            <PlanView key={selectedId} planId={selectedId} onChanged={refresh} onDeleted={() => { setSelectedId(null); refresh(); }} />
          ) : (
            <div className="card empty">
              <h2>How it works</h2>
              <ol>
                <li><strong>Reality Check.</strong> Is the goal actionable as stated, a stretch, or a dream?</li>
                <li><strong>Short-term.</strong> Actions that can be fully finished in 30 days or less.</li>
                <li><strong>Long-term.</strong> Milestones that take longer. Each one is backed by short-term actions.</li>
                <li><strong>Order.</strong> Every step comes after the steps it needs. Step 1 is where you start.</li>
              </ol>
              <p className="muted">Select a plan on the left to see it.</p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
