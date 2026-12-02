import type { FilingStatus, Location } from './types';
import { computeTax, type IncomeItems, type TaxContext } from './tax';
import { STATE_BY_CODE } from './data/states';

export type SavingsKind = 'bank' | 'treasury' | 'govFund' | 'muniNational' | 'muniInState' | 'iBond';

export type SavingsOption = {
  id: string;
  kind: SavingsKind;
  label: string;
  apy: number;
  /** Share of a fund's income from U.S. government obligations (govFund only). */
  govShare?: number;
  enabled: boolean;
};

export type SavingsInputs = {
  filingStatus: FilingStatus;
  salary: number;
  pretaxDeductions: number;
  location: Location;
  startBalance: number;
  monthlyDeposit: number;
  years: number;
  goal: number;
  options: SavingsOption[];
};

/** States that only pass through a fund's U.S.-government interest if ≥50% of its assets are U.S. obligations. */
export const GOV_FUND_THRESHOLD_STATES = ['CA', 'CT', 'NY'];
/** States that tax (most of) their own municipal bond interest. */
export const TAXES_OWN_MUNIS = ['IL', 'IA', 'OK', 'WI'];
/** States that exempt all municipal bond interest, including other states'. */
export const EXEMPTS_ALL_MUNIS = ['IN'];

/** Income items for `interest` dollars earned from an option (I bonds: at redemption). */
export function interestItems(opt: SavingsOption, interest: number, state: string): Partial<IncomeItems> {
  switch (opt.kind) {
    case 'bank':
      return { ordinaryInvestment: interest };
    case 'treasury':
    case 'iBond':
      return { ordinaryInvestment: interest, stateSubtraction: interest };
    case 'govFund': {
      const share = Math.min(1, Math.max(0, opt.govShare ?? 0));
      const passes = !GOV_FUND_THRESHOLD_STATES.includes(state) || share >= 0.5;
      return { ordinaryInvestment: interest, stateSubtraction: passes ? interest * share : 0 };
    }
    case 'muniNational':
      return { stateAddition: EXEMPTS_ALL_MUNIS.includes(state) ? 0 : interest };
    case 'muniInState':
      return { stateAddition: TAXES_OWN_MUNIS.includes(state) ? interest : 0 };
  }
}

function baseItems(I: SavingsInputs): IncomeItems {
  return { wages: I.salary, tradDeferral: Math.min(I.salary, I.pretaxDeductions), tradWithdrawal: 0, qualifiedIncome: 0, socialSecurity: 0 };
}

function ctxFor(I: SavingsInputs): TaxContext {
  return { year: 2026, filingStatus: I.filingStatus, age: 40, location: I.location, scale: 1, fedRateMultiplier: 1 };
}

/** Tax owed on `interest` dollars from `opt`, on top of the person's other income. */
export function taxOnInterest(I: SavingsInputs, opt: SavingsOption, interest: number) {
  if (interest <= 0) return { fed: 0, state: 0, local: 0, total: 0 };
  const ctx = ctxFor(I);
  const base = baseItems(I);
  const t0 = computeTax(base, ctx);
  const add = interestItems(opt, interest, I.location.state);
  const t1 = computeTax({ ...base, ...add }, ctx);
  return { fed: t1.fed - t0.fed, state: t1.state - t0.state, local: t1.local - t0.local, total: t1.total - t0.total };
}

export type SavingsYear = { year: number; balance: number; interest: number; tax: number };

export type SavingsResult = {
  option: SavingsOption;
  /** One-year after-tax yield on a reference balance. */
  afterTaxYield: number;
  /** Combined marginal tax rate on this option's interest, and its parts. */
  taxRate: number;
  fedRate: number;
  stateRate: number;
  localRate: number;
  /** The bank-account APY you'd need to match this option after tax. */
  taxEquivalentYield: number;
  years: SavingsYear[];
  endingBalance: number;
  totalInterest: number;
  totalTax: number;
  monthsToGoal: number | null;
  notes: string[];
};

const REF_BALANCE = 10000;

