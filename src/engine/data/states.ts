import type { Bracket, FilingStatus } from '../types';

/**
 * Retirement-income exclusion applied to Traditional 401(k) withdrawals.
 * - full: all 401(k) distributions excluded (from minAge)
 * - perPerson: up to `amount` excluded per person (MFJ = 2 people) once minAge reached;
 *   `tiers` lets the amount change with age.
 * - njStyle: New Jersey income-tested exclusion.
 * - incomeTestedFull: full exclusion only when AGI is below a threshold.
 */
export type RetirementExclusion =
  | { kind: 'none' }
  | { kind: 'full'; minAge: number }
  | { kind: 'perPerson'; tiers: { minAge: number; amount: number }[] }
  | { kind: 'njStyle' }
  | { kind: 'incomeTestedFull'; maxAgi: Record<FilingStatus, number> };

/** Whether a state taxes Social Security (simplified). */
export type SsTreatment =
  | { kind: 'exempt' }
  | { kind: 'taxed' }
  | { kind: 'taxedAboveAgi'; agi: Record<FilingStatus, number> };

export type StateTax = {
  code: string;
  name: string;
  noIncomeTax?: boolean;
  brackets: Record<FilingStatus, Bracket[]>;
  stdDeduction: Record<FilingStatus, number>;
  /** Personal exemption as a deduction, per filer (MFJ value is for the couple). */
  exemption: Record<FilingStatus, number>;
  retirementExclusion: RetirementExclusion;
  socialSecurity: SsTreatment;
  /** Pennsylvania: 401(k) employee deferrals are not deductible for state tax. */
  contributionsNotDeductible?: boolean;
  notes?: string;
};

const b = (pairs: [number, number][]): Bracket[] => pairs.map(([over, rate]) => ({ over, rate: rate / 100 }));
const same = (pairs: [number, number][]) => ({ single: b(pairs), mfj: b(pairs) });
const NONE = { single: [] as Bracket[], mfj: [] as Bracket[] };
const z = { single: 0, mfj: 0 };
const sd = (s: number, m: number) => ({ single: s, mfj: m });

const noTax = (code: string, name: string): StateTax => ({
  code, name, noIncomeTax: true, brackets: NONE, stdDeduction: z, exemption: z,
  retirementExclusion: { kind: 'none' }, socialSecurity: { kind: 'exempt' },
});

const EX: RetirementExclusion = { kind: 'none' };
const SSX: SsTreatment = { kind: 'exempt' };

