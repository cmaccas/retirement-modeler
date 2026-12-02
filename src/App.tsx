import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { simulate, compareRetirementStates, sensitivity, STATE_BY_CODE, type Inputs, type StrategyResult } from './engine';
import { Tornado } from './ui/Tornado';
import { StateHeatmap } from './ui/Heatmap';
import { Scenarios } from './ui/Scenarios';
import { DEFAULT_INPUTS } from './engine';
import { Money, Percent, Num, Select, Toggle, LocationField, Section } from './ui/fields';
import { StrategyLineChart, StateComparisonChart, DollarsToggle, type Dollars } from './ui/charts';
import { usd, usdShort, pct } from './ui/format';
import { useTheme, seriesColor } from './ui/theme';
import { readInputsFromHash, writeInputsToHash } from './ui/urlState';
import { Nav } from './ui/Nav';
import { writeProfile } from './ui/profile';

function locationLabel(loc: Inputs['current']) {
  const st = STATE_BY_CODE[loc.state]?.name ?? loc.state;
  if (loc.local.kind === 'nyc') return 'New York City';
  return st;
}

function Headline({ trad, roth, inputs }: { trad: StrategyResult; roth: StrategyResult; inputs: Inputs }) {
  const diff = roth.endingAfterTaxReal - trad.endingAfterTaxReal;
  const winner = diff >= 0 ? 'Roth' : 'Traditional';
  const loser = diff >= 0 ? trad : roth;
  const rel = loser.endingAfterTaxReal > 0 ? Math.abs(diff) / loser.endingAfterTaxReal : 0;
  return (
    <section className="headline card">
      <p className="eyebrow">At age {inputs.endAge}, in today's dollars, after taxes</p>
      <h2>
        <span className={diff >= 0 ? 'win-roth' : 'win-trad'}>{winner}</span> leaves you{' '}
        <strong>{usd(Math.abs(diff))}</strong> more <span className="muted">({pct(rel)})</span>
      </h2>
      <p className="muted">
        Working in {locationLabel(inputs.current)}, retiring in {locationLabel(inputs.retirement)}, investing{' '}
        {pct(inputs.extraInvestPct, 0)} of Traditional's tax savings.
      </p>
    </section>
  );
}

function SavingsCallout({ trad, inputs }: { trad: StrategyResult; inputs: Inputs }) {
  const first = trad.firstYearTaxSavings;
  if (first <= 0 && trad.avgTaxSavingsReal <= 0) return null;
  const investing = inputs.extraInvestPct;
  return (
    <section className="card callout">
      <div className="callout-main">
        <div>
          <p className="eyebrow">Traditional's tax savings this year</p>
          <div className="stat-value">{usd(first)} <span className="per-month">≈ {usd(first / 12)}/month</span></div>
        </div>
        <div>
          <p className="eyebrow">Average per working year</p>
          <div className="stat-value small-stat">{usd(trad.avgTaxSavingsReal)}</div>
          <div className="stat-sub">today's dollars · {usdShort(trad.totalTaxSavingsReal)} over your career</div>
        </div>
      </div>
      <p className="muted small">
        {investing >= 1
          ? <>For this result to hold, invest this amount in a taxable brokerage account every year (it grows with your salary). If you spend it instead, Traditional's advantage shrinks; set "Share invested" below 100% to see how much.</>
          : <>The model invests {pct(investing, 0)} of this ({usd(first * investing)} this year) and assumes you spend the rest.</>}
      </p>
    </section>
  );
}

function SummaryCards({ results }: { results: StrategyResult[] }) {
  const theme = useTheme();
  return (
    <div className="summary">
      {results.map((r) => (
        <div className="card stat" key={r.strategy.id}>
          <div className="stat-title"><span className="key" style={{ background: seriesColor(theme, r.strategy.id) }} />{r.strategy.label}</div>
          <div className="stat-value">{usdShort(r.endingAfterTaxReal)}</div>
          <div className="stat-sub">ending after-tax wealth</div>
          <dl>
            <dt>Lifetime taxes</dt><dd>{usdShort(r.lifetimeTaxReal)}</dd>
            {r.totalSpentExtraReal > 0 && (<><dt>Tax savings spent</dt><dd>{usdShort(r.totalSpentExtraReal)}</dd></>)}
            <dt>Money lasts</dt><dd>{r.depletionAge ? `Runs out at ${r.depletionAge}` : 'Whole plan'}</dd>
          </dl>
        </div>
      ))}
    </div>
  );
}