export function simulateSavings(I: SavingsInputs): SavingsResult[] {
  const bankRef: SavingsOption = { id: 'ref', kind: 'bank', label: 'ref', apy: 0.04, enabled: true };
  const bankRate = taxOnInterest(I, bankRef, REF_BALANCE * 0.04).total / (REF_BALANCE * 0.04);
  const st = STATE_BY_CODE[I.location.state];

  return I.options.filter((o) => o.enabled).map((opt) => {
    const refInterest = REF_BALANCE * opt.apy;
    const refTax = taxOnInterest(I, opt, refInterest);
    const taxRate = refInterest > 0 ? refTax.total / refInterest : 0;
    const afterTaxYield = opt.apy * (1 - taxRate);
    const taxEquivalentYield = bankRate < 1 ? afterTaxYield / (1 - bankRate) : afterTaxYield;

    const m = Math.pow(1 + opt.apy, 1 / 12) - 1;
    const months = Math.max(1, Math.round(I.years * 12));
    let bal = I.startBalance;
    let yearInterest = 0;
    let deferred = 0; // I bonds: untaxed accumulated interest
    let totalInterest = 0;
    let totalTax = 0;
    let monthsToGoal: number | null = I.goal > 0 && bal >= I.goal ? 0 : null;
    const years: SavingsYear[] = [];
    let lastInterest3m: number[] = [];

    for (let k = 1; k <= months; k++) {
      const interest = bal * m;
      bal += interest + I.monthlyDeposit;
      yearInterest += interest;
      totalInterest += interest;
      lastInterest3m = [...lastInterest3m.slice(-2), interest];
      let tax = 0;
      const yearEnd = k % 12 === 0 || k === months;
      if (yearEnd) {
        if (opt.kind === 'iBond') {
          deferred += yearInterest;
        } else {
          tax = taxOnInterest(I, opt, yearInterest).total;
          bal -= tax;
          totalTax += tax;
        }
        if (k === months && opt.kind === 'iBond') {
          // Cash out: lose the last 3 months of interest if held under 5 years; federal tax on all interest.
          if (I.years < 5) {
            const penalty = lastInterest3m.reduce((a, b) => a + b, 0);
            bal -= penalty;
            deferred -= penalty;
            totalInterest -= penalty;
          }
          tax = taxOnInterest(I, opt, deferred).total;
          bal -= tax;
          totalTax += tax;
        }
        years.push({ year: Math.ceil(k / 12), balance: bal, interest: yearInterest, tax });
        yearInterest = 0;
      }
      if (monthsToGoal === null && I.goal > 0 && bal >= I.goal) monthsToGoal = k;
    }

    const notes: string[] = [];
    if (opt.kind === 'govFund' && GOV_FUND_THRESHOLD_STATES.includes(I.location.state) && (opt.govShare ?? 0) < 0.5 && !st?.noIncomeTax) {
      notes.push(`${st?.name} only exempts fund income when at least 50% comes from U.S. obligations, so none of this fund's interest is exempt.`);
    }
    if (opt.kind === 'iBond') {
      notes.push('Limit $10,000 per person per year; locked for 1 year; lose 3 months of interest if cashed before 5 years. Rate resets every 6 months.');
      if (I.startBalance > 10000 || I.monthlyDeposit * 12 > 10000) notes.push('Your deposits exceed the $10,000/year purchase limit.');
    }
    if (opt.kind === 'muniInState' && TAXES_OWN_MUNIS.includes(I.location.state)) notes.push(`${st?.name} taxes most of its own municipal bond interest.`);
    if (opt.kind === 'treasury') notes.push('Held to maturity (e.g. a T-bill ladder); interest is exempt from all state and local income tax.');
    return {
      option: opt, afterTaxYield, taxRate,
      fedRate: refInterest > 0 ? refTax.fed / refInterest : 0,
      stateRate: refInterest > 0 ? refTax.state / refInterest : 0,
      localRate: refInterest > 0 ? refTax.local / refInterest : 0,
      taxEquivalentYield, years, endingBalance: bal, totalInterest, totalTax, monthsToGoal, notes,
    };
  });
}

// Yields as of Nov–Dec 2026 (rounded). They change often; users should enter what they're offered.
export const DEFAULT_SAVINGS_OPTIONS: SavingsOption[] = [
  { id: 'hysa', kind: 'bank', label: 'High-yield savings / CD', apy: 0.041, enabled: true },
  { id: 'tbills', kind: 'treasury', label: 'Treasury bills (direct)', apy: 0.040, enabled: true },
  { id: 'treasMmf', kind: 'govFund', label: 'Treasury money market fund', apy: 0.0385, govShare: 0.8, enabled: true },
  { id: 'govMmf', kind: 'govFund', label: 'Government money market (sweep)', apy: 0.0375, govShare: 0.45, enabled: true },
  { id: 'muniNat', kind: 'muniNational', label: 'National muni money market', apy: 0.022, enabled: true },
  { id: 'muniState', kind: 'muniInState', label: 'In-state muni money market', apy: 0.021, enabled: true },
  { id: 'ibond', kind: 'iBond', label: 'I bonds', apy: 0.0551, enabled: false },
];

export const DEFAULT_SAVINGS_INPUTS: SavingsInputs = {
  filingStatus: 'single',
  salary: 120000,
  pretaxDeductions: 0,
  location: { state: 'NY', local: { kind: 'nyc' } },
  startBalance: 25000,
  monthlyDeposit: 500,
  years: 3,
  goal: 40000,
  options: DEFAULT_SAVINGS_OPTIONS,
};
