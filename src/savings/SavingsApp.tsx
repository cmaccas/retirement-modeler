import { useEffect, useMemo, useState } from 'react';
import {
  simulateSavings, DEFAULT_SAVINGS_INPUTS, DEFAULT_SAVINGS_OPTIONS, STATE_BY_CODE, GOV_FUND_THRESHOLD_STATES,
  type SavingsInputs, type SavingsOption, type SavingsResult,
} from '../engine';
import { Nav } from '../ui/Nav';
import { Money, Percent, Num, Select, LocationField, Section, Toggle } from '../ui/fields';
import { usd, pct } from '../ui/format';
import { useTheme, type Theme } from '../ui/theme';
import { readProfile, writeProfile } from '../ui/profile';
import { useWidth } from '../ui/useWidth';

const KEY = 'tax-smart-tools.savings.v1';

function initialInputs(): SavingsInputs {
  let saved: Partial<SavingsInputs> = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { /* ignore */ }
  const prof = readProfile();
  const base = { ...DEFAULT_SAVINGS_INPUTS, ...saved };
  // Keep option list in sync with defaults (new options appear; user edits to yields kept).
  const byId = new Map((saved.options ?? []).map((o) => [o.id, o]));
  base.options = DEFAULT_SAVINGS_OPTIONS.map((d) => ({ ...d, ...(byId.get(d.id) ?? {}) }));
  if (prof && !saved.location) Object.assign(base, { filingStatus: prof.filingStatus, salary: prof.salary, location: prof.location });
  return base;
}

const KIND_HELP: Record<SavingsOption['kind'], string> = {
  bank: 'Interest taxed by federal, state and local.',
  treasury: 'Exempt from state and local tax by federal law.',
  govFund: 'Only the share from U.S. government obligations is state/local-exempt.',
  muniNational: 'Exempt from federal tax; your state usually taxes munis from other states.',
  muniInState: "Exempt from federal tax and (in most states) your own state's and city's tax.",
  iBond: 'Federal tax deferred until you cash out; exempt from state and local.',
};

