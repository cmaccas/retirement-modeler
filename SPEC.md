# Retirement Modeler — Phase 1 Spec

Goal: a public, static web tool (Netlify) that shows whether Traditional or Roth 401(k)
contributions leave a person better off, given where they live now, where they retire,
their income, and what they do with the tax savings from Traditional contributions.

Phase 1 = deterministic (fixed returns). Monte Carlo is planned for a later phase.

---

## 1. The core comparison

Every strategy is simulated year by year from current age to end age, with identical
inputs except the Traditional/Roth split.

**Equal take-home cost.** Each strategy contributes the same *pre-tax-dollar amount*
to the 401(k). Traditional contributions lower this year's taxes, so the Traditional
saver has more take-home pay than the Roth saver. That difference ("the tax savings")
is handled by the **extra-money rule**:

| Option | Effect |
|---|---|
| Invest in taxable brokerage (0–100%) | That share goes into a taxable account; dividends are taxed yearly, gains when sold |
| Spend the rest | Leaves the model (reported as "consumed") |

Strategies in Phase 1: **All Traditional**, **All Roth**, and an optional **Custom split**
(X% Roth).

## 2. Inputs

**Household**: filing status (single / married filing jointly), current age, retirement
age, end age (planning horizon).

**Income**: salary (today), annual raise %.

**Contributions**: employee contribution as % of salary or "max out"; catch-up
contributions at 50+ (and the 60–63 super catch-up) when maxing; employer match
(matches X% of your contributions up to Y% of salary; always pre-tax; employee + employer capped at the §415(c) limit, $72,000 in 2026); existing balances (Traditional, Roth, taxable
+ its cost basis).

**Location**: current state + local tax (none / NYC / custom flat %), retirement state +
local tax. Retirement move happens at retirement age.

**Markets**: nominal return before and during retirement, inflation, taxable-account
dividend yield (treated as qualified).

