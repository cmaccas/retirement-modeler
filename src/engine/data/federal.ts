import type { Bracket, FilingStatus } from '../types';

/** Base year for all tax data. Thresholds are inflated from here. */
export const BASE_YEAR = 2026;

// IRS Rev. Proc. 2025-32 (tax year 2026, incl. One Big Beautiful Bill amendments)
export const FED_BRACKETS: Record<FilingStatus, Bracket[]> = {
  single: [
    { over: 0, rate: 0.1 },
    { over: 12400, rate: 0.12 },
    { over: 50400, rate: 0.22 },
    { over: 105700, rate: 0.24 },
    { over: 201775, rate: 0.32 },
    { over: 256225, rate: 0.35 },
    { over: 640600, rate: 0.37 },
  ],
  mfj: [
    { over: 0, rate: 0.1 },
    { over: 24800, rate: 0.12 },
    { over: 100800, rate: 0.22 },
    { over: 211400, rate: 0.24 },
    { over: 403550, rate: 0.32 },
    { over: 512450, rate: 0.35 },
    { over: 768700, rate: 0.37 },
  ],
};

export const FED_STD_DEDUCTION: Record<FilingStatus, number> = { single: 16100, mfj: 32200 };

/** Additional standard deduction per person age 65+ (2026). */
export const FED_AGE65_ADDITIONAL: Record<FilingStatus, number> = { single: 2050, mfj: 1650 };

/** Temporary senior deduction (OBBBA), tax years 2025–2028. Not indexed. */
export const SENIOR_DEDUCTION = {
  amountPerPerson: 6000,
  phaseoutStart: { single: 75000, mfj: 150000 } as Record<FilingStatus, number>,
  phaseoutRate: 0.06,
  lastYear: 2028,
};

// Long-term capital gains / qualified dividends (2026): rate applies above `over` (taxable income)
export const LTCG_BRACKETS: Record<FilingStatus, Bracket[]> = {
  single: [
    { over: 0, rate: 0 },
    { over: 49450, rate: 0.15 },
    { over: 545500, rate: 0.2 },
  ],
  mfj: [
    { over: 0, rate: 0 },
    { over: 98900, rate: 0.15 },
    { over: 613700, rate: 0.2 },
  ],
};

/** Net Investment Income Tax — thresholds are statutory and NOT indexed. */
export const NIIT = { rate: 0.038, threshold: { single: 200000, mfj: 250000 } as Record<FilingStatus, number> };

/** Social Security benefit taxation — statutory, NOT indexed. */
export const SS_THRESHOLDS: Record<FilingStatus, { base: number; adjusted: number }> = {
  single: { base: 25000, adjusted: 34000 },
  mfj: { base: 32000, adjusted: 44000 },
};

// IRS Notice 2025-67 (2026 plan limits)
export const LIMITS_401K = {
  employee: 24500,
  catchUp50: 8000,
  catchUp60to63: 11250,
  /** SECURE 2.0: catch-ups must be Roth if prior-year FICA wages exceed this (indexed). */
  rothCatchUpWageThreshold: 150000,
  /** §415(c) annual additions limit: employee (excl. catch-up) + employer. */
  totalAdditions: 72000,
};

/** IRS rounds indexed limits down: 401(k)/catch-up to $500, §415(c) to $1,000. */
export function roundLimit(value: number, step: number): number {
  return Math.floor(value / step) * step;
}

/** RMD start age for people born 1960 or later (SECURE 2.0). */
export const RMD_START_AGE = 75;

/** IRS Uniform Lifetime Table (2022+), distribution period by age. */
export const UNIFORM_LIFETIME: Record<number, number> = {
  72: 27.4, 73: 26.5, 74: 25.5, 75: 24.6, 76: 23.7, 77: 22.9, 78: 22.0, 79: 21.1,
  80: 20.2, 81: 19.4, 82: 18.5, 83: 17.7, 84: 16.8, 85: 16.0, 86: 15.2, 87: 14.4,
  88: 13.7, 89: 12.9, 90: 12.2, 91: 11.5, 92: 10.8, 93: 10.1, 94: 9.5, 95: 8.9,
  96: 8.4, 97: 7.8, 98: 7.3, 99: 6.8, 100: 6.4, 101: 6.0, 102: 5.6, 103: 5.2,
  104: 4.9, 105: 4.6, 106: 4.3, 107: 4.1, 108: 3.9, 109: 3.7, 110: 3.5, 111: 3.4,
  112: 3.3, 113: 3.1, 114: 3.0, 115: 2.9, 116: 2.8, 117: 2.7, 118: 2.5, 119: 2.3, 120: 2.0,
};

export function rmdDivisor(age: number): number {
  if (age < 72) return Infinity;
  return UNIFORM_LIFETIME[Math.min(120, Math.floor(age))];
}
