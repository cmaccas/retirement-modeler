import { describe, it, expect } from 'vitest';
import { computeTax, bracketTax, taxableSocialSecurity } from '../tax';
import { FED_BRACKETS } from '../data/federal';
import type { TaxContext } from '../tax';

const ctx = (over: Partial<TaxContext> = {}): TaxContext => ({
  year: 2026, filingStatus: 'single', age: 40, location: { state: 'TX', local: { kind: 'none' } },
  scale: 1, fedRateMultiplier: 1, ...over,
});
const wages = (w: number, extra = {}) => ({ wages: w, tradDeferral: 0, tradWithdrawal: 0, qualifiedIncome: 0, socialSecurity: 0, ...extra });

describe('federal', () => {
  it('single $100k wages in Texas (hand calc: 13,170)', () => {
    // taxable 83,900: 1,240 + 4,560 + 7,370
    expect(computeTax(wages(100000), ctx()).fed).toBeCloseTo(13170, 0);
    expect(computeTax(wages(100000), ctx()).total).toBeCloseTo(13170, 0);
  });
  it('MFJ $200k (taxable 167,800: 2,480 + 9,120 + 14,740 = 26,340)', () => {
    expect(computeTax(wages(200000), ctx({ filingStatus: 'mfj' })).fed).toBeCloseTo(26340, 0);
  });
  it('traditional deferral reduces fed tax at the marginal rate', () => {
    const a = computeTax(wages(100000), ctx()).fed;
    const b = computeTax(wages(100000, { tradDeferral: 10000 }), ctx()).fed;
    expect(a - b).toBeCloseTo(2200, 0);
  });
  it('qualified income in the 0% zone is untaxed', () => {
    // 40k wages -> taxable 23,900; +10k LTCG stays under 49,450
    const a = computeTax(wages(40000), ctx()).fed;
    const b = computeTax(wages(40000, { qualifiedIncome: 10000 }), ctx()).fed;
    expect(b).toBeCloseTo(a, 2);
  });
  it('bracket scaling', () => {
    expect(bracketTax(12400 * 2, FED_BRACKETS.single, 2)).toBeCloseTo(2480, 2);
  });
});

describe('social security', () => {
  it('below base is untaxed', () => expect(taxableSocialSecurity(20000, 10000, 'single')).toBe(0));
  it('caps at 85%', () => expect(taxableSocialSecurity(40000, 200000, 'single')).toBeCloseTo(34000, 2));
  it('middle tier', () => expect(taxableSocialSecurity(20000, 20000, 'single')).toBeCloseTo(2500, 2));
});

describe('state & local', () => {
  it('NY + NYC single $100k', () => {
    const t = computeTax(wages(100000), ctx({ location: { state: 'NY', local: { kind: 'nyc' } } }));
    // NY taxable 92,000
    const ny = 8500*0.039 + 3200*0.044 + 2200*0.0515 + 66750*0.054 + 11350*0.059;
    const nyc = 12000*0.03078 + 13000*0.03762 + 25000*0.03819 + 42000*0.03876;
    expect(t.state).toBeCloseTo(ny, 0);
    expect(t.local).toBeCloseTo(nyc, 0);
  });
  it('Florida has no state tax', () => {
    expect(computeTax(wages(100000), ctx({ location: { state: 'FL', local: { kind: 'none' } } })).state).toBe(0);
  });
  it('Illinois excludes 401(k) withdrawals', () => {
    const t = computeTax({ ...wages(0), tradWithdrawal: 80000 }, ctx({ age: 66, location: { state: 'IL', local: { kind: 'none' } } }));
    expect(t.state).toBe(0);
    expect(t.fed).toBeGreaterThan(0);
  });
  it('Pennsylvania does not allow the deferral deduction', () => {
    const loc = { state: 'PA', local: { kind: 'none' as const } };
    const a = computeTax(wages(100000), ctx({ location: loc })).state;
    const b = computeTax(wages(100000, { tradDeferral: 10000 }), ctx({ location: loc })).state;
    expect(b).toBeCloseTo(a, 2);
  });
  it('NY $20k pension/annuity exclusion at 59½', () => {
    const loc = { state: 'NY', local: { kind: 'none' as const } };
    const young = computeTax({ ...wages(0), tradWithdrawal: 30000 }, ctx({ age: 55, location: loc })).state;
    const old = computeTax({ ...wages(0), tradWithdrawal: 30000 }, ctx({ age: 60, location: loc })).state;
    expect(old).toBeLessThan(young);
  });
});
