import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine, Legend,
} from 'recharts';
import {
  simulateEspp, outcomeForMove, saleDelay, ESPP_STRATEGIES, DEFAULT_ESPP_INPUTS, STATE_BY_CODE,
  type EsppInputs, type EsppStrategyId, type EsppSummary,
} from '../engine';
import { Nav } from '../ui/Nav';
import { Money, Percent, Num, Select, LocationField, Section, Toggle } from '../ui/fields';
import { usd, usdShort, pct } from '../ui/format';
import { useTheme, type Theme } from '../ui/theme';
import { readProfile, writeProfile } from '../ui/profile';
import { useWidth } from '../ui/useWidth';

const KEY = 'tax-smart-tools.espp.v1';

function initialInputs(): EsppInputs {
  let saved: Partial<EsppInputs> = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { /* ignore */ }
  const base = { ...DEFAULT_ESPP_INPUTS, ...saved };
  const prof = readProfile();
  if (prof && !saved.location) Object.assign(base, { filingStatus: prof.filingStatus, salary: prof.salary, location: prof.location });
  return base;
}

const COLORS = {
  light: { asap: '#257de0', oneYear: '#00b894', qualify: '#6a4ce2' },
  dark: { asap: '#338ced', oneYear: '#00a888', qualify: '#9887ef' },
};
const colorOf = (t: Theme, id: EsppStrategyId) => (t.dark ? COLORS.dark : COLORS.light)[id];
const label = (id: EsppStrategyId) => ESPP_STRATEGIES.find((s) => s.id === id)!;
const months = (m: number) => (m >= 12 && m % 12 === 0 ? `${m / 12} yr` : m > 12 ? `${Math.floor(m / 12)} yr ${m % 12} mo` : `${m} mo`);

function RangeChart({ summaries, theme }: { summaries: EsppSummary[]; theme: Theme }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const narrow = width < 560;
  const labelW = narrow ? 0 : 220;
  const rowH = narrow ? 58 : 44;
  const lo = Math.min(0, ...summaries.map((s) => s.p10));
  const hi = Math.max(0, ...summaries.map((s) => s.p90));
  const pad = (hi - lo) * 0.05;
  const plotW = Math.max(100, width - labelW - 24);
  const x = (v: number) => labelW + ((v - (lo - pad)) / (hi + pad - (lo - pad))) * plotW;
  const height = summaries.length * rowH + 30;
  const ticks = [lo, (lo + hi) / 2, hi, 0].filter((v, i, a) => a.findIndex((w) => Math.abs(w - v) < (hi - lo) * 0.08) === i);
  return (
    <div ref={ref}>
      <svg width={width} height={height} role="img" aria-label="Range of after-tax profit by sale strategy">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={0} y2={height - 22} stroke={t === 0 ? theme.axis : theme.grid} />
            <text x={x(t)} y={height - 6} fontSize={11} textAnchor="middle" fill={theme.axis}>{usdShort(t)}</text>
          </g>
        ))}
        {summaries.map((s, i) => {
          const y = i * rowH + (narrow ? 26 : 14);
          const c = colorOf(theme, s.strategy);
          return (
            <g key={s.strategy}>
              {narrow
                ? <text x={0} y={y - 10} fontSize={12} fill={theme.text}>{label(s.strategy).label}</text>
                : <text x={labelW - 10} y={y + 5} fontSize={12.5} textAnchor="end" fill={theme.text}>{label(s.strategy).label}</text>}
              <rect x={x(s.p10)} y={y - 6} width={Math.max(2, x(s.p90) - x(s.p10))} height={12} rx={4} fill={c} fillOpacity={0.35} />
              <circle cx={x(s.median)} cy={y} r={6} fill={c} stroke={theme.surface} strokeWidth={2} />
              <text x={x(s.p10) - 4} y={y + 18} fontSize={10.5} textAnchor="start" fill={theme.axis}>{usdShort(s.p10)}</text>
              <text x={x(s.p90) + 4} y={y + 18} fontSize={10.5} textAnchor="end" fill={theme.axis}>{usdShort(s.p90)}</text>
            </g>
          );
        })}
      </svg>
      <p className="muted small">Dot: typical (median) outcome. Bar: 8 in 10 outcomes fall in this range (10th–90th percentile).</p>
    </div>
  );
}

