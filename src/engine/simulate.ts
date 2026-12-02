import type { Inputs, Strategy, StrategyResult, SimulationResult, YearRow, Location } from './types';
import { LIMITS_401K, RMD_START_AGE, rmdDivisor, FED_BRACKETS, roundLimit } from './data/federal';
import { computeTax, inflationScale, federalTax, bracketTop, type TaxContext, type IncomeItems } from './tax';
import { STATES } from './data/states';

export function strategiesFor(inputs: Inputs): Strategy[] {
  const list: Strategy[] = [
    { id: 'trad', label: 'All Traditional', rothPct: 0 },
    { id: 'roth', label: 'All Roth', rothPct: 1 },
  ];
  if (inputs.customRothPct != null) {
    list.push({ id: 'custom', label: `${Math.round(inputs.customRothPct * 100)}% Roth`, rothPct: inputs.customRothPct });
  }
  return list;
}

/** Find the smallest x in [lo, hi] with f(x) >= target (f increasing). Returns hi if unreachable. */
function solveIncreasing(f: (x: number) => number, target: number, lo: number, hi: number, iters = 32): number {
  if (hi <= lo) return lo;
  if (f(hi) < target) return hi;
  let a = lo;
  let z = hi;
  for (let i = 0; i < iters && z - a > 0.5; i++) {
    const m = (a + z) / 2;
    if (f(m) >= target) z = m;
    else a = m;
  }
  return z;
}

