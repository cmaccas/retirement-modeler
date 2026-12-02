import { useEffect, useMemo, useState } from 'react';
import { rothAdvantage, STATE_BY_CODE, type Inputs } from '../engine';
import { usd, usdShort } from './format';
import type { Theme } from './theme';

export type Scenario = { id: string; name: string; inputs: Inputs; savedAt: number };
const KEY = 'retirement-modeler.scenarios.v1';

function load(): Scenario[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]');
  } catch {
    return [];
  }
}
function save(list: Scenario[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* storage unavailable: scenarios last for this visit only */
  }
}

const place = (l: Inputs['current']) => (l.local.kind === 'nyc' ? 'NYC' : STATE_BY_CODE[l.state]?.code ?? l.state);
const describe = (i: Inputs) =>
  `${usdShort(i.salary)} · ${place(i.current)} → ${place(i.retirement)} · invest ${Math.round(i.extraInvestPct * 100)}% of savings`;

export function Scenarios({ inputs, defaults, onLoad, theme }: { inputs: Inputs; defaults: Inputs; onLoad: (i: Inputs) => void; theme: Theme }) {
  const [list, setList] = useState<Scenario[]>(load);
  const [name, setName] = useState('');
  useEffect(() => save(list), [list]);

  const rows = useMemo(() => {
    const cur = { id: 'current', name: 'Current (unsaved)', inputs, savedAt: 0 };
    return [cur, ...list].map((s) => ({ ...s, ...rothAdvantage({ ...defaults, ...s.inputs }) }));
  }, [list, inputs, defaults]);
  const maxAbs = Math.max(1, ...rows.map((r) => Math.abs(r.advantage)));

  const add = () => {
    const n = name.trim() || `Scenario ${list.length + 1}`;
    setList((l) => [...l, { id: crypto.randomUUID?.() ?? String(Date.now()), name: n, inputs, savedAt: Date.now() }]);
    setName('');
  };

  return (
    <section className="card">
      <h3>Compare scenarios</h3>
      <p className="muted small">Save the current inputs, change something, and compare. Saved in this browser only.</p>
      <form className="save-row" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <input type="text" placeholder="Name this scenario, e.g. “Retire in Florida”" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
        <button type="submit">Save scenario</button>
      </form>
      <div className="scen-table" role="table">
        <div className="scen-head" role="row">
          <span role="columnheader">Scenario</span>
          <span role="columnheader" className="scen-center">Traditional ← winner → Roth</span>
          <span role="columnheader" className="num-col">Traditional</span>
          <span role="columnheader" className="num-col">Roth</span>
          <span role="columnheader" />
        </div>
        {rows.map((r) => {
          const w = (Math.abs(r.advantage) / maxAbs) * 50;
          const rothWins = r.advantage >= 0;
          return (
            <div className="scen-row" role="row" key={r.id}>
              <span role="cell">
                <strong>{r.name}</strong>
                <span className="muted small block">{describe({ ...defaults, ...r.inputs })}</span>
              </span>
              <span role="cell" className="scen-bar" title={`${rothWins ? 'Roth' : 'Traditional'} +${usd(Math.abs(r.advantage))}`}>
                <span className="scen-axis" />
                <span className="scen-fill" style={{ background: rothWins ? theme.roth : theme.trad, width: `${w}%`, left: rothWins ? '50%' : `${50 - w}%` }} />
                <span className={`scen-val ${rothWins ? 'before' : 'after'}`}>{rothWins ? 'Roth' : 'Trad'} +{usdShort(Math.abs(r.advantage))}</span>
              </span>
              <span role="cell" className="num-col">{usdShort(r.trad)}</span>
              <span role="cell" className="num-col">{usdShort(r.roth)}</span>
              <span role="cell" className="scen-actions">
                {r.id !== 'current' && (
                  <>
                    <button className="ghost small-btn" onClick={() => onLoad({ ...defaults, ...r.inputs })}>Load</button>
                    <button className="ghost small-btn" aria-label={`Delete ${r.name}`} onClick={() => setList((l) => l.filter((x) => x.id !== r.id))}>✕</button>
                  </>
                )}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
