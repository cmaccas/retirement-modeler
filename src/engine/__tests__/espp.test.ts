import { describe, it, expect } from 'vitest';
import { lotIncome, outcomeForMove, saleDelay, simulateEspp, lotsForPath, esppTax, DEFAULT_ESPP_INPUTS, type EsppInputs, type Lot } from '../espp';

const tx: EsppInputs = { ...DEFAULT_ESPP_INPUTS, location: { state: 'TX', local: { kind: 'none' } } };
const lot = (o: Partial<Lot>): Lot => ({ contribution: 900, startPrice: 100, purchaseFmv: 100, purchasePrice: 90, shares: 10, salePrice: 100, monthsHeld: 6, ...o });

describe('ESPP tax rules', () => {
  it('disqualifying: spread is ordinary, rest short-term within a year', () => {
    expect(lotIncome(lot({ salePrice: 110 }), 'asap', 0.1)).toEqual({ ordinary: 100, shortTerm: 100, longTerm: 0 });
  });
  it('disqualifying after a drop: ordinary still taxed, capital loss', () => {
    expect(lotIncome(lot({ salePrice: 80 }), 'asap', 0.1)).toEqual({ ordinary: 100, shortTerm: -200, longTerm: 0 });
  });
  it('qualifying: ordinary capped at discount × offering-start price', () => {
    // lookback: bought at 90 when start=100, FMV at purchase 150, sold at 200
    const r = lotIncome(lot({ purchaseFmv: 150, salePrice: 200, monthsHeld: 22 }), 'qualify', 0.1);
    expect(r.ordinary).toBeCloseTo(100, 6);
    expect(r.longTerm).toBeCloseTo(1000, 6);
  });
  it('qualifying with a loss: no ordinary income', () => {
    expect(lotIncome(lot({ salePrice: 70, monthsHeld: 22 }), 'qualify', 0.1)).toEqual({ ordinary: 0, shortTerm: 0, longTerm: -200 });
  });
  it('capital loss deduction is capped at $3,000', () => {
    const a = esppTax(tx, { ordinary: 0, shortTerm: -3000, longTerm: 0 });
    const b = esppTax(tx, { ordinary: 0, shortTerm: -9000, longTerm: 0 });
    expect(a).toBeCloseTo(b, 6);
    expect(a).toBeCloseTo(-660, 0);
  });
});

describe('ESPP mechanics', () => {
  it('sale timing: ASAP = hold, qualifying ≥ 2 years from offering start', () => {
    expect(saleDelay('asap', tx)).toBe(6);
    expect(saleDelay('oneYear', tx)).toBe(13);
    expect(saleDelay('qualify', tx)).toBe(22);
  });
  it('flat price, 10% discount: pre-tax profit is 11.1% of contributions', () => {
    const o = outcomeForMove(tx, 'asap', 0);
    expect(o.contributed).toBeCloseTo(12000, 6);
    expect(o.preTaxProfit / o.contributed).toBeCloseTo(1 / 0.9 - 1, 6);
    expect(o.tax).toBeCloseTo(o.preTaxProfit * 0.22, 0); // 22% bracket, no state tax in TX
  });
  it('lookback buys at the lower of start and end price', () => {
    const rising = Array.from({ length: 40 }, (_, m) => 1 + m * 0.02);
    const l = lotsForPath(tx, rising, 'asap')[0];
    expect(l.purchasePrice).toBeCloseTo(90, 6);
    expect(l.purchaseFmv).toBeCloseTo(106, 6);
  });
  it('$25k FMV limit caps purchases', () => {
    const big = { ...tx, salary: 1_000_000, contributionPct: 0.15 };
    const lots = lotsForPath(big, Array(40).fill(1), 'asap');
    const fmv = lots.reduce((a, l) => a + l.shares * l.startPrice, 0);
    expect(fmv).toBeCloseTo(25000, 4);
  });
  it('simulation is deterministic and ordered', () => {
    const a = simulateEspp({ ...tx, simulations: 300 });
    const b = simulateEspp({ ...tx, simulations: 300 });
    expect(a[0].median).toBe(b[0].median);
    for (const s of a) expect(s.p10).toBeLessThanOrEqual(s.p90);
    // Holding longer means more risk: wider range than selling ASAP.
    expect(a[2].p90 - a[2].p10).toBeGreaterThan(a[0].p90 - a[0].p10);
  });
  it('breakeven drop for ASAP is below the 10% discount after tax', () => {
    const s = simulateEspp({ ...tx, simulations: 50 })[0];
    expect(s.breakevenDrop).toBeGreaterThan(0.05);
    expect(s.breakevenDrop).toBeLessThan(0.1);
  });
});