function YearTable({ results }: { results: StrategyResult[] }) {
  const [id, setId] = useState(results[0].strategy.id);
  const r = results.find((x) => x.strategy.id === id) ?? results[0];
  return (
    <details className="card table-card">
      <summary>Year-by-year table</summary>
      <div className="table-tabs">
        {results.map((x) => (
          <button key={x.strategy.id} className={x.strategy.id === id ? 'active' : ''} onClick={() => setId(x.strategy.id)}>{x.strategy.label}</button>
        ))}
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Year</th><th>Age</th><th>Salary</th><th>Trad in</th><th>Roth in</th><th>Match</th><th>Tax savings</th><th>Invest - Brokerage In</th>
              <th>Trad out</th><th>Roth out</th><th>Brokerage out</th><th>Soc. Sec.</th><th>Fed tax</th><th>State tax</th><th>Local tax</th>
              <th>Traditional</th><th>Roth</th><th>Brokerage</th><th>After-tax (today $)</th>
            </tr>
          </thead>
          <tbody>
            {r.rows.map((row) => (
              <tr key={row.year} className={row.shortfall > 1 ? 'shortfall' : ''}>
                <td>{row.year}</td><td>{row.age}</td>
                {[row.salary, row.contribTrad, row.contribRoth, row.match, row.taxSavings, row.extraInvested, row.withdrawTrad, row.withdrawRoth,
                  row.withdrawTaxable, row.socialSecurity, row.fedTax, row.stateTax, row.localTax, row.balTrad, row.balRoth,
                  row.balTaxable, row.afterTaxNetWorthReal].map((v, i) => <td key={i}>{v ? usd(v) : '–'}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">Nominal dollars except the last column. Rows in red couldn't fully fund the spending target.</p>
    </details>
  );
}

export default function App() {
  const [inputs, setInputs] = useState<Inputs>(() => readInputsFromHash());
  const [copied, setCopied] = useState(false);
  const [wealthDollars, setWealthDollars] = useState<Dollars>('real');
  const [taxDollars, setTaxDollars] = useState<Dollars>('real');
  const theme = useTheme();
  const set = <K extends keyof Inputs>(k: K) => (v: Inputs[K]) => setInputs((p) => ({ ...p, [k]: v }));

  useEffect(() => { writeInputsToHash(inputs); }, [inputs]);
  useEffect(() => { writeProfile({ filingStatus: inputs.filingStatus, salary: inputs.salary, location: inputs.current }); }, [inputs.filingStatus, inputs.salary, inputs.current]);

  const deferred = useDeferredValue(inputs);
  const sim = useMemo(() => simulate(deferred), [deferred]);
  const states = useMemo(() => compareRetirementStates(deferred), [deferred]);
  const sens = useMemo(() => sensitivity(deferred), [deferred]);
  const trad = sim.results.find((r) => r.strategy.id === 'trad')!;
  const roth = sim.results.find((r) => r.strategy.id === 'roth')!;
  const valid = inputs.currentAge < inputs.endAge && inputs.retirementAge <= inputs.endAge;

  return (
    <div className="app">
      <Nav active="retirement" />
      <header className="top">
        <div>
          <h1>Traditional vs Roth 401(k)</h1>
          <p className="muted">See which one leaves you richer, based on where you live, where you retire, and what you do with the tax savings.</p>
        </div>
        <div className="top-actions">
          <button onClick={() => { navigator.clipboard?.writeText(window.location.href); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
            {copied ? 'Link copied' : 'Copy scenario link'}
          </button>
          <button className="ghost" onClick={() => setInputs(DEFAULT_INPUTS)}>Reset</button>
        </div>
      </header>

      <div className="layout">
        <aside className="inputs">
          <Section title="You">
            <Select label="Filing status" value={inputs.filingStatus} onChange={set('filingStatus')}
              options={[{ value: 'single', label: 'Single' }, { value: 'mfj', label: 'Married filing jointly' }]} />
            <div className="row3">
              <Num label="Age now" value={inputs.currentAge} min={18} max={80} onChange={set('currentAge')} />
              <Num label="Retire at" value={inputs.retirementAge} min={30} max={80} onChange={set('retirementAge')} />
              <Num label="Plan to" value={inputs.endAge} min={60} max={110} onChange={set('endAge')} hint="Planning horizon (life expectancy)." />
            </div>
          </Section>

          <Section title="Income & 401(k)">
            <Money label="Salary (today)" value={inputs.salary} onChange={set('salary')} hint="Household wages for married filers." />
            <Percent label="Annual raise" value={inputs.salaryGrowth} onChange={set('salaryGrowth')} />
            <Select label="Contribution" value={inputs.contributionMode} onChange={set('contributionMode')}
              options={[{ value: 'percent', label: '% of salary' }, { value: 'max', label: 'Max out every year' }]} />
            {inputs.contributionMode === 'percent' && (
              <Percent label="Contribution rate" value={inputs.contributionPct} onChange={set('contributionPct')} />
            )}
            <Toggle label="Include age-50+ catch-up" checked={inputs.includeCatchUp} onChange={set('includeCatchUp')}
              hint="Catch-ups must be Roth for people whose prior-year wages exceed $150k (SECURE 2.0)." />
            <div className="row2">
              <Percent label="Employer matches" value={inputs.matchRate} step={5} onChange={set('matchRate')} hint="Share of your contributions the employer matches, e.g. 50% or 100%. Match is pre-tax (Traditional) in both strategies." />
              <Percent label="…of your first (% of salary)" value={inputs.matchUpToPct} onChange={set('matchUpToPct')} hint="e.g. 50% of the first 6% of salary you contribute. Employer + your contributions are capped at the $72,000 total limit." />
            </div>
            <div className="row2">
              <Money label="Traditional balance now" value={inputs.startTrad} onChange={set('startTrad')} />
              <Money label="Roth balance now" value={inputs.startRoth} onChange={set('startRoth')} />
            </div>
          </Section>

          <Section title="Where you live">
            <LocationField label="Now:" value={inputs.current} onChange={set('current')} />
            <LocationField label="In retirement:" value={inputs.retirement} onChange={set('retirement')} />
          </Section>

          <Section title="Traditional's tax savings">
            <Percent label="Share invested (rest is spent)" value={inputs.extraInvestPct} step={5} min={0} max={100} onChange={(v) => set('extraInvestPct')(Math.min(1, Math.max(0, v)))}
              hint="Traditional lowers your tax bill today. This is how much of that savings you invest in a taxable brokerage account." />
            <div className="row2">
              <Money label="Brokerage balance now" value={inputs.startTaxable} onChange={set('startTaxable')} />
              <Money label="Brokerage cost basis" hint="What you originally paid for the investments in it. Gains above this are taxed when sold." value={inputs.startTaxableBasis} onChange={set('startTaxableBasis')} />
            </div>
          </Section>

          <Section title="Retirement">
            <Money label="Spending per year (today $, after tax)" value={inputs.retirementSpending} onChange={set('retirementSpending')} />
            <div className="row2">
              <Money label="Social Security (today $)" value={inputs.socialSecurity} onChange={set('socialSecurity')} hint="Annual household benefit estimate from ssa.gov." />
              <Num label="Claim at" value={inputs.ssClaimAge} min={62} max={70} onChange={set('ssClaimAge')} />
            </div>
            <Select label="Withdraw from first" value={inputs.withdrawalOrder} onChange={set('withdrawalOrder')}
              options={[{ value: 'taxable-first', label: 'Brokerage, then Traditional, then Roth' }, { value: 'traditional-first', label: 'Traditional, then brokerage, then Roth' }]} />
            <Select label="Fill low brackets with Traditional" value={String(inputs.fillBracketRate)} onChange={(v) => set('fillBracketRate')(Number(v))}
              hint="Each year, withdraw Traditional money up to the top of this federal bracket, even if you don't need it all (the extra is reinvested)."
              options={[{ value: '0', label: 'Off' }, { value: '0.1', label: 'Up to 10% bracket' }, { value: '0.12', label: 'Up to 12% bracket' }, { value: '0.22', label: 'Up to 22% bracket' }, { value: '0.24', label: 'Up to 24% bracket' }]} />
          </Section>

          <Section title="Markets & tax law" defaultOpen={false}>
            <div className="row2">
              <Percent label="Return before retiring" value={inputs.returnPre} onChange={set('returnPre')} />
              <Percent label="Return in retirement" value={inputs.returnPost} onChange={set('returnPost')} />
            </div>
            <div className="row2">
              <Percent label="Inflation" value={inputs.inflation} onChange={set('inflation')} />
              <Percent label="Dividend yield" value={inputs.dividendYield} step={0.1} onChange={set('dividendYield')} hint="Taxed every year in the brokerage account." />
            </div>
            <Num label="Federal tax rates in retirement (× today)" value={inputs.fedRateMultiplierRetirement} step={0.05} min={0.5} max={2} onChange={set('fedRateMultiplierRetirement')}
              hint="1.0 = today's law. 1.2 = rates 20% higher in retirement." />
            <Toggle label="Brackets rise with inflation" checked={inputs.indexBrackets} onChange={set('indexBrackets')} />
            <Percent label="Heirs' tax rate on leftover Traditional" value={inputs.heirTaxRate} onChange={set('heirTaxRate')}
              hint="Used to value Traditional balances after tax. Roth and brokerage (stepped-up basis) pass tax-free." />
            <Toggle label="Tax brokerage gains at the end (as if sold)" checked={inputs.taxGainsAtEnd} onChange={set('taxGainsAtEnd')}
              hint="Off: heirs inherit with a stepped-up basis, so unrealized gains are never taxed (current law). On: gains are taxed as if sold in one year in your retirement state." />
            <Toggle label="Also show a custom split" checked={inputs.customRothPct != null} onChange={(on) => set('customRothPct')(on ? 0.5 : null)} />
            {inputs.customRothPct != null && (
              <Percent label="Custom: share to Roth" value={inputs.customRothPct} step={5} onChange={(v) => set('customRothPct')(Math.min(1, Math.max(0, v)))} />
            )}
          </Section>
        </aside>

        <main className="results">
          {!valid ? (
            <div className="card">Check your ages: the plan must end after your current and retirement ages.</div>
          ) : (
            <>
              <Headline trad={trad} roth={roth} inputs={deferred} />
              <SavingsCallout trad={trad} inputs={deferred} />
              <SummaryCards results={sim.results} />

              <section className="card">
                <div className="card-head">
                  <h3>After-tax wealth over time</h3>
                  <DollarsToggle value={wealthDollars} onChange={setWealthDollars} />
                </div>
                <p className="muted small">
                  {wealthDollars === 'real'
                    ? `Today's dollars (adjusted for ${pct(deferred.inflation)} inflation).`
                    : 'Future dollars: the actual amounts you would see in each year, not adjusted for inflation.'}{' '}
                  Includes the 401(k)s and the brokerage account; Traditional balances count at (1 − heirs' tax rate).
                </p>
                <StrategyLineChart results={sim.results} theme={theme} retirementAge={deferred.retirementAge} kind="networth" inflation={deferred.inflation} dollars={wealthDollars} />
              </section>

              <Scenarios inputs={inputs} defaults={DEFAULT_INPUTS} onLoad={setInputs} theme={theme} />

              <section className="card">
                <h3>What moves the answer most?</h3>
                <p className="muted small">Each row changes one input up or down and shows Roth's advantage (or disadvantage) at age {deferred.endAge}. Longest bars matter most.</p>
                <Tornado base={sens.base} rows={sens.rows} theme={theme} />
              </section>

              <section className="card">
                <h3>What if you retired somewhere else?</h3>
                <p className="muted small">
                  Roth's advantage at age {deferred.endAge} for each retirement state, keeping everything else the same.{' '}
                  <span className="legend-inline"><span className="key" style={{ background: theme.roth }} />Roth wins</span>{' '}
                  <span className="legend-inline"><span className="key" style={{ background: theme.trad }} />Traditional wins</span>{' '}
                  Outlined: {STATE_BY_CODE[deferred.retirement.state]?.name}.
                </p>
                <StateComparisonChart data={states} theme={theme} selected={deferred.retirement.state} />
              </section>

              <section className="card">
                <h3>Every work state × retirement state</h3>
                <p className="muted small">Roth's advantage for each combination of where you work and where you retire, holding everything else in your plan the same.</p>
                <StateHeatmap inputs={deferred} theme={theme} />
              </section>

              <section className="card">
                <div className="card-head">
                  <h3>Taxes paid each year</h3>
                  <DollarsToggle value={taxDollars} onChange={setTaxDollars} />
                </div>
                <p className="muted small">Federal + state + local, {taxDollars === 'real' ? "today's dollars" : 'future (nominal) dollars'}.</p>
                <StrategyLineChart results={sim.results} theme={theme} retirementAge={deferred.retirementAge} kind="tax" inflation={deferred.inflation} dollars={taxDollars} />
              </section>

              <YearTable results={sim.results} />

              <section className="card notes">
                <h3>How this works</h3>
                <ul>
                  <li>Both strategies put the same amount into the 401(k). Traditional lowers your taxes now; that savings is invested or spent per your setting.</li>
                  <li>Contributions are capped at the IRS limits ($24,500 in 2026, plus catch-ups at 50+ and 60–63), and you plus your employer are capped at $72,000. Limits rise with inflation, rounded down like the IRS does.</li>
                  <li>Brokerage dividends are taxed every year; gains are taxed when sold in retirement. Gains still unsold at the end are untaxed (stepped-up basis) unless you turn on the option to tax them.</li>
                  <li>In retirement, each strategy withdraws enough to cover the same after-tax spending. Leftover wealth is compared at the end.</li>
                  <li>2026 federal brackets, standard deduction, senior deduction, Social Security taxation, capital-gains rates and NIIT; 2026 state brackets for all 50 states + DC; NYC tax; state retirement-income exclusions; required minimum distributions at 75.</li>
                  <li>New York's supplemental tax on incomes above $107,650 is included.</li>
                  <li>Not yet modeled: tax credits, itemized deductions, some state-specific retirement breaks, Roth conversions, market randomness (Monte Carlo is planned).</li>
                </ul>
                <p className="muted small">For education only, not tax or investment advice. Tax data: IRS Rev. Proc. 2025-32 and Notice 2025-67; Tax Foundation 2026 state income tax table.</p>
              </section>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
