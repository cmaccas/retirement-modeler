import type { Bracket, FilingStatus, Location } from './types';
import {
  BASE_YEAR, FED_BRACKETS, FED_STD_DEDUCTION, FED_AGE65_ADDITIONAL, SENIOR_DEDUCTION,
  LTCG_BRACKETS, NIIT, SS_THRESHOLDS,
} from './data/federal';
import { STATE_BY_CODE, NYC_BRACKETS, type StateTax } from './data/states';

/** Progressive tax on `income` using a bracket schedule scaled by `scale`. */
export function bracketTax(income: number, brackets: Bracket[], scale = 1): number {
  if (income <= 0 || brackets.length === 0) return 0;
  let tax = 0;
  for (let i = 0; i < brackets.length; i++) {
    const lo = brackets[i].over * scale;
    const hi = i + 1 < brackets.length ? brackets[i + 1].over * scale : Infinity;
    if (income <= lo) break;
    tax += (Math.min(income, hi) - lo) * brackets[i].rate;
  }
  return tax;
}

/** Top (scaled) threshold of the bracket with the given rate, i.e. where the next bracket starts. */
export function bracketTop(brackets: Bracket[], rate: number, scale = 1): number {
  const i = brackets.findIndex((br) => Math.abs(br.rate - rate) < 1e-9);
  if (i < 0 || i + 1 >= brackets.length) return Infinity;
  return brackets[i + 1].over * scale;
}

/** Taxable portion of Social Security benefits (IRC §86). */
export function taxableSocialSecurity(ss: number, otherIncome: number, fs: FilingStatus): number {
  if (ss <= 0) return 0;
  const { base, adjusted } = SS_THRESHOLDS[fs];
  const provisional = otherIncome + 0.5 * ss;
  if (provisional <= base) return 0;
  if (provisional <= adjusted) return Math.min(0.5 * ss, 0.5 * (provisional - base));
  const tier1 = Math.min(0.5 * ss, 0.5 * (adjusted - base));
  return Math.min(0.85 * ss, 0.85 * (provisional - adjusted) + tier1);
}

export type TaxContext = {
  year: number;
  filingStatus: FilingStatus;
  age: number; // age of the primary filer (spouse assumed same age)
  location: Location;
  /** Inflation scale for indexed thresholds relative to BASE_YEAR. */
  scale: number;
  fedRateMultiplier: number;
};

export type IncomeItems = {
  wages: number;
  tradDeferral: number; // employee pre-tax 401(k) deferrals
  tradWithdrawal: number;
  qualifiedIncome: number; // qualified dividends + LTCG realized
  socialSecurity: number;
  /** Interest and other ordinary investment income (in federal AGI, subject to NIIT). */
  ordinaryInvestment?: number;
  /** Income included federally but exempt for state/local (e.g. U.S. Treasury interest). */
  stateSubtraction?: number;
  /** Income exempt federally but taxable for state/local (e.g. out-of-state muni interest). */
  stateAddition?: number;
};

export type TaxBreakdown = {
  agi: number;
  fedTaxable: number;
  fed: number;
  state: number;
  local: number;
  total: number;
  taxableSS: number;
};

const people = (fs: FilingStatus) => (fs === 'mfj' ? 2 : 1);

export function federalTax(inc: IncomeItems, ctx: TaxContext) {
  const fs = ctx.filingStatus;
  const s = ctx.scale;
  const invest = inc.ordinaryInvestment ?? 0;
  const nonSsIncome = inc.wages - inc.tradDeferral + inc.tradWithdrawal + inc.qualifiedIncome + invest;
  const taxableSS = taxableSocialSecurity(inc.socialSecurity, nonSsIncome, fs);
  const agi = nonSsIncome + taxableSS;

  let deduction = FED_STD_DEDUCTION[fs] * s;
  if (ctx.age >= 65) {
    deduction += FED_AGE65_ADDITIONAL[fs] * s * people(fs);
    if (ctx.year <= SENIOR_DEDUCTION.lastYear) {
      const base = SENIOR_DEDUCTION.amountPerPerson * people(fs);
      const reduction = Math.max(0, agi - SENIOR_DEDUCTION.phaseoutStart[fs]) * SENIOR_DEDUCTION.phaseoutRate;
      deduction += Math.max(0, base - reduction);
    }
  }
  const taxable = Math.max(0, agi - deduction);
  const pref = Math.min(inc.qualifiedIncome, taxable);
  const ordinary = taxable - pref;

  const ordTax = bracketTax(ordinary, FED_BRACKETS[fs], s);
  // Preferential income stacks on top of ordinary income.
  const ltcg = LTCG_BRACKETS[fs];
  const prefTax = bracketTax(ordinary + pref, ltcg, s) - bracketTax(ordinary, ltcg, s);
  const niit = NIIT.rate * Math.min(inc.qualifiedIncome + invest, Math.max(0, agi - NIIT.threshold[fs]));

  const fed = (ordTax + prefTax + niit) * ctx.fedRateMultiplier;
  return { agi, taxable, fed, taxableSS };
}

