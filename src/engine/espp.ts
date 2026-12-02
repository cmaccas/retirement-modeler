import type { FilingStatus, Location } from './types';
import { computeTax, type IncomeItems, type TaxContext } from './tax';

export type EsppInputs = {
  filingStatus: FilingStatus;
  salary: number;
  pretaxDeductions: number;
  location: Location;
  contributionPct: number; // of salary, after-tax payroll deduction
  discount: number; // e.g. 0.10
  periodMonths: number; // offering = purchase period length
  lookback: boolean;
  holdMonths: number; // company-required hold after purchase
  expectedReturn: number; // annual, the stock
  volatility: number; // annual
  simulations: number;
};

export type EsppStrategyId = 'asap' | 'oneYear' | 'qualify';
export const ESPP_STRATEGIES: { id: EsppStrategyId; label: string; short: string }[] = [
  { id: 'asap', label: 'Sell as soon as allowed', short: 'Sell ASAP' },
  { id: 'oneYear', label: 'Hold 1 year after purchase', short: 'Hold 1 yr' },
  { id: 'qualify', label: 'Hold for qualifying disposition', short: 'Qualify' },
];

export const ESPP_LIMIT_FMV = 25000; // §423(b)(8): FMV at offering start of stock bought per calendar year
export const CAPITAL_LOSS_LIMIT = 3000;

/** Months after purchase when each strategy sells. */
export function saleDelay(strategy: EsppStrategyId, I: EsppInputs): number {
  const hold = Math.max(0, I.holdMonths);
  if (strategy === 'asap') return hold;
  if (strategy === 'oneYear') return Math.max(hold, 13); // "more than 1 year" → long-term
  // Qualifying: > 2 years from offering start and > 1 year from purchase.
  return Math.max(hold, 13, 25 - I.periodMonths);
}

export type Lot = {
  contribution: number;
  startPrice: number;
  purchaseFmv: number;
  purchasePrice: number;
  shares: number;
  salePrice: number;
  monthsHeld: number; // purchase → sale
};

export type LotTax = { ordinary: number; shortTerm: number; longTerm: number };

/** Ordinary income and capital gain for one lot under §423 rules. */
export function lotIncome(lot: Lot, strategy: EsppStrategyId, discount: number): LotTax {
  const proceeds = lot.salePrice * lot.shares;
  const cost = lot.purchasePrice * lot.shares;
  if (strategy === 'qualify') {
    const gain = proceeds - cost;
    const ordinary = Math.max(0, Math.min(gain, discount * lot.startPrice * lot.shares));
    return { ordinary, shortTerm: 0, longTerm: gain - ordinary };
  }
  // Disqualifying: the spread at purchase is ordinary income; the rest is a capital gain/loss from FMV at purchase.
  const ordinary = (lot.purchaseFmv - lot.purchasePrice) * lot.shares;
  const cap = proceeds - lot.purchaseFmv * lot.shares;
  return lot.monthsHeld > 12 ? { ordinary, shortTerm: 0, longTerm: cap } : { ordinary, shortTerm: cap, longTerm: 0 };
}

function ctxFor(I: EsppInputs): TaxContext {
  return { year: 2026, filingStatus: I.filingStatus, age: 40, location: I.location, scale: 1, fedRateMultiplier: 1 };
}

/** Extra tax from ESPP income on top of salary (capital losses: up to $3,000 deductible, carryforward ignored). */
export function esppTax(I: EsppInputs, t: LotTax): number {
  let st = t.shortTerm;
  let lt = t.longTerm;
  const net = st + lt;
  let lossDeduction = 0;
  if (net < 0) {
    lossDeduction = Math.min(CAPITAL_LOSS_LIMIT, -net);
    st = 0;
    lt = 0;
  } else if (st < 0) {
    lt += st;
    st = 0;
  } else if (lt < 0) {
    st += lt;
    lt = 0;
  }
  const base: IncomeItems = { wages: I.salary, tradDeferral: Math.min(I.salary, I.pretaxDeductions), tradWithdrawal: 0, qualifiedIncome: 0, socialSecurity: 0 };
  const ctx = ctxFor(I);
  const t0 = computeTax(base, ctx);
  // ESPP ordinary income is reported as wages (no NIIT); short-term gains are ordinary investment income.
  const t1 = computeTax({
    ...base,
    wages: base.wages + t.ordinary - lossDeduction,
    ordinaryInvestment: st,
    qualifiedIncome: lt,
  }, ctx);
  return t1.total - t0.total;
}

/** Seeded RNG so results don't jump around between renders. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function normal(rng: () => number) {
  let u = 0;
  while (u === 0) u = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
}

/** Build one year of purchases along a monthly price path (price[0] = 1). */
export function lotsForPath(I: EsppInputs, price: number[], strategy: EsppStrategyId): Lot[] {
  const per = Math.max(1, Math.round(I.periodMonths));
  const n = Math.max(1, Math.floor(12 / per));
  const contribution = I.salary * I.contributionPct * (per / 12);
  // Scale so the reference price is $100: only matters for the $25k FMV limit.
  const P = (m: number) => 100 * price[Math.min(price.length - 1, m)];
  const lots: Lot[] = [];
  let fmvUsed = 0;
  const delay = saleDelay(strategy, I);
  for (let k = 0; k < n; k++) {
    const start = k * per;
    const buy = start + per;
    const p0 = P(start);
    const p1 = P(buy);
    const purchasePrice = (1 - I.discount) * (I.lookback ? Math.min(p0, p1) : p1);
    let shares = contribution / purchasePrice;
    const capShares = Math.max(0, (ESPP_LIMIT_FMV - fmvUsed) / p0);
    let refund = 0;
    if (shares > capShares) {
      refund = (shares - capShares) * purchasePrice; // excess contributions are refunded
      shares = capShares;
    }
    fmvUsed += shares * p0;
    lots.push({ contribution: contribution - refund, startPrice: p0, purchaseFmv: p1, purchasePrice, shares, salePrice: P(buy + delay), monthsHeld: delay });
  }
  return lots;
}