function YieldBars({ results, theme, hysaAfterTax }: { results: SavingsResult[]; theme: Theme; hysaAfterTax: number | null }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const sorted = [...results].sort((a, b) => b.afterTaxYield - a.afterTaxYield);
  const narrow = width < 560;
  const labelW = narrow ? 0 : 230;
  const rowH = narrow ? 46 : 34;
  const max = Math.max(...sorted.map((r) => r.option.apy), 0.001);
  const plotW = Math.max(80, width - labelW - 150);
  const x = (v: number) => labelW + (v / max) * plotW;
  const best = sorted[0]?.option.id;
  const pretaxFill = theme.dark ? '#3a3a3a' : '#e6e6e6';
  return (
    <div ref={ref}>
      <div className="legend-row small muted">
        <span className="legend-inline"><span className="swatch" style={{ background: theme.trad }} />After-tax yield</span>
        <span className="legend-inline"><span className="swatch" style={{ background: pretaxFill }} />Lost to taxes</span>
        {hysaAfterTax != null && <span>Dashed line: high-yield savings after tax</span>}
      </div>
      <svg width={width} height={sorted.length * rowH + 8} role="img" aria-label="After-tax yield by option">
        {hysaAfterTax != null && (
          <line x1={x(hysaAfterTax)} x2={x(hysaAfterTax)} y1={0} y2={sorted.length * rowH + 8} stroke={theme.axis} opacity={0.8} strokeDasharray="4 3" />
        )}
        {sorted.map((r, i) => {
          const y = i * rowH + (narrow ? 20 : 4);
          const h = 20;
          return (
            <g key={r.option.id}>
              {narrow
                ? <text x={0} y={y - 6} fontSize={12} fill={theme.text} fontWeight={r.option.id === best ? 700 : 400}>{r.option.label}</text>
                : <text x={labelW - 10} y={y + 14} fontSize={12.5} textAnchor="end" fill={theme.text} fontWeight={r.option.id === best ? 700 : 400}>{r.option.label}</text>}
              <rect x={labelW} y={y} width={Math.max(1, x(r.option.apy) - labelW)} height={h} rx={4} fill={pretaxFill} />
              <rect x={labelW} y={y} width={Math.max(1, x(r.afterTaxYield) - labelW)} height={h} rx={4} fill={theme.trad} fillOpacity={r.option.id === best ? 1 : 0.6} />
              <text x={x(r.option.apy) + 8} y={y + 14} fontSize={12} fill={theme.text}>
                <tspan fontWeight={700}>{pct(r.afterTaxYield, 2)}</tspan>
                <tspan fill={theme.axis}> of {pct(r.option.apy, 2)}</tspan>
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function SavingsApp() {
  const theme = useTheme();
  const [inputs, setInputs] = useState<SavingsInputs>(initialInputs);
  const set = <K extends keyof SavingsInputs>(k: K) => (v: SavingsInputs[K]) => setInputs((p) => ({ ...p, [k]: v }));
  const setOpt = (id: string, patch: Partial<SavingsOption>) =>
    setInputs((p) => ({ ...p, options: p.options.map((o) => (o.id === id ? { ...o, ...patch } : o)) }));

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(inputs)); } catch { /* ignore */ }
    writeProfile({ filingStatus: inputs.filingStatus, salary: inputs.salary, location: inputs.location });
  }, [inputs]);

  const results = useMemo(() => simulateSavings(inputs), [inputs]);
  const sorted = [...results].sort((a, b) => b.afterTaxYield - a.afterTaxYield);
  const best = sorted[0];
  const hysa = results.find((r) => r.option.kind === 'bank');
  const st = STATE_BY_CODE[inputs.location.state];
  const where = inputs.location.local.kind === 'nyc' ? 'New York City' : st?.name;

  return (
    <div className="app">
      <Nav active="savings" />
      <header className="top">
        <div>
          <h1>Where to keep your cash</h1>
          <p className="muted">Compare savings accounts, Treasuries, money market funds, munis and I bonds by what you actually keep after federal, state and local taxes.</p>
        </div>
        <div className="top-actions">
          <button className="ghost" onClick={() => setInputs({ ...DEFAULT_SAVINGS_INPUTS, filingStatus: inputs.filingStatus, salary: inputs.salary, location: inputs.location })}>Reset yields & amounts</button>
        </div>
      </header>

      <div className="layout">
        <aside className="inputs">
          <Section title="You">
            <Select label="Filing status" value={inputs.filingStatus} onChange={set('filingStatus')}
              options={[{ value: 'single', label: 'Single' }, { value: 'mfj', label: 'Married filing jointly' }]} />
            <Money label="Salary / other income" value={inputs.salary} onChange={set('salary')} hint="Sets your tax bracket. Household income for married filers." />
            <Money label="Pre-tax deductions (401k, HSA…)" value={inputs.pretaxDeductions} onChange={set('pretaxDeductions')} />
            <LocationField label="Where you live:" value={inputs.location} onChange={set('location')} />
          </Section>
          <Section title="Your savings">
            <Money label="Starting balance" value={inputs.startBalance} onChange={set('startBalance')} />
            <Money label="Added each month" value={inputs.monthlyDeposit} step={100} onChange={set('monthlyDeposit')} />
            <div className="row2">
              <Num label="Years" value={inputs.years} min={1} max={30} onChange={set('years')} />
              <Money label="Goal (optional)" value={inputs.goal} onChange={set('goal')} />
            </div>
          </Section>
          <Section title="Options & current yields">
            <p className="muted small" style={{ margin: 0 }}>Defaults are typical yields as of late 2026. Enter the rates you're actually offered.</p>
            {inputs.options.map((o) => (
              <div className="opt-row" key={o.id}>
                <Toggle label={o.label} checked={o.enabled} onChange={(v) => setOpt(o.id, { enabled: v })} hint={KIND_HELP[o.kind]} />
                {o.enabled && (
                  <div className={o.kind === 'govFund' ? 'row2' : ''}>
                    <Percent label="Yield (APY / 7-day)" value={o.apy} step={0.05} onChange={(v) => setOpt(o.id, { apy: v })} />
                    {o.kind === 'govFund' && (
                      <Percent label="U.S. government share" value={o.govShare ?? 0} step={1} onChange={(v) => setOpt(o.id, { govShare: Math.min(1, Math.max(0, v)) })}
                        hint="From the fund's year-end tax info (often called 'U.S. government obligations %'). Treasury funds are typically 70–100%, general government/sweep funds 30–60%." />
                    )}
                  </div>
                )}
              </div>
            ))}
          </Section>
        </aside>

        <main className="results">
          {best && (
            <section className="headline card">
              <p className="eyebrow">Best after-tax yield for you in {where}</p>
              <h2><strong>{best.option.label}</strong>: {pct(best.afterTaxYield, 2)} after tax</h2>
              <p className="muted">
                Same as a savings account paying <strong>{pct(best.taxEquivalentYield, 2)}</strong>.
                {hysa && best.option.id !== hysa.option.id && (
                  <> Over {inputs.years} {inputs.years === 1 ? 'year' : 'years'} you'd keep <strong>{usd(best.endingBalance - hysa.endingBalance)}</strong> more than in high-yield savings.</>
                )}
              </p>
            </section>
          )}

          {hysa && (
            <section className="card">
              <h3>Your tax rate on each extra dollar of interest</h3>
              <div className="rate-grid">
                <div><span className="eyebrow">Federal</span><div className="stat-value small-stat">{pct(hysa.fedRate)}</div></div>
                <div><span className="eyebrow">State</span><div className="stat-value small-stat">{pct(hysa.stateRate)}</div></div>
                <div><span className="eyebrow">Local</span><div className="stat-value small-stat">{pct(hysa.localRate)}</div></div>
                <div><span className="eyebrow">Total on bank interest</span><div className="stat-value small-stat">{pct(hysa.taxRate)}</div></div>
              </div>
              <p className="muted small">
                {hysa.stateRate + hysa.localRate > 0.005
                  ? <>State and local tax is {pct(hysa.stateRate + hysa.localRate)} of your bank interest. That's what Treasuries and in-state munis can avoid.</>
                  : <>You pay little or no state or local income tax, so state-exempt options like Treasuries mostly don't help you; compare yields directly.</>}
              </p>
            </section>
          )}

          <section className="card">
            <h3>After-tax yield</h3>
            <p className="muted small">Light bar: advertised yield. Dark bar: what you keep. Sorted best first.</p>
            <YieldBars results={results} theme={theme} hysaAfterTax={hysa ? hysa.afterTaxYield : null} />
          </section>

          <section className="card">
            <h3>Side by side</h3>
            <div className="table-wrap">
              <table className="savings-table">
                <thead>
                  <tr>
                    <th className="left">Option</th><th>Yield</th><th>Tax on interest</th><th>After tax</th><th>Savings-account equivalent</th>
                    <th>Balance in {inputs.years} {inputs.years === 1 ? 'yr' : 'yrs'}</th><th>Taxes paid</th>{inputs.goal > 0 && <th>Reaches {usd(inputs.goal)}</th>}
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((r) => (
                    <tr key={r.option.id}>
                      <td className="left">{r.option.label}</td>
                      <td>{pct(r.option.apy, 2)}</td>
                      <td>{pct(r.taxRate)}</td>
                      <td><strong>{pct(r.afterTaxYield, 2)}</strong></td>
                      <td>{pct(r.taxEquivalentYield, 2)}</td>
                      <td>{usd(r.endingBalance)}</td>
                      <td>{usd(r.totalTax)}</td>
                      {inputs.goal > 0 && <td>{r.monthsToGoal == null ? 'Not in time' : r.monthsToGoal === 0 ? 'Already there' : `${Math.floor(r.monthsToGoal / 12) ? `${Math.floor(r.monthsToGoal / 12)}y ` : ''}${r.monthsToGoal % 12}m`}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="muted small">Balances are after paying each year's tax on the interest from the account. "Savings-account equivalent" is the bank APY you'd need to keep the same amount.</p>
          </section>

          {results.some((r) => r.notes.length > 0) && (
            <section className="card notes">
              <h3>Things to know</h3>
              <ul>
                {results.flatMap((r) => r.notes.map((n, i) => <li key={r.option.id + i}><strong>{r.option.label}:</strong> {n}</li>))}
              </ul>
            </section>
          )}

          <section className="card notes">
            <h3>How this works</h3>
            <ul>
              <li>Each option's interest is added on top of your salary, and the extra federal, state and local tax is computed with 2026 rules (including the 3.8% investment income tax above $200k/$250k and NY's high-earner tax).</li>
              <li>U.S. Treasury interest is exempt from state and local tax everywhere. Money market funds pass that through only for the share of income from U.S. government obligations{GOV_FUND_THRESHOLD_STATES.includes(inputs.location.state) ? `, and ${st?.name} requires at least 50% or none of it counts` : ''}.</li>
              <li>Muni money market funds avoid federal tax. Most states tax munis from other states but not their own (Illinois, Iowa, Oklahoma and Wisconsin tax most of their own; Indiana exempts all).</li>
              <li>Yields are held constant; real money market and savings rates move with the Fed. Bank deposits are FDIC-insured; money market funds are not, but hold very short, high-quality debt.</li>
            </ul>
            <p className="muted small">For education only, not tax or investment advice.</p>
          </section>
        </main>
      </div>
    </div>
  );
}