// Source: Tax Foundation, State Individual Income Tax Rates and Brackets as of Jan 1, 2026.
// Retirement-income treatment: state revenue departments / AARP / Kiplinger summaries (simplified).
export const STATES: StateTax[] = [
  { code: 'AL', name: 'Alabama', brackets: { single: b([[0, 2], [500, 4], [3000, 5]]), mfj: b([[0, 2], [1000, 4], [6000, 5]]) }, stdDeduction: sd(3000, 8500), exemption: sd(1500, 3000), retirementExclusion: { kind: 'perPerson', tiers: [{ minAge: 65, amount: 6000 }] }, socialSecurity: SSX },
  noTax('AK', 'Alaska'),
  { code: 'AZ', name: 'Arizona', brackets: same([[0, 2.5]]), stdDeduction: sd(8350, 16700), exemption: z, retirementExclusion: EX, socialSecurity: SSX },
  { code: 'AR', name: 'Arkansas', brackets: same([[0, 2], [4600, 3.9]]), stdDeduction: sd(2470, 4940), exemption: z, retirementExclusion: { kind: 'perPerson', tiers: [{ minAge: 59.5, amount: 6000 }] }, socialSecurity: SSX },
  { code: 'CA', name: 'California', brackets: { single: b([[0, 1], [11079, 2], [26264, 4], [41452, 6], [57542, 8], [72724, 9.3], [371479, 10.3], [445771, 11.3], [742953, 12.3], [1000000, 13.3]]), mfj: b([[0, 1], [22158, 2], [52528, 4], [82904, 6], [115084, 8], [145448, 9.3], [742958, 10.3], [891542, 11.3], [1000000, 12.3], [1485906, 13.3]]) }, stdDeduction: sd(5540, 11080), exemption: z, retirementExclusion: EX, socialSecurity: SSX },
  { code: 'CO', name: 'Colorado', brackets: same([[0, 4.4]]), stdDeduction: sd(16100, 32200), exemption: z, retirementExclusion: { kind: 'perPerson', tiers: [{ minAge: 55, amount: 20000 }, { minAge: 65, amount: 24000 }] }, socialSecurity: SSX, notes: 'Exclusion is shared with Social Security in reality; simplified.' },
  { code: 'CT', name: 'Connecticut', brackets: { single: b([[0, 2], [10000, 4.5], [50000, 5.5], [100000, 6], [200000, 6.5], [250000, 6.9], [500000, 6.99]]), mfj: b([[0, 2], [20000, 4.5], [100000, 5.5], [200000, 6], [400000, 6.5], [500000, 6.9], [1000000, 6.99]]) }, stdDeduction: z, exemption: sd(15000, 24000), retirementExclusion: { kind: 'incomeTestedFull', maxAgi: sd(75000, 100000) }, socialSecurity: { kind: 'taxedAboveAgi', agi: sd(75000, 100000) }, notes: 'Personal exemption phases out with income in reality.' },
  { code: 'DE', name: 'Delaware', brackets: same([[0, 0], [2000, 2.2], [5000, 3.9], [10000, 4.8], [20000, 5.2], [25000, 5.55], [60000, 6.6]]), stdDeduction: sd(3250, 6500), exemption: z, retirementExclusion: { kind: 'perPerson', tiers: [{ minAge: 60, amount: 12500 }] }, socialSecurity: SSX },
  noTax('FL', 'Florida'),
  { code: 'GA', name: 'Georgia', brackets: same([[0, 5.19]]), stdDeduction: sd(12000, 24000), exemption: z, retirementExclusion: { kind: 'perPerson', tiers: [{ minAge: 62, amount: 35000 }, { minAge: 65, amount: 65000 }] }, socialSecurity: SSX },
  { code: 'HI', name: 'Hawaii', brackets: { single: b([[0, 1.4], [9600, 3.2], [14400, 5.5], [19200, 6.4], [24000, 6.8], [36000, 7.2], [48000, 7.6], [125000, 7.9], [175000, 8.25], [225000, 9], [275000, 10], [325000, 11]]), mfj: b([[0, 1.4], [19200, 3.2], [28800, 5.5], [38400, 6.4], [48000, 6.8], [72000, 7.2], [96000, 7.6], [250000, 7.9], [350000, 8.25], [450000, 9], [550000, 10], [650000, 11]]) }, stdDeduction: sd(4400, 8800), exemption: sd(1144, 2288), retirementExclusion: EX, socialSecurity: SSX, notes: 'Hawaii exempts employer-funded pension portions; employee 401(k) deferrals taxed. Simplified as taxable.' },
  { code: 'ID', name: 'Idaho', brackets: { single: b([[0, 0], [4811, 5.3]]), mfj: b([[0, 0], [9622, 5.3]]) }, stdDeduction: sd(16100, 32200), exemption: z, retirementExclusion: EX, socialSecurity: SSX },
  { code: 'IL', name: 'Illinois', brackets: same([[0, 4.95]]), stdDeduction: z, exemption: sd(2925, 5850), retirementExclusion: { kind: 'full', minAge: 0 }, socialSecurity: SSX },
  { code: 'IN', name: 'Indiana', brackets: same([[0, 2.95]]), stdDeduction: z, exemption: sd(1000, 2000), retirementExclusion: EX, socialSecurity: SSX, notes: 'County income taxes (~1–3%) not included; use custom local rate.' },
  { code: 'IA', name: 'Iowa', brackets: same([[0, 3.8]]), stdDeduction: sd(16100, 32200), exemption: z, retirementExclusion: { kind: 'full', minAge: 55 }, socialSecurity: SSX },
  { code: 'KS', name: 'Kansas', brackets: { single: b([[0, 5.2], [23000, 5.58]]), mfj: b([[0, 5.2], [46000, 5.58]]) }, stdDeduction: sd(3605, 8240), exemption: sd(9160, 18320), retirementExclusion: EX, socialSecurity: SSX },
  { code: 'KY', name: 'Kentucky', brackets: same([[0, 3.5]]), stdDeduction: sd(3360, 3360), exemption: z, retirementExclusion: { kind: 'perPerson', tiers: [{ minAge: 0, amount: 31110 }] }, socialSecurity: SSX },
  { code: 'LA', name: 'Louisiana', brackets: same([[0, 3]]), stdDeduction: sd(12875, 25750), exemption: z, retirementExclusion: { kind: 'perPerson', tiers: [{ minAge: 65, amount: 12000 }] }, socialSecurity: SSX },
  { code: 'ME', name: 'Maine', brackets: { single: b([[0, 5.8], [27399, 6.75], [64849, 7.15]]), mfj: b([[0, 5.8], [54849, 6.75], [129749, 7.15]]) }, stdDeduction: sd(8350, 16700), exemption: sd(5300, 10600), retirementExclusion: EX, socialSecurity: SSX, notes: 'Maine pension deduction (reduced by Social Security) not yet modeled.' },
  { code: 'MD', name: 'Maryland', brackets: { single: b([[0, 2], [1000, 3], [2000, 4], [3000, 4.75], [100000, 5], [125000, 5.25], [150000, 5.5], [250000, 5.75], [500000, 6.25], [1000000, 6.5]]), mfj: b([[0, 2], [1000, 3], [2000, 4], [3000, 4.75], [150000, 5], [175000, 5.25], [225000, 5.5], [300000, 5.75], [600000, 6.25], [1200000, 6.5]]) }, stdDeduction: sd(3350, 6700), exemption: sd(3200, 6400), retirementExclusion: { kind: 'perPerson', tiers: [{ minAge: 65, amount: 41200 }] }, socialSecurity: SSX, notes: 'County income taxes (~2.25–3.3%) not included; use custom local rate.' },
  { code: 'MA', name: 'Massachusetts', brackets: same([[0, 5], [1083150, 9]]), stdDeduction: z, exemption: sd(4400, 8800), retirementExclusion: EX, socialSecurity: SSX },
  { code: 'MI', name: 'Michigan', brackets: same([[0, 4.25]]), stdDeduction: z, exemption: sd(5900, 11800), retirementExclusion: { kind: 'full', minAge: 59.5 }, socialSecurity: SSX, notes: 'Retirement income tax phase-out complete for 2026 (simplified).' },
  { code: 'MN', name: 'Minnesota', brackets: { single: b([[0, 5.35], [33310, 6.8], [109430, 7.85], [203150, 9.85]]), mfj: b([[0, 5.35], [48700, 6.8], [193480, 7.85], [337930, 9.85]]) }, stdDeduction: sd(15300, 30600), exemption: z, retirementExclusion: EX, socialSecurity: { kind: 'taxedAboveAgi', agi: sd(84490, 108320) } },
  { code: 'MS', name: 'Mississippi', brackets: same([[0, 0], [10000, 4]]), stdDeduction: sd(2300, 4600), exemption: sd(6000, 12000), retirementExclusion: { kind: 'full', minAge: 59.5 }, socialSecurity: SSX },
  { code: 'MO', name: 'Missouri', brackets: same([[0, 0], [1348, 2], [2696, 2.5], [4044, 3], [5392, 3.5], [6740, 4], [8088, 4.5], [9436, 4.7]]), stdDeduction: sd(16100, 32200), exemption: z, retirementExclusion: EX, socialSecurity: SSX },
  { code: 'MT', name: 'Montana', brackets: { single: b([[0, 4.7], [47500, 5.65]]), mfj: b([[0, 4.7], [95000, 5.65]]) }, stdDeduction: sd(16100, 32200), exemption: z, retirementExclusion: EX, socialSecurity: { kind: 'taxed' } },
  { code: 'NE', name: 'Nebraska', brackets: { single: b([[0, 2.46], [4130, 3.51], [24760, 4.55]]), mfj: b([[0, 2.46], [8250, 3.51], [49530, 4.55]]) }, stdDeduction: sd(8850, 17700), exemption: z, retirementExclusion: EX, socialSecurity: SSX },
  noTax('NV', 'Nevada'),
  noTax('NH', 'New Hampshire'),
  { code: 'NJ', name: 'New Jersey', brackets: { single: b([[0, 1.4], [20000, 1.75], [35000, 3.5], [40000, 5.53], [75000, 6.37], [500000, 8.97], [1000000, 10.75]]), mfj: b([[0, 1.4], [20000, 1.75], [50000, 2.45], [70000, 3.5], [80000, 5.53], [150000, 6.37], [500000, 8.97], [1000000, 10.75]]) }, stdDeduction: z, exemption: sd(1000, 2000), retirementExclusion: { kind: 'njStyle' }, socialSecurity: SSX },
  { code: 'NM', name: 'New Mexico', brackets: { single: b([[0, 1.5], [5500, 3.2], [16500, 4.3], [33500, 4.7], [66500, 4.9], [210000, 5.9]]), mfj: b([[0, 1.5], [8000, 3.2], [25000, 4.3], [50000, 4.7], [100000, 4.9], [315000, 5.9]]) }, stdDeduction: sd(16100, 32200), exemption: z, retirementExclusion: EX, socialSecurity: { kind: 'taxedAboveAgi', agi: sd(100000, 150000) } },
  { code: 'NY', name: 'New York', brackets: { single: b([[0, 3.9], [8500, 4.4], [11700, 5.15], [13900, 5.4], [80650, 5.9], [215400, 6.85], [1077550, 9.65], [5000000, 10.3], [25000000, 10.9]]), mfj: b([[0, 3.9], [17150, 4.4], [23600, 5.15], [27900, 5.4], [161550, 5.9], [323200, 6.85], [2155350, 9.65], [5000000, 10.3], [25000000, 10.9]]) }, stdDeduction: sd(8000, 16050), exemption: z, retirementExclusion: { kind: 'perPerson', tiers: [{ minAge: 59.5, amount: 20000 }] }, socialSecurity: SSX, notes: 'Includes the supplemental tax (benefit recapture) above $107,650 AGI.' },
  { code: 'NC', name: 'North Carolina', brackets: same([[0, 3.99]]), stdDeduction: sd(12750, 25500), exemption: z, retirementExclusion: EX, socialSecurity: SSX },
  { code: 'ND', name: 'North Dakota', brackets: { single: b([[0, 0], [48475, 1.95], [244825, 2.5]]), mfj: b([[0, 0], [80975, 1.95], [298075, 2.5]]) }, stdDeduction: sd(16100, 32200), exemption: z, retirementExclusion: EX, socialSecurity: SSX },
  { code: 'OH', name: 'Ohio', brackets: same([[0, 0], [26050, 2.75]]), stdDeduction: z, exemption: sd(2400, 4800), retirementExclusion: EX, socialSecurity: SSX, notes: 'Municipal income taxes not included; use custom local rate.' },
  { code: 'OK', name: 'Oklahoma', brackets: { single: b([[0, 0], [3750, 2.5], [4900, 3.5], [7200, 4.5]]), mfj: b([[0, 0], [7500, 2.5], [9800, 3.5], [14400, 4.5]]) }, stdDeduction: sd(6350, 12700), exemption: sd(1000, 2000), retirementExclusion: { kind: 'perPerson', tiers: [{ minAge: 0, amount: 10000 }] }, socialSecurity: SSX },
  { code: 'OR', name: 'Oregon', brackets: { single: b([[0, 4.75], [4550, 6.75], [11400, 8.75], [125000, 9.9]]), mfj: b([[0, 4.75], [9100, 6.75], [22800, 8.75], [250000, 9.9]]) }, stdDeduction: sd(2910, 5820), exemption: z, retirementExclusion: EX, socialSecurity: SSX },
  { code: 'PA', name: 'Pennsylvania', brackets: same([[0, 3.07]]), stdDeduction: z, exemption: z, retirementExclusion: { kind: 'full', minAge: 59.5 }, socialSecurity: SSX, contributionsNotDeductible: true, notes: 'Local earned-income taxes not included; use custom local rate.' },
  { code: 'RI', name: 'Rhode Island', brackets: same([[0, 3.75], [82050, 4.75], [186450, 5.99]]), stdDeduction: sd(11200, 22400), exemption: sd(5250, 10500), retirementExclusion: { kind: 'perPerson', tiers: [{ minAge: 67, amount: 20000 }] }, socialSecurity: { kind: 'taxedAboveAgi', agi: sd(107000, 133750) } },
  { code: 'SC', name: 'South Carolina', brackets: same([[0, 0], [3640, 3], [18230, 6]]), stdDeduction: sd(8350, 16700), exemption: z, retirementExclusion: { kind: 'perPerson', tiers: [{ minAge: 0, amount: 3000 }, { minAge: 65, amount: 10000 }] }, socialSecurity: SSX },
  noTax('SD', 'South Dakota'),
  noTax('TN', 'Tennessee'),
  noTax('TX', 'Texas'),
  { code: 'UT', name: 'Utah', brackets: same([[0, 4.5]]), stdDeduction: z, exemption: z, retirementExclusion: EX, socialSecurity: { kind: 'taxedAboveAgi', agi: sd(54000, 90000) }, notes: 'Utah taxpayer and retirement credits simplified.' },
  { code: 'VT', name: 'Vermont', brackets: { single: b([[0, 3.35], [49400, 6.6], [119700, 7.6], [249700, 8.75]]), mfj: b([[0, 3.35], [82500, 6.6], [199450, 7.6], [304000, 8.75]]) }, stdDeduction: sd(7650, 15300), exemption: sd(5300, 10600), retirementExclusion: EX, socialSecurity: { kind: 'taxedAboveAgi', agi: sd(50000, 65000) } },
  { code: 'VA', name: 'Virginia', brackets: same([[0, 2], [3000, 3], [5000, 5], [17000, 5.75]]), stdDeduction: sd(8750, 17500), exemption: sd(930, 1860), retirementExclusion: EX, socialSecurity: SSX, notes: 'Age deduction (65+, income-tested) not yet modeled.' },
  { ...noTax('WA', 'Washington'), notes: 'Taxes only large capital gains (7%/9%); wages and retirement income untaxed.' },
  { code: 'WV', name: 'West Virginia', brackets: same([[0, 2.22], [10000, 2.96], [25000, 3.33], [40000, 4.44], [60000, 4.82]]), stdDeduction: z, exemption: sd(2000, 4000), retirementExclusion: EX, socialSecurity: SSX },
  { code: 'WI', name: 'Wisconsin', brackets: { single: b([[0, 3.5], [15110, 4.4], [51950, 5.3], [332720, 7.65]]), mfj: b([[0, 3.5], [20150, 4.4], [69260, 5.3], [443630, 7.65]]) }, stdDeduction: sd(13960, 25840), exemption: sd(700, 1400), retirementExclusion: { kind: 'perPerson', tiers: [{ minAge: 67, amount: 24000 }] }, socialSecurity: SSX },
  noTax('WY', 'Wyoming'),
  { code: 'DC', name: 'District of Columbia', brackets: same([[0, 4], [10000, 6], [40000, 6.5], [60000, 8.5], [250000, 9.25], [500000, 9.75], [1000000, 10.75]]), stdDeduction: sd(16100, 32200), exemption: z, retirementExclusion: EX, socialSecurity: SSX },
];

export const STATE_BY_CODE: Record<string, StateTax> = Object.fromEntries(STATES.map((s) => [s.code, s]));

// NYC resident income tax (unchanged since 2017), applied to NY taxable income.
export const NYC_BRACKETS: Record<FilingStatus, Bracket[]> = {
  single: b([[0, 3.078], [12000, 3.762], [25000, 3.819], [50000, 3.876]]),
  mfj: b([[0, 3.078], [21600, 3.762], [45000, 3.819], [90000, 3.876]]),
};
