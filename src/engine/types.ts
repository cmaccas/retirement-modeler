export type FilingStatus = 'single' | 'mfj';

/** A bracket schedule: rate applies to income above `over`. Sorted ascending. */
export type Bracket = { over: number; rate: number };

export type LocalTax =
  | { kind: 'none' }
  | { kind: 'nyc' }
  | { kind: 'flat'; rate: number };

export type Location = {
  state: string; // two-letter code, e.g. "NY"
  local: LocalTax;
};

export type WithdrawalOrder = 'taxable-first' | 'traditional-first';

export type Inputs = {
  filingStatus: FilingStatus;
  currentAge: number;
  retirementAge: number;
  endAge: number;

  salary: number; // today's dollars
  salaryGrowth: number; // nominal, e.g. 0.03

  contributionMode: 'percent' | 'max';
  contributionPct: number; // used when mode = percent
  includeCatchUp: boolean; // used when mode = max
  employerMatchPct: number; // % of salary, goes to Traditional

  startTrad: number;
  startRoth: number;
  startTaxable: number;
  startTaxableBasis: number;

  current: Location;
  retirement: Location;

  returnPre: number;
  returnPost: number;
  inflation: number;
  dividendYield: number;

  /** Share of Traditional tax savings invested in taxable (rest is spent). */
  extraInvestPct: number;

  retirementSpending: number; // today's dollars, after tax
  socialSecurity: number; // annual, today's dollars
  ssClaimAge: number;
  withdrawalOrder: WithdrawalOrder;
  /** Fill Traditional withdrawals up to the top of this federal bracket rate first (0 = off). */
  fillBracketRate: number;

  fedRateMultiplierRetirement: number;
  indexBrackets: boolean;
  heirTaxRate: number;

  /** Custom split strategy: share of employee contributions that go Roth (null = hide). */
  customRothPct: number | null;

  startYear: number;
};

export type Strategy = { id: string; label: string; rothPct: number };

export type YearRow = {
  year: number;
  age: number;
  phase: 'work' | 'retire';
  salary: number;
  contribTrad: number;
  contribRoth: number;
  match: number;
  extraInvested: number;
  extraSpent: number;
  withdrawTrad: number;
  withdrawRoth: number;
  withdrawTaxable: number;
  rmd: number;
  socialSecurity: number;
  spending: number;
  fedTax: number;
  stateTax: number;
  localTax: number;
  totalTax: number;
  balTrad: number;
  balRoth: number;
  balTaxable: number;
  basisTaxable: number;
  afterTaxNetWorth: number; // nominal
  afterTaxNetWorthReal: number; // today's dollars
  shortfall: number; // unmet spending this year (nominal)
};

export type StrategyResult = {
  strategy: Strategy;
  rows: YearRow[];
  endingAfterTaxReal: number;
  lifetimeTaxReal: number;
  totalSpentExtraReal: number;
  depletionAge: number | null;
};

export type SimulationResult = {
  inputs: Inputs;
  results: StrategyResult[];
};