export function simulateStrategy(inputs: Inputs, strategy: Strategy): StrategyResult {
  const I = inputs;
  let trad = I.startTrad;
  let roth = I.startRoth;
  let taxable = I.startTaxable;
  let basis = Math.min(I.startTaxableBasis, I.startTaxable);

  const rows: YearRow[] = [];
  let lifetimeTaxReal = 0;
  let extraSpentReal = 0;
  let depletionAge: number | null = null;
  let taxSavingsReal = 0;
  let workYears = 0;
  let firstYearSavings = 0;
  const years = Math.max(0, I.endAge - I.currentAge);

  for (let i = 0; i < years; i++) {
    const age = I.currentAge + i;
    const year = I.startYear + i;
    const working = age < I.retirementAge;
    const infl = Math.pow(1 + I.inflation, i);
    const scale = inflationScale(year, I.inflation, I.indexBrackets);
    const location: Location = working ? I.current : I.retirement;
    const ctx: TaxContext = {
      year, filingStatus: I.filingStatus, age, location, scale,
      fedRateMultiplier: working ? 1 : I.fedRateMultiplierRetirement,
    };

    const row: YearRow = {
      year, age, phase: working ? 'work' : 'retire', salary: 0, contribTrad: 0, contribRoth: 0, match: 0,
      taxSavings: 0, extraInvested: 0, extraSpent: 0, withdrawTrad: 0, withdrawRoth: 0, withdrawTaxable: 0, rmd: 0,
      socialSecurity: 0, spending: 0, fedTax: 0, stateTax: 0, localTax: 0, totalTax: 0,
      balTrad: 0, balRoth: 0, balTaxable: 0, basisTaxable: 0, afterTaxNetWorth: 0, afterTaxNetWorthReal: 0, shortfall: 0,
    };

    if (working) {
      const salary = I.salary * Math.pow(1 + I.salaryGrowth, i);
      const limit = roundLimit(LIMITS_401K.employee * scale, 500);
      const catchUp = age >= 60 && age <= 63 ? roundLimit(LIMITS_401K.catchUp60to63 * scale, 500) : age >= 50 ? roundLimit(LIMITS_401K.catchUp50 * scale, 500) : 0;
      const cap = limit + (I.includeCatchUp ? catchUp : 0);
      const desired = I.contributionMode === 'max' ? cap : I.contributionPct * salary;
      const employee = Math.max(0, Math.min(desired, cap, salary));
      const basePart = Math.min(employee, limit);
      const catchPart = employee - basePart;
      const priorWages = salary / (1 + I.salaryGrowth);
      const catchMustBeRoth = priorWages > LIMITS_401K.rothCatchUpWageThreshold * scale;
      const rothContrib = basePart * strategy.rothPct + catchPart * (catchMustBeRoth ? 1 : strategy.rothPct);
      const tradContrib = employee - rothContrib;
      // Employer match on employee contributions, trimmed to the §415(c) total-additions limit.
      const rawMatch = I.matchRate * Math.min(employee, I.matchUpToPct * salary);
      const additionsCap = Math.min(roundLimit(LIMITS_401K.totalAdditions * scale, 1000), salary);
      const match = Math.max(0, Math.min(rawMatch, additionsCap - basePart));

      const div = taxable * I.dividendYield;
      const base: IncomeItems = { wages: salary, tradDeferral: 0, tradWithdrawal: 0, qualifiedIncome: 0, socialSecurity: 0 };
      const t0 = computeTax(base, ctx);
      const t1 = computeTax({ ...base, tradDeferral: tradContrib }, ctx);
      const t2 = computeTax({ ...base, tradDeferral: tradContrib, qualifiedIncome: div }, ctx);

      const extra = Math.max(0, t0.total - t1.total);
      const invested = extra * I.extraInvestPct;
      const divTax = t2.total - t1.total;

      const priceRet = I.returnPre - I.dividendYield;
      taxable = taxable * (1 + priceRet) + div - divTax + invested;
      basis = basis + div - divTax + invested;
      trad = trad * (1 + I.returnPre) + tradContrib + match;
      roth = roth * (1 + I.returnPre) + rothContrib;

      Object.assign(row, {
        salary, contribTrad: tradContrib, contribRoth: rothContrib, match,
        taxSavings: extra, extraInvested: invested, extraSpent: extra - invested,
        fedTax: t2.fed, stateTax: t2.state, localTax: t2.local, totalTax: t2.total,
      });
      extraSpentReal += (extra - invested) / infl;
      taxSavingsReal += extra / infl;
      workYears++;
      if (i === 0) firstYearSavings = extra;
    } else {
      const need = I.retirementSpending * infl;
      const ss = age >= I.ssClaimAge ? I.socialSecurity * infl : 0;
      const div = taxable * I.dividendYield;
      const gainFrac = taxable > 0 ? Math.max(0, (taxable - basis) / taxable) : 0;
      const rmd = age >= RMD_START_AGE ? Math.min(trad, trad / rmdDivisor(age)) : 0;

      const taxFor = (wT: number, wX: number) =>
        computeTax({ wages: 0, tradDeferral: 0, tradWithdrawal: wT, qualifiedIncome: div + wX * gainFrac, socialSecurity: ss }, ctx);
      const cashFor = (wT: number, wX: number, wR: number) => wT + wX + wR + ss + div - taxFor(wT, wX).total;

      let wT = rmd;
      let wX = 0;
      let wR = 0;

      // Optional: fill Traditional withdrawals up to the top of a federal bracket.
      if (I.fillBracketRate > 0 && trad > wT) {
        const top = bracketTop(FED_BRACKETS[I.filingStatus], I.fillBracketRate, scale);
        if (isFinite(top)) {
          const ordinaryTaxable = (x: number) => {
            const f = federalTax({ wages: 0, tradDeferral: 0, tradWithdrawal: x, qualifiedIncome: div, socialSecurity: ss }, ctx);
            return f.taxable - Math.min(div, f.taxable);
          };
          // Largest x with ordinaryTaxable(x) <= top
          let a = wT, z = trad;
          if (ordinaryTaxable(z) <= top) a = z;
          else {
            for (let k = 0; k < 32 && z - a > 0.5; k++) {
              const m = (a + z) / 2;
              if (ordinaryTaxable(m) <= top) a = m; else z = m;
            }
          }
          wT = Math.max(wT, a);
        }
      }

      let cash = cashFor(wT, wX, wR);
      if (cash < need) {
        const order = I.withdrawalOrder === 'traditional-first' ? ['trad', 'taxable', 'roth'] : ['taxable', 'trad', 'roth'];
        for (const src of order) {
          if (cash >= need) break;
          if (src === 'taxable' && taxable > wX) {
            wX = solveIncreasing((x) => cashFor(wT, x, wR), need, wX, taxable);
          } else if (src === 'trad' && trad > wT) {
            wT = solveIncreasing((x) => cashFor(x, wX, wR), need, wT, trad);
          } else if (src === 'roth' && roth > wR) {
            wR = solveIncreasing((x) => cashFor(wT, wX, x), need, wR, roth);
          }
          cash = cashFor(wT, wX, wR);
        }
      }
      const surplus = Math.max(0, cash - need);
      const shortfall = Math.max(0, need - cash);
      if (shortfall > 1 && depletionAge === null) depletionAge = age;

      const tax = taxFor(wT, wX);
      // Update balances (withdrawals at start of year, growth afterwards, surplus reinvested at year end).
      const basisOut = taxable > 0 ? basis * (wX / taxable) : 0;
      taxable -= wX;
      basis -= basisOut;
      const priceRet = I.returnPost - I.dividendYield;
      taxable = taxable * (1 + priceRet) + surplus;
      basis += surplus;
      trad = (trad - wT) * (1 + I.returnPost);
      roth = (roth - wR) * (1 + I.returnPost);

      Object.assign(row, {
        withdrawTrad: wT, withdrawRoth: wR, withdrawTaxable: wX, rmd, socialSecurity: ss,
        spending: Math.min(need, cash), shortfall,
        fedTax: tax.fed, stateTax: tax.state, localTax: tax.local, totalTax: tax.total,
      });
    }

    trad = Math.max(0, trad);
    roth = Math.max(0, roth);
    taxable = Math.max(0, taxable);
    basis = Math.max(0, Math.min(basis, taxable));

    const endInfl = Math.pow(1 + I.inflation, i + 1);
    let gainsTax = 0;
    if (I.taxGainsAtEnd && taxable > basis) {
      // Tax on unrealized gains if sold in one year (retirement location, no other income).
      const endCtx: TaxContext = { ...ctx, location: I.retirement, age: Math.max(age, I.retirementAge), fedRateMultiplier: I.fedRateMultiplierRetirement };
      gainsTax = computeTax({ wages: 0, tradDeferral: 0, tradWithdrawal: 0, qualifiedIncome: taxable - basis, socialSecurity: 0 }, endCtx).total;
    }
    const atnw = trad * (1 - I.heirTaxRate) + roth + taxable - gainsTax;
    Object.assign(row, {
      balTrad: trad, balRoth: roth, balTaxable: taxable, basisTaxable: basis,
      afterTaxNetWorth: atnw, afterTaxNetWorthReal: atnw / endInfl,
    });
    lifetimeTaxReal += row.totalTax / infl;
    rows.push(row);
  }

  const last = rows[rows.length - 1];
  return {
    strategy,
    rows,
    endingAfterTaxReal: last ? last.afterTaxNetWorthReal : 0,
    lifetimeTaxReal,
    totalSpentExtraReal: extraSpentReal,
    firstYearTaxSavings: firstYearSavings,
    avgTaxSavingsReal: workYears ? taxSavingsReal / workYears : 0,
    totalTaxSavingsReal: taxSavingsReal,
    depletionAge,
  };
}

export function simulate(inputs: Inputs): SimulationResult {
  return { inputs, results: strategiesFor(inputs).map((s) => simulateStrategy(inputs, s)) };
}

export type StateComparison = { code: string; name: string; trad: number; roth: number; rothAdvantage: number };

/** Roth − Traditional ending after-tax wealth (real) for every possible retirement state. */
export function compareRetirementStates(inputs: Inputs): StateComparison[] {
  const tradS = { id: 'trad', label: 'All Traditional', rothPct: 0 };
  const rothS = { id: 'roth', label: 'All Roth', rothPct: 1 };
  return STATES.map((st) => {
    const local = st.code === inputs.retirement.state ? inputs.retirement.local : { kind: 'none' as const };
    const inp: Inputs = { ...inputs, retirement: { state: st.code, local } };
    const t = simulateStrategy(inp, tradS).endingAfterTaxReal;
    const r = simulateStrategy(inp, rothS).endingAfterTaxReal;
    return { code: st.code, name: st.name, trad: t, roth: r, rothAdvantage: r - t };
  });
}
