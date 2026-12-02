import type { Inputs, Location } from './types';
import { simulateStrategy } from './simulate';
import { STATES } from './data/states';

const TRAD = { id: 'trad', label: 'All Traditional', rothPct: 0 };
const ROTH = { id: 'roth', label: 'All Roth', rothPct: 1 };

/** Roth − Traditional ending after-tax wealth, today's dollars. Positive = Roth wins. */
export function rothAdvantage(inputs: Inputs): { trad: number; roth: number; advantage: number } {
  const trad = simulateStrategy(inputs, TRAD).endingAfterTaxReal;
  const roth = simulateStrategy(inputs, ROTH).endingAfterTaxReal;
  return { trad, roth, advantage: roth - trad };
}

export type SensitivityRow = {
  key: string;
  label: string;
  lowLabel: string;
  highLabel: string;
  low: number; // Roth advantage with the low input value
  high: number; // Roth advantage with the high input value
};

const pctLabel = (v: number) => `${+(v * 100).toFixed(1)}%`;
const money = (v: number) => (v >= 1000 ? `$${Math.round(v / 1000)}k` : `$${Math.round(v)}`);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

type Variation = { key: string; label: string; apply: (i: Inputs, dir: -1 | 1) => Partial<Inputs> | null; show: (i: Inputs) => string };

const VARIATIONS: Variation[] = [
  { key: 'salary', label: 'Salary (±30%)', apply: (i, d) => ({ salary: i.salary * (d < 0 ? 0.7 : 1.3) }), show: (i) => money(i.salary) },
  { key: 'contributionPct', label: 'Contribution rate (±5 pts)', apply: (i, d) => (i.contributionMode === 'percent' ? { contributionPct: clamp(i.contributionPct + d * 0.05, 0.01, 1) } : null), show: (i) => pctLabel(i.contributionPct) },
  { key: 'salaryGrowth', label: 'Annual raise (±1.5 pts)', apply: (i, d) => ({ salaryGrowth: Math.max(0, i.salaryGrowth + d * 0.015) }), show: (i) => pctLabel(i.salaryGrowth) },
  { key: 'extraInvestPct', label: 'Tax savings invested (0% vs 100%)', apply: (_i, d) => ({ extraInvestPct: d < 0 ? 0 : 1 }), show: (i) => pctLabel(i.extraInvestPct) },
  { key: 'returnPre', label: 'Return before retiring (±2 pts)', apply: (i, d) => ({ returnPre: i.returnPre + d * 0.02 }), show: (i) => pctLabel(i.returnPre) },
  { key: 'returnPost', label: 'Return in retirement (±2 pts)', apply: (i, d) => ({ returnPost: i.returnPost + d * 0.02 }), show: (i) => pctLabel(i.returnPost) },
  { key: 'inflation', label: 'Inflation (±1 pt)', apply: (i, d) => ({ inflation: Math.max(0, i.inflation + d * 0.01) }), show: (i) => pctLabel(i.inflation) },
  { key: 'retirementSpending', label: 'Retirement spending (±25%)', apply: (i, d) => ({ retirementSpending: i.retirementSpending * (d < 0 ? 0.75 : 1.25) }), show: (i) => money(i.retirementSpending) },
  { key: 'socialSecurity', label: 'Social Security (±30%)', apply: (i, d) => ({ socialSecurity: i.socialSecurity * (d < 0 ? 0.7 : 1.3) }), show: (i) => money(i.socialSecurity) },
  { key: 'retirementAge', label: 'Retirement age (±5 yrs)', apply: (i, d) => ({ retirementAge: clamp(i.retirementAge + d * 5, i.currentAge, i.endAge - 1) }), show: (i) => String(i.retirementAge) },
  { key: 'fedRate', label: 'Future federal tax rates (×0.85 vs ×1.25)', apply: (_i, d) => ({ fedRateMultiplierRetirement: d < 0 ? 0.85 : 1.25 }), show: (i) => `×${i.fedRateMultiplierRetirement}` },
  { key: 'fillBracket', label: 'Bracket filling (off vs 22%)', apply: (_i, d) => ({ fillBracketRate: d < 0 ? 0 : 0.22 }), show: (i) => (i.fillBracketRate ? pctLabel(i.fillBracketRate) : 'off') },
  { key: 'heirTaxRate', label: "Heirs' tax rate (12% vs 37%)", apply: (_i, d) => ({ heirTaxRate: d < 0 ? 0.12 : 0.37 }), show: (i) => pctLabel(i.heirTaxRate) },
];

/** One-at-a-time sensitivity of the Roth advantage. Sorted by swing, largest first. */
export function sensitivity(inputs: Inputs): { base: number; rows: SensitivityRow[] } {
  const base = rothAdvantage(inputs).advantage;
  const rows: SensitivityRow[] = [];
  for (const v of VARIATIONS) {
    const lo = v.apply(inputs, -1);
    const hi = v.apply(inputs, 1);
    if (!lo || !hi) continue;
    const li = { ...inputs, ...lo };
    const hiI = { ...inputs, ...hi };
    rows.push({
      key: v.key, label: v.label, lowLabel: v.show(li), highLabel: v.show(hiI),
      low: rothAdvantage(li).advantage, high: rothAdvantage(hiI).advantage,
    });
  }
  rows.sort((a, b) => Math.abs(b.high - b.low) - Math.abs(a.high - a.low));
  return { base, rows };
}

/** Roth advantage for one current-state row across every retirement state. */
export function stateGridRow(inputs: Inputs, currentState: string): number[] {
  const current: Location = currentState === inputs.current.state ? inputs.current : { state: currentState, local: { kind: 'none' } };
  return STATES.map((st) => {
    const retirement: Location = st.code === inputs.retirement.state ? inputs.retirement : { state: st.code, local: { kind: 'none' } };
    return rothAdvantage({ ...inputs, current, retirement }).advantage;
  });
}
