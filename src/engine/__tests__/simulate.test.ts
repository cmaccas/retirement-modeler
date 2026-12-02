import { describe, it, expect } from 'vitest';
import { simulate, simulateStrategy, compareRetirementStates } from '../simulate';
import { DEFAULT_INPUTS } from '../defaults';
import type { Inputs } from '../types';

const flat: Inputs = {
  ...DEFAULT_INPUTS,
  current: { state: 'TX', local: { kind: 'none' } },
  retirement: { state: 'TX', local: { kind: 'none' } },
  employerMatchPct: 0, dividendYield: 0, socialSecurity: 0, heirTaxRate: 0, fillBracketRate: 0,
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
