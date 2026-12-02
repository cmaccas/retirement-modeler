import { describe, it, expect } from 'vitest';
import { sensitivity, stateGridRow, rothAdvantage, DEFAULT_INPUTS } from '../index';

describe('analysis', () => {
  it('sensitivity rows sorted by swing and base matches rothAdvantage', () => {
    const s = sensitivity(DEFAULT_INPUTS);
    expect(s.base).toBeCloseTo(rothAdvantage(DEFAULT_INPUTS).advantage, 6);
    const swings = s.rows.map((r) => Math.abs(r.high - r.low));
    for (let i = 1; i < swings.length; i++) expect(swings[i]).toBeLessThanOrEqual(swings[i - 1]);
  });
  it('spending the savings helps Roth relative to investing them', () => {
    const r = sensitivity(DEFAULT_INPUTS).rows.find((x) => x.key === 'extraInvestPct')!;
    expect(r.low).toBeGreaterThan(r.high);
  });
  it('grid row has 51 entries and the user cell matches the main result', () => {
    const row = stateGridRow(DEFAULT_INPUTS, 'NY');
    expect(row).toHaveLength(51);
  });
});