**Retirement**: desired annual spending (today's dollars, after tax), Social Security
benefit (today's dollars) and claiming age, withdrawal order (see §4).

**Tax-law scenario**: multiplier on federal rates in retirement (1.0 = today's law),
whether brackets index with inflation (default yes).

**Legacy**: heirs' tax rate on inherited Traditional balances (default 24%). Taxable
accounts get a step-up in basis by default (toggle to tax unrealized gains as if sold in one
year in the retirement state); Roth passes tax-free.

## 3. Tax engine (per year, per strategy)

All dollar thresholds start at 2026 values and grow with inflation (except statutory
fixed ones: Social Security taxation thresholds, NIIT thresholds).

**Federal**
1. AGI = wages − Traditional deferrals + Traditional withdrawals + qualified dividends +
   realized long-term gains + taxable portion of Social Security.
2. Social Security taxable portion: standard provisional-income formula
   (50% / 85% tiers; $25k/$34k single, $32k/$44k MFJ, not indexed).
3. Deduction = standard deduction + age-65 additional + the temporary senior deduction
   ($6,000 per person 65+, 2025–2028 only, phased out at 6% above $75k/$150k MAGI).
4. Ordinary brackets on ordinary taxable income; qualified dividends and gains stacked
   on top at 0/15/20%.
5. Net Investment Income Tax 3.8% above $200k / $250k MAGI.
6. Retirement-phase federal tax × tax-law multiplier.

**State** (all 50 + DC, Tax Foundation 2026 table)
- Starts from federal AGI; subtracts state standard deduction and personal exemptions;
  applies state brackets (all income treated as ordinary).
- Social Security excluded except in states that tax it (CO, CT, MN, MT, NM, RI, UT, VT —
  modeled simply as taxing the federally taxable portion; their exemptions are a
  Phase 2 refinement).
- Retirement-income exclusions applied to Traditional withdrawals (e.g., IL, IA, MS, PA
  full; NY $20k at 59½; GA, CO, DE, AL, SC, KY, NJ partial).
- Pennsylvania special case: 401(k) contributions are not deductible.

**Local**: NYC brackets on NY taxable income, or a custom flat % on state AGI.

**New York supplemental tax** (added Phase 2): above $107,650 of NY AGI the benefit of
lower brackets is recaptured, phased in over $50,000 of AGI per tier, so high earners pay
their top bracket rate on all taxable income (flat 10.9% above $25M AGI).

**Known simplifications**: no tax
credits (child, earned income, state credits), state personal-exemption credits ignored,
no itemized deductions, FICA ignored (identical across strategies), no state-specific
indexing schedules.

## 4. Simulation

**Working years** (age < retirement age)
1. Salary grows; contribution = % × salary (or max limits, indexed and rounded down to $500 like the IRS); split per strategy.
   SECURE 2.0: catch-up contributions must be Roth when prior-year wages > $150k (indexed).
2. Employer match → Traditional.
3. Tax computed for each strategy (including taxable-account dividends).
4. Extra take-home vs the All-Roth baseline → invested/spent per the extra-money rule.
5. Balances grow at the pre-retirement return; taxable account grows by price return +
   dividends (dividend taxes paid from take-home).

**Retirement years**
1. Social Security starts at claiming age (inflation-indexed).
2. Required minimum distributions from Traditional at 75 (Uniform Lifetime Table).
3. Withdraw to meet the after-tax spending target, solving taxes by search:
   RMD → (optional) fill Traditional to top of a chosen federal bracket → taxable →
   Traditional → Roth. Surplus RMD cash is reinvested in taxable.
4. If all accounts run out, record the depletion age.

## 5. Outputs

- After-tax net worth by year (real, today's dollars) per strategy; after-tax means
  Traditional × (1 − heirs' rate) + Roth + taxable (Phase 1 ignores embedded gains, per the step-up).
- Traditional's yearly tax savings (this year, $/month, career average and total): the amount
  to invest in the brokerage account for the result to hold.
- Headline: Roth vs Traditional difference at end age ($ and %), depletion age if any.
- Annual taxes paid by year per strategy and lifetime totals.
- Retirement-state comparison: Roth advantage for every retirement state, given your
  current state.
- Year-by-year table view.
- (Phase 2) Saved scenarios, compared side by side (stored in the visitor's browser).
- (Phase 2) Sensitivity chart: each key input moved down/up one at a time, showing the
  resulting Roth advantage; rows sorted by swing.
- (Phase 2) Heatmap of Roth advantage for all 51 × 51 work-state × retirement-state pairs,
  computed in a web worker.

## 6. Roadmap

- Phase 2 (done): NY recapture, saved-scenario comparison, sensitivity chart, work×retirement
  state heatmap. Hosting moved to GitHub Pages (Netlify account blocked by credits).
- Phase 2b: Roth IRA / backdoor Roth as an extra-money option, Roth conversions in
  low-income years, state Social Security exemption detail, remaining state retirement breaks
  (ME, VA, HI).
- Phase 3: **Monte Carlo returns** (historical bootstrap + lognormal), success-probability
  bands.
- Ongoing: annual tax-data refresh (IRS Rev. Proc., Tax Foundation state table).

## 7. Data sources (2026)

- IRS Rev. Proc. 2025-32 / IR-2025-103: brackets, standard deduction ($16,100 / $32,200).
- IRS Notice 2025-67: 401(k) $24,500, catch-up $8,000, 60–63 $11,250.
- LTCG 0/15/20% thresholds: $49,450 / $545,500 single; $98,900 / $613,700 MFJ.
- Tax Foundation, State Individual Income Tax Rates and Brackets 2026.
- NYC resident rates 3.078%–3.876%.

---

# Savings tool (`/savings/`)

Compares where to keep cash by **after-tax yield**, for the visitor's income, filing status
and location.

**Options and tax treatment**
| Option | Federal | State / local |
|---|---|---|
| High-yield savings / CD | Taxed | Taxed |
| Treasury bills (direct) | Taxed | Exempt |
| Treasury / government money market fund | Taxed | Exempt for the fund's U.S.-government share; CA, CT, NY require ≥50% or nothing is exempt |
| National muni money market | Exempt | Taxed (except IN) |
| In-state muni money market | Exempt | Exempt (except IL, IA, OK, WI) |
| I bonds | Deferred to cash-out | Exempt; $10k/yr limit, 1-yr lock, 3-month interest penalty under 5 years |

**Method**: interest is stacked on top of salary; tax = tax(with interest) − tax(without),
using the shared engine (incl. NIIT and NY recapture). Monthly compounding; each year's tax is
paid from the account. Outputs: marginal rate on bank interest (fed/state/local), after-tax
yield, savings-account-equivalent yield, balance after N years, taxes paid, months to goal.

Yields are user inputs; defaults are late-2026 typical values and need periodic refresh.

The visitor's filing status, income and location are shared between tools via localStorage.

---

# ESPP tool (`/espp/`)

Defaults match the owner's plan: 10% discount, 3-month offering/purchase periods, lookback,
6-month required hold after purchase, 10% contribution.

**Mechanics**: one year of purchases. Purchase price = (1 − discount) × (lookback ? min(start,
end) : end). §423 $25,000 limit on stock bought per calendar year, valued at offering-start
price (excess contributions refunded).

**Sale strategies**: sell as soon as allowed (purchase + required hold); hold 1 year after
purchase (13 months, long-term); hold for a qualifying disposition (> 2 years from offering
start and > 1 year from purchase).

**Taxes** (shared engine, incl. state/NYC): disqualifying → spread at purchase is ordinary
(wage) income, rest short/long-term by holding time. Qualifying → ordinary = min(actual gain,
discount × offering-start price), rest long-term; no ordinary income on a loss. Capital losses
net against gains, then up to $3,000 against ordinary income (no carryforward). No FICA.

**Outcomes**: 2,000 seeded lognormal monthly price paths from expected return and volatility;
per strategy: median, 10th/90th percentile, chance of loss, flat-price result, breakeven drop,
median return and annualized return (money held ≈ half a period + time to sale). Plus a
deterministic chart of after-tax profit vs. the stock's move between purchase and sale.
