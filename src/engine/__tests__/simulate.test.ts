import { describe, it, expect } from 'vitest';
import { simulate, simulateStrategy, compareRetirementStates } from '../simulate';
import { DEFAULT_INPUTS } from '../defaults';
import type { Inputs } from '../types';

const flat: Inputs = {
  ...DEFAULT_INPUTS,
  current: { state: 'TX', local: { kind: 'none' } },
  retirement: { state: 'TX', local: { kind: 'none' } },
  matchRate: 0, dividendYield: 0, socialSecurity: 0, heirTaxRate: 0, fillBracketRate: 0,
};

describe('simulate', () => {
  it('produces one row per year', () => {
    const r = simulate(DEFAULT_INPUTS);
    expect(r.results).toHaveLength(2);
    expect(r.results[0].rows).toHaveLength(DEFAULT_INPUTS.endAge - DEFAULT_INPUTS.currentAge);
  });

  it('roth contributions equal the pre-tax amount; traditional saves taxes', () => {
    const r = simulate(flat);
    const t = r.results.find((x) => x.strategy.id === 'trad')!.rows[0];
    const ro = r.results.find((x) => x.strategy.id === 'roth')!.rows[0];
    expect(t.contribTrad).toBeCloseTo(12000, 0);
    expect(ro.contribRoth).toBeCloseTo(12000, 0);
    expect(t.extraInvested).toBeCloseTo(12000 * 0.22, 0); // taxable 103,900 -> 91,900 stays in 22% bracket (TX, no state tax)
    expect(ro.extraInvested).toBe(0);
  });

  it('spending the tax savings makes Roth win when retirement rate equals current rate', () => {
    const spend: Inputs = { ...flat, extraInvestPct: 0, retirementSpending: 1, endAge: 66 };
    const r = simulate(spend);
    const t = r.results[0].endingAfterTaxReal;
    const ro = r.results[1].endingAfterTaxReal;
    const withHeir = simulate({ ...spend, heirTaxRate: 0.24 });
    expect(withHeir.results[1].endingAfterTaxReal).toBeGreaterThan(withHeir.results[0].endingAfterTaxReal);
    expect(t).toBeCloseTo(ro, -2); // same pre-tax balance when heirs pay no tax
  });

  it('meets the spending target until money runs out', () => {
    const poor: Inputs = { ...flat, retirementSpending: 500000 };
    const res = simulateStrategy(poor, { id: 'roth', label: 'Roth', rothPct: 1 });
    expect(res.depletionAge).not.toBeNull();
    const rich = simulateStrategy({ ...flat, retirementSpending: 20000 }, { id: 'roth', label: 'Roth', rothPct: 1 });
    expect(rich.depletionAge).toBeNull();
    const retireRow = rich.rows.find((r) => r.phase === 'retire')!;
    expect(retireRow.spending).toBeCloseTo(20000 * Math.pow(1.025, 35), -1);
  });

  it('moving NYC -> Florida favors traditional more than staying in NYC', () => {
    const base: Inputs = { ...DEFAULT_INPUTS };
    const fl = simulate(base);
    const ny = simulate({ ...base, retirement: { state: 'NY', local: { kind: 'nyc' } } });
    const adv = (r: ReturnType<typeof simulate>) => r.results[1].endingAfterTaxReal - r.results[0].endingAfterTaxReal;
    expect(adv(fl)).toBeLessThan(adv(ny));
  });

  it('state comparison covers all 51 jurisdictions', () => {
    expect(compareRetirementStates(DEFAULT_INPUTS)).toHaveLength(51);
  });
});

describe('contribution limits and match', () => {
  const tradS = { id: 'trad', label: 'T', rothPct: 0 };
  it('employee deferrals cap at $24,500 in 2026', () => {
    const r = simulateStrategy({ ...flat, contributionPct: 0.5 }, tradS).rows[0];
    expect(r.contribTrad).toBe(24500);
  });
  it('indexed limit rounds down to $500', () => {
    const r = simulateStrategy({ ...flat, contributionMode: 'max' }, tradS).rows[1];
    expect(r.contribTrad % 500).toBe(0);
  });
  it('match formula: 50% of the first 6%', () => {
    const r = simulateStrategy({ ...flat, matchRate: 0.5, matchUpToPct: 0.06, contributionPct: 0.1 }, tradS).rows[0];
    expect(r.match).toBeCloseTo(0.5 * 0.06 * 120000, 2);
    const low = simulateStrategy({ ...flat, matchRate: 0.5, matchUpToPct: 0.06, contributionPct: 0.02 }, tradS).rows[0];
    expect(low.match).toBeCloseTo(0.5 * 0.02 * 120000, 2);
  });
  it('§415(c) caps employee + employer at $72,000', () => {
    const r = simulateStrategy({ ...flat, salary: 500000, contributionMode: 'max', matchRate: 3, matchUpToPct: 0.2 }, tradS).rows[0];
    expect(r.contribTrad + r.match).toBeCloseTo(72000, 0);
  });
  it('reports the yearly tax savings from Traditional', () => {
    const res = simulateStrategy(flat, tradS);
    expect(res.firstYearTaxSavings).toBeCloseTo(12000 * 0.22, 0);
    expect(res.rows[0].taxSavings).toBeCloseTo(res.rows[0].extraInvested + res.rows[0].extraSpent, 6);
  });
  it('taxing gains at the end lowers Traditional more than Roth', () => {
    const base = simulate(DEFAULT_INPUTS);
    const taxed = simulate({ ...DEFAULT_INPUTS, taxGainsAtEnd: true });
    const dropT = base.results[0].endingAfterTaxReal - taxed.results[0].endingAfterTaxReal;
    const dropR = base.results[1].endingAfterTaxReal - taxed.results[1].endingAfterTaxReal;
    expect(dropT).toBeGreaterThan(dropR);
  });
});