function MoveChart({ inputs, theme }: { inputs: EsppInputs; theme: Theme }) {
  const data = useMemo(() => {
    const rows = [];
    for (let m = -40; m <= 40; m += 2) {
      const r: Record<string, number> = { move: m };
      for (const s of ESPP_STRATEGIES) r[s.id] = outcomeForMove(inputs, s.id, m / 100).profit;
      rows.push(r);
    }
    return rows;
  }, [inputs]);
  return (
    <ResponsiveContainer width="100%" height={320}>
      <LineChart data={data} margin={{ top: 8, right: 24, bottom: 20, left: 8 }}>
        <CartesianGrid vertical={false} stroke={theme.grid} />
        <XAxis dataKey="move" type="number" domain={[-40, 40]} ticks={[-40, -30, -20, -10, 0, 10, 20, 30, 40]} tickFormatter={(v) => `${v > 0 ? '+' : ''}${v}%`}
          tick={{ fill: theme.axis, fontSize: 12 }} tickLine={false} axisLine={{ stroke: theme.grid }}
          label={{ value: 'Stock price change from purchase to sale', position: 'insideBottom', offset: -12, fill: theme.axis, fontSize: 12 }} />
        <YAxis tickFormatter={usdShort} tick={{ fill: theme.axis, fontSize: 12 }} tickLine={false} axisLine={false} width={64} />
        <ReferenceLine y={0} stroke={theme.axis} />
        <ReferenceLine x={0} stroke={theme.grid} />
        <Tooltip
          content={({ active, payload, label: lb }) => active && payload?.length ? (
            <div className="tip">
              <div className="tip-head">Stock {Number(lb) > 0 ? '+' : ''}{lb}% by the time you sell</div>
              {[...payload].sort((a, b) => Number(b.value) - Number(a.value)).map((p) => (
                <div className="tip-row" key={String(p.dataKey)}>
                  <span className="tip-key" style={{ background: p.color }} />
                  <strong>{usd(Number(p.value))}</strong><span className="tip-label">{p.name}</span>
                </div>
              ))}
            </div>
          ) : null}
          cursor={{ stroke: theme.axis, strokeDasharray: '3 3' }}
        />
        <Legend verticalAlign="top" align="left" iconType="plainline" wrapperStyle={{ fontSize: 13, paddingBottom: 8, color: theme.text }} />
        {ESPP_STRATEGIES.map((s) => (
          <Line key={s.id} type="monotone" dataKey={s.id} name={s.label} stroke={colorOf(theme, s.id)} strokeWidth={2} dot={false} isAnimationActive={false}
            activeDot={{ r: 5, stroke: theme.surface, strokeWidth: 2 }} />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

export default function EsppApp() {
  const theme = useTheme();
  const [inputs, setInputs] = useState<EsppInputs>(initialInputs);
  const set = <K extends keyof EsppInputs>(k: K) => (v: EsppInputs[K]) => setInputs((p) => ({ ...p, [k]: v }));
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(inputs)); } catch { /* ignore */ }
    writeProfile({ filingStatus: inputs.filingStatus, salary: inputs.salary, location: inputs.location });
  }, [inputs]);

  const deferred = useDeferredValue(inputs);
  const sums = useMemo(() => simulateEspp(deferred), [deferred]);
  const asap = sums[0];
  const best = [...sums].sort((a, b) => b.median - a.median)[0];
  const st = STATE_BY_CODE[deferred.location.state];
  const where = deferred.location.local.kind === 'nyc' ? 'New York City' : st?.name;

  return (
    <div className="app">
      <Nav active="espp" />
      <header className="top">
        <div>
          <h1>Employee stock purchase plan (ESPP)</h1>
          <p className="muted">What your plan is worth after tax, and how much holding the shares longer is worth versus the risk.</p>
        </div>
        <div className="top-actions">
          <button className="ghost" onClick={() => setInputs({ ...DEFAULT_ESPP_INPUTS, filingStatus: inputs.filingStatus, salary: inputs.salary, location: inputs.location })}>Reset plan & stock</button>
        </div>
      </header>

      <div className="layout">
        <aside className="inputs">
          <Section title="You">
            <Select label="Filing status" value={inputs.filingStatus} onChange={set('filingStatus')}
              options={[{ value: 'single', label: 'Single' }, { value: 'mfj', label: 'Married filing jointly' }]} />
            <Money label="Salary" value={inputs.salary} onChange={set('salary')} />
            <Money label="Pre-tax deductions (401k, HSA…)" value={inputs.pretaxDeductions} onChange={set('pretaxDeductions')} />
            <LocationField label="Where you live:" value={inputs.location} onChange={set('location')} />
          </Section>
          <Section title="Your plan">
            <Percent label="Contribution (% of salary)" value={inputs.contributionPct} step={1} onChange={(v) => set('contributionPct')(Math.min(1, Math.max(0, v)))} hint="After-tax payroll deductions. Most plans cap this at 10–15%. Purchases are limited to $25,000 of stock per year, valued at the offering-start price." />
            <Percent label="Discount" value={inputs.discount} step={1} onChange={(v) => set('discount')(Math.min(0.15, Math.max(0, v)))} hint="Up to 15% for a tax-qualified (§423) plan." />
            <div className="row2">
              <Num label="Purchase period (months)" value={inputs.periodMonths} min={1} max={24} onChange={(v) => set('periodMonths')(Math.max(1, Math.round(v)))} />
              <Num label="Required hold after purchase (months)" value={inputs.holdMonths} min={0} max={24} onChange={(v) => set('holdMonths')(Math.max(0, Math.round(v)))} />
            </div>
            <Toggle label="Lookback" checked={inputs.lookback} onChange={set('lookback')} hint="Discount applies to the lower of the price at the start and end of the period." />
          </Section>
          <Section title="The stock">
            <Percent label="Expected annual return" value={inputs.expectedReturn} step={1} onChange={set('expectedReturn')} />
            <Select label="How volatile is it?" value={String(inputs.volatility)} onChange={(v) => set('volatility')(Number(v))}
              hint="Annual volatility. The S&P 500 is about 15–20%; most single stocks are 25–50%."
              options={[
                { value: '0.2', label: 'Steady (20%): utilities, big consumer brands' },
                { value: '0.3', label: 'Typical large company (30%)' },
                { value: '0.35', label: 'Large tech (35%)' },
                { value: '0.5', label: 'Volatile (50%): growth / smaller tech' },
                { value: '0.7', label: 'Very volatile (70%)' },
                ...(![0.2, 0.3, 0.35, 0.5, 0.7].includes(inputs.volatility) ? [{ value: String(inputs.volatility), label: `Custom (${pct(inputs.volatility, 0)})` }] : []),
              ]} />
          </Section>
        </aside>

        <main className="results">
          <section className="headline card">
            <p className="eyebrow">Selling as soon as your plan allows ({months(saleDelay('asap', deferred))} after each purchase) · {where}</p>
            <h2>Typical gain after tax: <strong>{pct(asap.medianReturn)}</strong> of what you put in</h2>
            <p className="muted">
              That's about <strong>{pct(asap.annualizedMedian, 0)}</strong> a year on money that's tied up roughly {Math.round(asap.avgMonthsInvested)} months.
              You'd contribute {usd(asap.contributed)} a year; typical profit {usd(asap.median)}. Chance of losing money: <strong>{pct(asap.probLoss, 0)}</strong>.
            </p>
          </section>

          <div className="summary">
            {sums.map((s) => (
              <div className="card stat" key={s.strategy}>
                <div className="stat-title"><span className="key" style={{ background: colorOf(theme, s.strategy) }} />{label(s.strategy).label}</div>
                <div className="stat-value">{usd(s.median)}</div>
                <div className="stat-sub">typical after-tax profit per year of contributions</div>
                <dl>
                  <dt>Sell after</dt><dd>{months(saleDelay(s.strategy, deferred))} from purchase</dd>
                  <dt>Range (8 in 10)</dt><dd>{usdShort(s.p10)} to {usdShort(s.p90)}</dd>
                  <dt>Chance of a loss</dt><dd>{pct(s.probLoss, 0)}</dd>
                  <dt>If the stock is flat</dt><dd>{usd(s.flat.profit)}</dd>
                  <dt>Loses money if stock drops</dt><dd>more than {pct(s.breakevenDrop, 0)}</dd>
                </dl>
              </div>
            ))}
          </div>

          <section className="card">
            <h3>Range of outcomes</h3>
            <p className="muted small">{deferred.simulations.toLocaleString()} simulated stock paths at {pct(deferred.expectedReturn, 0)} expected return and {pct(deferred.volatility, 0)} volatility. Holding longer can earn more, but the range widens.</p>
            <RangeChart summaries={sums} theme={theme} />
            {best.strategy !== 'asap' && (
              <p className="small">
                Holding ({label(best.strategy).label.toLowerCase()}) has the higher typical outcome here, by {usd(best.median - asap.median)} a year, but the chance of a loss rises from {pct(asap.probLoss, 0)} to {pct(best.probLoss, 0)}.
                Much of that extra comes from the stock's expected return, which you could also earn in a diversified fund.
              </p>
            )}
          </section>

          <section className="card">
            <h3>Profit if the stock moves</h3>
            <p className="muted small">After-tax profit on a year of contributions, assuming the price is flat during each purchase period and then moves by the amount shown before you sell.</p>
            <MoveChart inputs={deferred} theme={theme} />
          </section>

          <section className="card notes">
            <h3>How ESPP taxes work</h3>
            <ul>
              <li><strong>When you buy:</strong> nothing is taxed. Contributions come from after-tax pay.</li>
              <li><strong>Selling before the qualifying date</strong> (2 years from the start of the offering and 1 year from purchase): the discount you got at purchase (price at purchase minus what you paid) is taxed as ordinary income, even if the stock has since fallen. Any further gain or loss is short-term if held 1 year or less, long-term if longer.</li>
              <li><strong>Qualifying sale:</strong> ordinary income is limited to the smaller of your actual gain or the discount applied to the offering-start price; the rest is a long-term capital gain. If you sell at a loss, there's no ordinary income at all.</li>
              <li><strong>Your required {deferred.holdMonths}-month hold</strong> means you can't lock in the discount right away; the stock can move against you before you're allowed to sell.</li>
              <li>Capital losses offset gains, plus up to $3,000 of other income a year (carryforwards aren't modeled). ESPP income isn't subject to Social Security/Medicare tax.</li>
              <li><strong>Concentration risk:</strong> your paycheck and these shares depend on the same company. Many people sell as soon as allowed and reinvest in diversified funds.</li>
            </ul>
            <p className="muted small">Simulated stock prices follow a random walk with the return and volatility you set; real stocks can jump on earnings or news. For education only, not tax or investment advice.</p>
          </section>
        </main>
      </div>
    </div>
  );
}