function retirementExclusion(st: StateTax, withdrawal: number, agi: number, ctx: TaxContext): number {
  if (withdrawal <= 0) return 0;
  const ex = st.retirementExclusion;
  const fs = ctx.filingStatus;
  switch (ex.kind) {
    case 'none':
      return 0;
    case 'full':
      return ctx.age >= ex.minAge ? withdrawal : 0;
    case 'perPerson': {
      let amt = 0;
      for (const t of ex.tiers) if (ctx.age >= t.minAge) amt = t.amount;
      return Math.min(withdrawal, amt * people(fs));
    }
    case 'incomeTestedFull':
      return agi <= ex.maxAgi[fs] ? withdrawal : 0;
    case 'njStyle': {
      if (ctx.age < 62) return 0;
      const cap = fs === 'mfj' ? 100000 : 75000;
      const pct = agi <= 100000 ? 1 : agi <= 125000 ? 0.5 : agi <= 150000 ? 0.25 : 0;
      return Math.min(withdrawal, cap * pct);
    }
  }
}

/** NY supplemental tax constants (Tax Law §601(d-1)). */
const NY_RECAPTURE = { agiThreshold: 107650, phaseWidth: 50000, flatAbove: 25000000 };

/**
 * New York State tax including the supplemental "benefit recapture" tax.
 * Above $107,650 of NY AGI, the benefit of lower brackets is clawed back, phased in over
 * $50,000 of AGI per tier, so that high earners pay their top bracket rate on all income.
 */
export function nyStateTax(taxable: number, nyAgi: number, brackets: Bracket[], s: number): number {
  const normal = bracketTax(taxable, brackets, s);
  if (taxable <= 0 || nyAgi <= NY_RECAPTURE.agiThreshold * s) return normal;
  const topRate = brackets[brackets.length - 1].rate;
  if (nyAgi > NY_RECAPTURE.flatAbove * s) return taxable * topRate;

  let k = 0;
  while (k + 1 < brackets.length && taxable > brackets[k + 1].over * s) k++;
  const rate = brackets[k].rate;
  const bottom = brackets[k].over * s;
  const phase = (start: number) => Math.min(1, Math.max(0, (nyAgi - start) / (NY_RECAPTURE.phaseWidth * s)));

  // First recapture tier: the bracket containing the $107,650 threshold or below it.
  if (k === 0 || bottom <= NY_RECAPTURE.agiThreshold * s) {
    return normal + (rate * taxable - normal) * phase(NY_RECAPTURE.agiThreshold * s);
  }
  // Higher tiers: previous tier fully recaptured, plus this tier's increment phased in.
  const prevRate = brackets[k - 1].rate;
  const recaptureBase = prevRate * bottom - bracketTax(bottom, brackets, s);
  const incremental = (rate - prevRate) * bottom;
  return normal + recaptureBase + incremental * phase(bottom);
}

export function stateAndLocalTax(inc: IncomeItems, fedAgi: number, taxableSS: number, ctx: TaxContext) {
  const st = STATE_BY_CODE[ctx.location.state];
  if (!st) throw new Error(`Unknown state ${ctx.location.state}`);
  const fs = ctx.filingStatus;
  const s = ctx.scale;

  let stateAgi = fedAgi + (inc.stateAddition ?? 0) - (inc.stateSubtraction ?? 0);
  if (st.contributionsNotDeductible) stateAgi += inc.tradDeferral;

  // Social Security
  const ss = st.socialSecurity;
  const ssTaxedHere = ss.kind === 'taxed' || (ss.kind === 'taxedAboveAgi' && fedAgi > ss.agi[fs] * s);
  if (!ssTaxedHere) stateAgi -= taxableSS;

  stateAgi -= retirementExclusion(st, inc.tradWithdrawal, fedAgi, ctx);
  stateAgi = Math.max(0, stateAgi);

  let state = 0;
  let stateTaxable = 0;
  if (!st.noIncomeTax) {
    stateTaxable = Math.max(0, stateAgi - st.stdDeduction[fs] * s - st.exemption[fs] * s);
    state = st.code === 'NY'
      ? nyStateTax(stateTaxable, stateAgi, st.brackets[fs], s)
      : bracketTax(stateTaxable, st.brackets[fs], s);
  }

  let local = 0;
  const loc = ctx.location.local;
  if (loc.kind === 'nyc') {
    // NYC tax applies to NY taxable income (only meaningful when state is NY).
    const nyTaxable = ctx.location.state === 'NY' ? stateTaxable : Math.max(0, stateAgi);
    local = bracketTax(nyTaxable, NYC_BRACKETS[fs], s);
  } else if (loc.kind === 'flat') {
    local = Math.max(0, stateAgi) * loc.rate;
  }
  return { state, local };
}

export function computeTax(inc: IncomeItems, ctx: TaxContext): TaxBreakdown {
  const f = federalTax(inc, ctx);
  const sl = stateAndLocalTax(inc, f.agi, f.taxableSS, ctx);
  return {
    agi: f.agi,
    fedTaxable: f.taxable,
    fed: f.fed,
    state: sl.state,
    local: sl.local,
    total: f.fed + sl.state + sl.local,
    taxableSS: f.taxableSS,
  };
}

export function inflationScale(year: number, inflation: number, index: boolean): number {
  return index ? Math.pow(1 + inflation, year - BASE_YEAR) : 1;
}
