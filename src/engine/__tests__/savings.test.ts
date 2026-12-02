import { describe, it, expect } from 'vitest';
import { simulateSavings, taxOnInterest, DEFAULT_SAVINGS_INPUTS, DEFAULT_SAVINGS_OPTIONS, type SavingsInputs } from '../savings';

const opt = (id: string) => DEFAULT_SAVINGS_OPTIONS.find((o) => o.id === id)!;
const nyc = DEFAULT_SAVINGS_INPUTS;
const tx: SavingsInputs = { ...nyc, location: { state: 'TX', local: { kind: 'none' } } };

describe('interest taxation', () => {
  it('bank interest: federal 22% + NY + NYC for a $120k NYC earner', () => {
    const t = taxOnInterest(nyc, opt('hysa'), 1000);
    expect(t.fed).toBeCloseTo(220, 0);
    expect(t.state).toBeGreaterThan(55);
    expect(t.local).toBeCloseTo(38.76, 1);
  });
  it('treasury interest: federal only', () => {
    const t = taxOnInterest(nyc, opt('tbills'), 1000);
    expect(t.fed).toBeCloseTo(220, 0);
    expect(t.state).toBeCloseTo(0, 6);
    expect(t.local).toBeCloseTo(0, 6);
  });
  it('NY 50% rule: 45% gov fund gets no exemption, 80% gets 80%', () => {
    expect(taxOnInterest(nyc, opt('govMmf'), 1000).state).toBeCloseTo(taxOnInterest(nyc, opt('hysa'), 1000).state, 6);
    const t80 = taxOnInterest(nyc, opt('treasMmf'), 1000);
    const bank = taxOnInterest(nyc, opt('hysa'), 1000);
    expect(t80.state).toBeCloseTo(bank.state * 0.2, 0);
  });
  it('outside CA/CT/NY a 45% gov fund still gets 45% exempt', () => {
    const oh: SavingsInputs = { ...nyc, location: { state: 'OH', local: { kind: 'none' } } };
    const g = taxOnInterest(oh, opt('govMmf'), 1000).state;
    const b = taxOnInterest(oh, opt('hysa'), 1000).state;
    expect(g).toBeCloseTo(b * 0.55, 0);
  });
  it('munis: national is state-taxed, in-state is fully exempt in NY', () => {
    const nat = taxOnInterest(nyc, opt('muniNat'), 1000);
    expect(nat.fed).toBeCloseTo(0, 6);
    expect(nat.state + nat.local).toBeGreaterThan(80);
    expect(taxOnInterest(nyc, opt('muniState'), 1000).total).toBeCloseTo(0, 6);
  });
  it('NIIT applies to interest above $200k', () => {
    const rich: SavingsInputs = { ...tx, salary: 300000 };
    expect(taxOnInterest(rich, opt('hysa'), 1000).fed).toBeCloseTo(350 + 38, 0);
  });
});

describe('simulateSavings', () => {
  it('in Texas, HYSA beats T-bills at a higher yield (no state tax to avoid)', () => {
    const r = simulateSavings(tx);
    const h = r.find((x) => x.option.id === 'hysa')!;
    const t = r.find((x) => x.option.id === 'tbills')!;
    expect(h.afterTaxYield).toBeGreaterThan(t.afterTaxYield);
  });
  it('in NYC, T-bills at 4.0% beat a 4.1% HYSA after tax', () => {
    const r = simulateSavings(nyc);
    const h = r.find((x) => x.option.id === 'hysa')!;
    const t = r.find((x) => x.option.id === 'tbills')!;
    expect(t.afterTaxYield).toBeGreaterThan(h.afterTaxYield);
    expect(t.taxEquivalentYield).toBeGreaterThan(0.041);
  });
  it('zero yield: balance equals deposits', () => {
    const r = simulateSavings({ ...tx, options: [{ ...opt('hysa'), apy: 0 }], startBalance: 1000, monthlyDeposit: 100, years: 2 });
    expect(r[0].endingBalance).toBeCloseTo(1000 + 2400, 6);
  });
  it('months to goal', () => {
    const r = simulateSavings({ ...tx, options: [{ ...opt('hysa'), apy: 0 }], startBalance: 0, monthlyDeposit: 1000, goal: 5000, years: 1 });
    expect(r[0].monthsToGoal).toBe(5);
  });
  it('I bonds: early cash-out penalty under 5 years', () => {
    const ib = { ...opt('ibond'), enabled: true };
    const short = simulateSavings({ ...tx, options: [ib], startBalance: 10000, monthlyDeposit: 0, years: 2 })[0];
    const noPenalty = 10000 * Math.pow(1.0551, 2) - 10000;
    expect(short.totalInterest).toBeLessThan(noPenalty);
  });
});