export type EsppOutcome = { profit: number; contributed: number; tax: number; preTaxProfit: number };

export function outcomeForLots(I: EsppInputs, lots: Lot[], strategy: EsppStrategyId): EsppOutcome {
  const contributed = lots.reduce((a, l) => a + l.contribution, 0);
  const proceeds = lots.reduce((a, l) => a + l.salePrice * l.shares, 0);
  const inc = lots.map((l) => lotIncome(l, strategy, I.discount)).reduce(
    (a, b) => ({ ordinary: a.ordinary + b.ordinary, shortTerm: a.shortTerm + b.shortTerm, longTerm: a.longTerm + b.longTerm }),
    { ordinary: 0, shortTerm: 0, longTerm: 0 },
  );
  const tax = esppTax(I, inc);
  return { profit: proceeds - contributed - tax, preTaxProfit: proceeds - contributed, contributed, tax };
}

export type EsppSummary = {
  strategy: EsppStrategyId;
  contributed: number;
  flat: EsppOutcome; // stock price never moves
  median: number;
  mean: number;
  p10: number;
  p90: number;
  probLoss: number;
  medianReturn: number; // median after-tax profit / contributed
  annualizedMedian: number;
  avgMonthsInvested: number;
  /** Stock drop (from purchase to sale) at which after-tax profit hits zero, with a flat offering period. */
  breakevenDrop: number;
};

const quantile = (sorted: number[], q: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(q * (sorted.length - 1))))];

/** Deterministic outcome when the price is flat during offering and moves by `move` between purchase and sale. */
export function outcomeForMove(I: EsppInputs, strategy: EsppStrategyId, move: number): EsppOutcome {
  const delay = saleDelay(strategy, I);
  const months = 12 + delay + 1;
  const price = Array.from({ length: months + I.periodMonths }, () => 1);
  const lots = lotsForPath(I, price, strategy).map((l) => ({ ...l, salePrice: l.purchaseFmv * (1 + move) }));
  return outcomeForLots(I, lots, strategy);
}

export function simulateEspp(I: EsppInputs, seed = 12345): EsppSummary[] {
  const per = Math.max(1, Math.round(I.periodMonths));
  const horizon = 12 + per + Math.max(...ESPP_STRATEGIES.map((s) => saleDelay(s.id, I))) + 1;
  const dt = 1 / 12;
  const mu = Math.log(1 + I.expectedReturn);
  const drift = (mu - (I.volatility * I.volatility) / 2) * dt;
  const sd = I.volatility * Math.sqrt(dt);
  const rng = mulberry32(seed);
  const paths: number[][] = [];
  for (let s = 0; s < I.simulations; s++) {
    const p = [1];
    for (let m = 1; m <= horizon; m++) p.push(p[m - 1] * Math.exp(drift + sd * normal(rng)));
    paths.push(p);
  }
  return ESPP_STRATEGIES.map(({ id }) => {
    const profits = paths.map((p) => outcomeForLots(I, lotsForPath(I, p, id), id).profit).sort((a, b) => a - b);
    const flat = outcomeForMove(I, id, 0);
    const contributed = flat.contributed;
    const delay = saleDelay(id, I);
    const avgMonthsInvested = per / 2 + delay; // payroll deductions average half the period before purchase
    const median = quantile(profits, 0.5);
    const medianReturn = contributed > 0 ? median / contributed : 0;
    // Breakeven: bisection on the move between purchase and sale.
    let lo = -0.95, hi = 0.5;
    for (let k = 0; k < 50; k++) {
      const mid = (lo + hi) / 2;
      if (outcomeForMove(I, id, mid).profit > 0) hi = mid; else lo = mid;
    }
    return {
      strategy: id, contributed, flat, median,
      mean: profits.reduce((a, b) => a + b, 0) / profits.length,
      p10: quantile(profits, 0.1), p90: quantile(profits, 0.9),
      probLoss: profits.filter((x) => x < 0).length / profits.length,
      medianReturn,
      annualizedMedian: medianReturn > -1 ? Math.pow(1 + medianReturn, 12 / avgMonthsInvested) - 1 : -1,
      avgMonthsInvested,
      breakevenDrop: -hi,
    };
  });
}

export const DEFAULT_ESPP_INPUTS: EsppInputs = {
  filingStatus: 'single',
  salary: 120000,
  pretaxDeductions: 0,
  location: { state: 'NY', local: { kind: 'nyc' } },
  contributionPct: 0.1,
  discount: 0.1,
  periodMonths: 3,
  lookback: true,
  holdMonths: 6,
  expectedReturn: 0.08,
  volatility: 0.35,
  simulations: 2000,
};
