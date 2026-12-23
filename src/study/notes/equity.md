# Equities

Exam weight 10-15%. Six modules in the 2027 outline. Checked December 23, 2026.
Status marks and rules: see `README.md`. Worked examples use fictional figures.

## Source keys

"Extract" means the passage was read through a search extract, not on the full page.

| Key | Source |
|---|---|
| DAM-13 to DAM-32 | Damodaran, "Investment Valuation" 2nd edition chapters, relevant passages: 13 dividends, 14 FCFE, 15 FCFF, 17 multiples, 18 earnings multiples, 19 book value multiples, 20 revenue multiples, 24 private companies, 32 EVA |
| DAM-N | Damodaran lecture notes: PEG, model choice, normalized earnings, regressions, growth (extracts) |
| CFAI-R | CFA Institute's public reading summaries: dividend, free cash flow and private company valuation (extracts) |
| FAJ | Fuller and Hsia, "A Simplified Common Stock Valuation Model" (1984, extract) |
| CFI, OMNI, FID, FOOL, SCHW | Free explainers: Corporate Finance Institute, Omni Calculator, Fidelity, Motley Fool, Schwab (extracts) |
| MS | Morgan Stanley, "Valuation Multiples" (extract) |
| MERC, PB, MARC | Valuation firms: Mercer Capital, Porte Brown, Marcum (extracts) |
| TOP, FTI, FORV | Discounts and premiums: Toptal, FTI Consulting, Forvis Mazars (extracts) |
| VT | Virginia Tech open strategy textbook (extract) |
| WILEY | Publisher excerpts from valuation textbooks at oreilly.com (extracts) |
| IRS | IRS job aid on marketability discounts (extract) |
| FP | French and Poterba on Japanese and US share prices (extract) |
| CHUE | Chue (2015) on price-to-book across countries (abstract, extract) |
| JFE | Journal of Financial Education paper on harmonic means (extract) |
| WIKI | Wikipedia article on the named topic (only ever a second source) |

Exam-prep pages came up in searches. No entry rests on them and nothing was taken from them.

---

## 1. Applications and processes

**EQ-AP1 [confirmed]** **Intrinsic value.** What the asset is worth to someone who fully understands its features. Price can
differ from it. *WIKI (Business valuation, Intrinsic value), MARC.*

**EQ-AP2 [derived]** **Sources of mispricing.** Perceived mispricing has two parts: a real market error and your own valuation error.
`Estimate - price = (true value - price) + (estimate - true value)`
Arithmetic. *DAM-13 makes the same point: the market may be wrong, or you may be.* A gap pays only if price moves toward value.

**EQ-AP3 [confirmed]** **Going concern and liquidation value.** Going concern value assumes the business continues. Liquidation value assumes the assets are sold
off. A forced sale usually brings less than an orderly one. *MERC, PB, WIKI (Going concern).*

**EQ-AP4 [confirmed]** **Definitions of value.** Fair market value: willing buyer and seller, informed, not forced. Investment
value: worth to one particular buyer, synergies included. Fair value for reporting: an exit price between market
participants. For public shares, intrinsic value is the usual target. *WIKI (Business valuation, Fair market value), MARC.*

**EQ-AP5 [confirmed]** **Industry structure.** Porter's five forces: rivalry, new entrants, substitutes, supplier power, buyer
power. Strong forces hold down profitability. *VT, WIKI (Porter's five forces), DAM-19.*

**EQ-AP6 [confirmed]** **Absolute and relative models.** Absolute models find value from the company's own cash flows or assets. Relative models compare its
multiple with similar companies. Relative value can be wrong if the whole group is mispriced. *DAM-17, WIKI (Valuation
using multiples).*

**EQ-AP7 [derived]** **Sum of the parts.** Sum of the parts and the conglomerate discount: see `CORP-CR11`. The method suits companies whose units
differ in growth and risk.

**EQ-AP8 [confirmed]** **Choosing a model.** It should fit the company, the data available and the purpose, including whether
the buyer gets control. *CFAI-R, DAM-24, DAM-N.*

---

## 2. Discounted dividend valuation

**EQ-DD1 [confirmed]** **When a dividend model fits.** The company pays them, policy follows profit, and the investor has no control.
*CFAI-R, DAM-13.*

**EQ-DD2 [confirmed]** **Finite holding period.** Value is the present value of the dividends received plus the present value of
the expected selling price. *DAM-13, WIKI (Dividend discount model).*

**EQ-DD3 [confirmed]** **Gordon growth model.** `V0 = D1 / (r - g)`, with `D1 = D0 x (1 + g)`. Needs r above g, and constant growth
forever. *DAM-13, WIKI (Gordon growth model), CFAI-R.*

**EQ-DD4 [confirmed]** **Where Gordon growth fits.** Fits stable, mature payers growing no faster than the economy. Weakness: small changes in r or g move
value a lot. *DAM-13, WIKI (Dividend discount model).*

**EQ-DD5 [confirmed]** **Preferred shares.** Fixed-rate perpetual preferred, not callable. `V0 = D / r`. *CFAI-R, WIKI (Gordon growth model, zero
growth case).*

**EQ-DD6 [derived]** **Implied growth and required return.** Rearranging DD3: `g = r - D1/P0` and `r = D1/P0 + g`.
*DAM-13 solves for implied growth the same way.*

**EQ-DD7 [confirmed]** **Growth opportunities (PVGO).** `V0 = E1 / r + PVGO`. The first term is the value with no
growth and all earnings paid out. *WIKI (PVGO), DAM-32 (value split between existing assets and future growth).*

**EQ-DD8 [derived]** **Splitting the leading P/E.** `P0 / E1 = 1/r + PVGO/E1`. Divide DD7 by E1.

**EQ-DD9 [confirmed]** **Justified P/E.** Justified P/E from Gordon, with b the share of earnings kept.
`Leading = (1 - b) / (r - g)` and `Trailing = (1 - b) x (1 + g) / (r - g)`
Trailing is always leading times (1 + g). *DAM-18, CFI.*

**EQ-DD10 [confirmed]** **Company life stages.** Growth: high growth, heavy investment, low payout. Transition: growth slows, payout
rises. Maturity: growth near the economy's rate and return on equity near the cost of equity. *DAM-13, DAM-15, DAM-N,
WIKI (Sustainable growth rate) for returns moving toward the industry's.*

**EQ-DD11 [confirmed]** **Two-stage dividend model.** Value high-growth dividends one by one, then add a terminal value:
`TV_n = D_(n+1) / (r - gL)`, discounted n years. Growth drops all at once. *DAM-13, WIKI (Dividend discount model).*

**EQ-DD12 [confirmed]** **H-model.** Growth falls in a straight line from gS to gL.
`V0 = [D0 x (1 + gL) + D0 x H x (gS - gL)] / (r - gL)`
H is **half** the length of the decline. It is an approximation, better when the decline is short and gS is not far above
gL. *FAJ, DAM-13, CFI.*

**EQ-DD13 [derived]** **Return from the H-model.** `r = (D0 / P0) x [(1 + gL) + H x (gS - gL)] + gL`. Rearranged DD12.

**EQ-DD14 [confirmed]** **Three-stage dividend model.** High growth, a decline, then stable growth. Most flexible, most inputs.
*DAM-13, FAJ (compares the H-model with it).*

**EQ-DD15 [confirmed]** **Choosing a dividend model.** Stable: Gordon. High growth that will end sharply, such as a patent
expiry: two-stage. Growth already fading: H-model. Young with a long path: three-stage. Uneven dividends: spreadsheet.
*DAM-13, DAM-N.*

**EQ-DD16 [confirmed]** **Terminal value.** Gordon growth, or a multiple times the forecast fundamental in that year. *DAM-13,
WIKI (Terminal value).*

**EQ-DD17 [confirmed]** **Sustainable growth.** `g = b x ROE`. Holds with steady capital structure and no new shares.
*DAM-13, DAM-N, WIKI (Sustainable growth rate).*

**EQ-DD18 [derived]** **Sustainable growth with DuPont.** `g = retention x net margin x asset turnover x equity multiplier`. DD17 with ROE split.

**EQ-DD19 [derived]** **Reading the result.** Estimate above price: looks undervalued. Below: overvalued. Close: fairly valued, allowing
for error in the inputs.

### Worked example

Gordon: D0 2.00, g 5%, r 9%. Value 2.10 / 0.04 = 52.50. At a price of 60, implied g = 9% - 2.10/60 = 5.5%.
Two-stage: D0 1.00, 20% for two years, then 5%, r 10%. D1 1.20, D2 1.44, TV2 = 1.512 / 0.05 = 30.24.
Value = 1.20/1.10 + 31.68/1.21 = 27.27.
H-model: D0 1.00, growth from 12% to 4% over eight years, r 10%. (1.04 + 1.00 x 4 x 0.08) / 0.06 = 22.67.

### Traps

- D0 or D1? Gordon uses next year's dividend.
- H is half the transition. Eight years of decline means H = 4.
- The terminal value uses the first dividend of the new stage but is discounted from the year before it.
- PVGO uses E1. If a question gives trailing earnings, grow them first.

---

## 3. Free cash flow valuation

**EQ-FC1 [confirmed]** **FCFF and FCFE.** FCFF goes to all capital providers: discount at WACC to get firm value, then subtract debt. FCFE goes
to shareholders: discount at the cost of equity to get equity value. *DAM-14, DAM-15, WIKI (FCFE).*

**EQ-FC2 [confirmed]** **Free cash flow or dividends.** Prefer free cash flow to dividends when the company pays none, pays far from what it could, or the
buyer gets control. *CFAI-R, DAM-14, DAM-N.*

**EQ-FC3 [confirmed]** **Choosing FCFF or FCFE.** FCFF fits high or changing debt, or negative FCFE. FCFE is simpler when debt is stable. *DAM-15,
DAM-N, CFAI-R.*

**EQ-FC4 [confirmed]** **FCFF from net income.** `FCFF = NI + noncash charges + interest x (1 - t) - FCInv - WCInv` *DAM-15, CFAI-R,
OMNI.*

**EQ-FC5 [confirmed]** **FCFF from operating cash flow.** From cash flow from operations (US GAAP, interest paid in CFO).
`FCFF = CFO + interest x (1 - t) - FCInv` CFO already has noncash charges and working capital in it. *CFAI-R, OMNI.*

**EQ-FC6 [confirmed]** **FCFF from EBIT.** `FCFF = EBIT x (1 - t) + depreciation - FCInv - WCInv` *DAM-15, CFAI-R.*

**EQ-FC7 [derived]** **FCFF from EBITDA.** `FCFF = EBITDA x (1 - t) + depreciation x t - FCInv - WCInv`. Substitute EBIT = EBITDA -
depreciation in FC6. Only the tax saving on depreciation is added.

**EQ-FC8 [confirmed]** **FCFE from FCFF.** `FCFE = FCFF - interest x (1 - t) + net borrowing` *DAM-15, WIKI (FCFE).* With
preferred shares, their dividends also come off FCFE. *DAM-15.*

**EQ-FC9 [derived]** **FCFE from operating cash flow.** `FCFE = CFO - FCInv + net borrowing`. FC5 into FC8: the interest terms cancel.

**EQ-FC10 [confirmed]** **FCFE with a target debt ratio.** Forecasting FCFE with a target debt ratio (DR).
`FCFE = NI - (1 - DR) x (FCInv - depreciation) - (1 - DR) x WCInv`
Debt pays its share of new investment. *DAM-14, WIKI (FCFE).*

**EQ-FC11 [derived]** **Dividends and free cash flow.** Uses of cash do not change free cash flow. Dividends, buybacks and share issues leave FCFF and FCFE
alone. New debt raises FCFE this year and lowers it later through interest. FCFF does not change. From FC4 and FC8.

**EQ-FC12 [confirmed]** **Weak stand-ins for cash flow.** EBITDA ignores tax, capital spending and working capital. Net income ignores noncash
charges and investment. *DAM-15, MS.*

**EQ-FC13 [confirmed]** **Single-stage value.** `Firm value = FCFF1 / (WACC - g)` and `Equity value = FCFE1 / (r - g)` *DAM-14, DAM-15.*

**EQ-FC14 [confirmed]** **Multi-stage models.** Two and three stages work like the dividend versions. Growth may apply to sales or earnings, with
investment tied to sales growth, instead of directly to free cash flow. *DAM-14, DAM-15.*

**EQ-FC15 [derived]** **Terminal value from a multiple.** Forecast earnings in year n times the P/E expected then, discounted n
years. Same logic as DD16.

**EQ-FC16 [derived]** **Sensitivity analysis.** Sensitivity analysis shows how value moves with each input. Growth and the discount rate usually
matter most, because terminal value depends on their gap (FC13).

**EQ-FC17 [confirmed]** **When the models agree.** FCFE and dividend models agree if all FCFE is paid out. They differ when payout is above or below
FCFE. *DAM-14, WIKI (FCFE, which separates cash paid from cash available).*

### Worked example

Net income 120, depreciation 40, interest 20, tax 25%, capital spending 60, working capital up 10, net borrowing 25.

- From net income: 120 + 40 + 15 - 60 - 10 = 105.
- EBIT = 120/0.75 + 20 = 180. From EBIT: 135 + 40 - 60 - 10 = 105. EBITDA 220: 165 + 10 - 60 - 10 = 105.
- CFO = 120 + 40 - 10 = 150. From CFO: 150 + 15 - 60 = 105.
- FCFE = 105 - 15 + 25 = 115. From CFO: 150 - 60 + 25 = 115.

### Traps

- Add back after-tax interest, not the full amount.
- From EBITDA, add depreciation times the tax rate, not depreciation.
- FCFF with WACC, FCFE with the cost of equity. Never mix them.
- Subtract debt only from an FCFF value.

---

## 4. Market-based valuation: multiples

**EQ-MB1 [confirmed]** **Comparables and forecast fundamentals.** Two ways to use a multiple. Comparables: similar assets should sell at similar prices. Forecast
fundamentals: work out the multiple a cash flow model supports. *DAM-17, DAM-18, WIKI (Valuation using multiples).*

**EQ-MB2 [confirmed]** **Price to earnings.** For: earnings drive value, widely used. Against: meaningless when negative, swings with the
cycle, bends with accounting choices. Trailing uses the past four quarters, leading uses the forecast. *DAM-17, DAM-18,
WIKI (P/E).*

**EQ-MB3 [confirmed]** **Price to book.** For: usually positive when earnings are not, steadier, useful for financial companies. Against:
misses many intangibles, distorted by accounting and buybacks. *DAM-19, WIKI (P/B).*

**EQ-MB4 [confirmed]** **Price to sales.** For: sales are always positive, steadier and harder to manipulate. Against: ignores costs, and
sets an equity price against sales that debt also helped fund. *DAM-20, WIKI (P/S).*

**EQ-MB5 [confirmed]** **Price to cash flow.** For: harder to manipulate than earnings, less affected by depreciation choices. Against:
definitions differ, and working capital timing moves it. *CFI, OMNI, WIKI (Price-to-cash flow).*

**EQ-MB6 [derived]** **Measuring cash flow.** Earnings plus noncash charges is a rough cash flow figure: it leaves out working capital changes.
CFO includes them. FCFE also takes off investment. From FC4 and FC9.

**EQ-MB7 [confirmed]** **Dividend yield.** For: part of total return. Against: ignores price gains, and a high yield can warn of
a cut. *FOOL, SCHW, WIKI (Dividend yield).*

**EQ-MB8 [confirmed]** **Underlying earnings.** Underlying earnings leave out one-off items, so the figure reflects what can continue. *DAM-17,
DAM-18, DAM-32.*

**EQ-MB9 [confirmed]** **Normalized earnings.** Average EPS: past EPS over a cycle. Average ROE: average ROE
times current book value per share. The second allows for growth in the company's size. *DAM-N, WIKI (CAPE, for averaging
over the cycle).*

**EQ-MB10 [confirmed]** **Molodovsky effect.** P/E looks high at the bottom of a cycle and low at the top. *CFI, FAJ digest of
Penman's study (extract).*

**EQ-MB11 [derived]** **Earnings yield.** Earnings yield, E/P. It can still be ranked when earnings are zero or negative, and a high figure
means cheap. P/E breaks down there because it flips sign.

**EQ-MB12 [confirmed]** **Justified P/B.** `P/B = (ROE - g) / (r - g)`. Above 1 only if ROE is above r. *DAM-19, CFI.*

**EQ-MB13 [confirmed]** **Justified P/S.** `P/S = net margin x (1 - b) x (1 + g) / (r - g)`. Margin is the main driver.
*DAM-20, WIKI (P/S, on margins).*

**EQ-MB14 [derived]** **What drives justified multiples.** Higher expected growth and lower risk raise every justified price multiple. Dividend yield is
the reverse: `D0/P0 = (r - g) / (1 + g)`, so it falls with growth. From DD3.

**EQ-MB15 [confirmed]** **Predicted P/E from a regression.** Predicted P/E from a cross-sectional regression on growth, payout and risk. Actual P/E below
predicted looks cheap. Limits: fits that sample and date, coefficients shift, inputs are correlated, link may not be linear.
*DAM-18, DAM-N. Same author, but the limits are standard regression properties: WIKI (Multicollinearity).*

**EQ-MB16 [confirmed]** **PEG ratio.** `P/E / growth in percent`. Lower looks cheaper. Limits: assumes a straight-line link, ignores
risk and how long growth lasts. *DAM-18, DAM-N, FOOL, WIKI (PEG).*

**EQ-MB17 [confirmed]** **Choosing comparables.** Pick peers with similar business, growth, risk and cash flows. A lower multiple is not
cheap if fundamentals are weaker. *DAM-17, WIKI (Valuation using multiples).*

**EQ-MB18 [confirmed]** **Enterprise value.** `EV = market value of common + preferred + debt + minority interest - cash and short-term investments`
*MS, WIKI (Enterprise value).*

**EQ-MB19 [confirmed]** **EV/EBITDA.** For: compares companies with different debt or depreciation methods, usually positive.
Against: ignores working capital and capital spending. *DAM-18, MS, WIKI (EV/EBITDA).*

**EQ-MB20 [confirmed]** **Multiples across countries.** Across countries, multiples differ through accounting, growth, risk, interest rates and inflation.
Higher inflation tends to lower P/E. *FP, CHUE, DAM-17, DAM-18.*

**EQ-MB21 [confirmed]** **Momentum indicators.** Earnings surprise: actual less expected EPS. Standardized unexpected earnings
(SUE): the surprise over a standard deviation. Relative strength: share performance against an index. *WIKI (Earnings
surprise, Relative strength), FID, CFI.* Prices tend to drift the way of the surprise. *WIKI (PEAD), Bernard and Thomas as
cited there.*

**EQ-MB22 [confirmed]** **Averaging multiples.** The arithmetic mean is pulled up by large multiples. The harmonic mean gives them less
weight. The weighted harmonic mean equals a portfolio's total value over total earnings. The median is little moved by
outliers. *WIKI (Harmonic mean), JFE, DAM-17 (median and outliers).*

**EQ-MB23 [confirmed]** **Two versions of SUE.** SUE has two versions. One divides by the standard deviation of past surprises, the other by the
spread of analyst forecasts. A question must say which. *QuantConnect after Foster, Olsen and Shevlin, Wikipedia (Earnings surprise), Hsu (2002)
(search extracts, December 23, 2026).*

**EQ-MB24 [confirmed]** **Harmonic mean and outliers.** The harmonic mean plays down large outliers but gives extra weight to very small values. *DataCamp, Erasmus
University paper ERS-2006-011 (search extracts, December 23, 2026), and simple arithmetic.*

### Worked example

Average ROE 12%, book value 25 per share: normalized EPS 3.00. At a price of 45, P/E is 15.
Two stocks with P/Es of 10 and 40. Arithmetic mean 25, harmonic 2 / (0.10 + 0.025) = 16.
Weights 75% and 25%: 1 / (0.075 + 0.00625) = 12.3.

### Traps

- Peers' trailing P/E goes with trailing EPS. Never cross trailing and leading.
- P/S uses the margin on current sales, so (1 + g) appears.
- EV multiples price the whole company. Subtract debt and preferred, and add cash, to reach equity.
- PEG uses growth as a whole number: 12% is 12.

---

## 5. Residual income valuation

**EQ-RI1 [confirmed]** **Residual income.** `RI = net income - cost of equity x opening book equity`, or
`(ROE - r) x opening book equity`. A profitable company can have negative RI. *WIKI (Residual income valuation), DAM-32
(equity EVA).*

**EQ-RI2 [confirmed]** **EVA and MVA.** `EVA = NOPAT - WACC x capital`. `MVA = market value of the company - capital invested`. *DAM-32,
WIKI (EVA, MVA).*

**EQ-RI3 [derived]** **Value from residual income.** `V0 = B0 + sum of RI_t / (1 + r)^t`. *Formula: WIKI (Residual income valuation). It
follows from discounted dividends plus clean surplus: dividend = opening book + net income - closing book.*

**EQ-RI4 [derived]** **Constant growth residual income.** `V0 = B0 + (ROE - r) x B0 / (r - g)`. RI1 grown forever. Dividing by B0 gives MB12.
If ROE equals r, the share is worth book value.

**EQ-RI5 [derived]** **Growth implied by residual income.** `g = r - (ROE - r) x B0 / (P0 - B0)`. Rearranged RI4 with price as value.

**EQ-RI6 [confirmed]** **Why use residual income.** Value shows up early. Book value counts today, so the terminal value is a smaller part than in
dividend or cash flow models. *WIKI (Residual income valuation), DAM-32 (value as capital in place plus excess returns).*

**EQ-RI7 [derived]** **Persistence of residual income.** Continuing residual income with persistence w, from 0 to 1. If RI in year T fades by w each year after:
`Value at T-1 = RI_T / (1 + r - w)`
It is the sum of `RI_T / (1 + r)`, `RI_T x w / (1 + r)^2` and so on. w = 0: gone after year T. w = 1: level forever, `RI_T / r`.
*The persistence idea is Ohlson's, as described in NYU and Exeter papers (extracts).*

**EQ-RI8 [derived]** **Continuing value from a price.** `Present value = (P_T - B_T) / (1 + r)^T`. The premium over book
is the value of later RI, from RI3.

**EQ-RI9 [confirmed]** **Fading returns.** Competition pulls ROE toward the cost of equity, so high RI should shrink unless the company
has lasting advantages. *WIKI (Sustainable growth rate), DAM-19, VT.*

**EQ-RI10 [confirmed]** **Clean surplus.** Book value moves only with earnings and owner transactions. Items sent straight to
other comprehensive income break it, such as currency translation. Fix: use comprehensive income or adjust ROE and book.
*WIKI (Clean surplus), Isidro, O'Hanlon and Young (2006, abstract extract).*

**EQ-RI11 [confirmed]** **When residual income fits.** No dividends, or free cash flow negative for now, with book value that means something.
*WIKI (Residual income valuation), CFAI-R.* It is weaker when clean surplus fails badly or ROE is hard to forecast.

**EQ-RI12 [confirmed]** **Accounting adjustments.** Bring leases onto the balance sheet, treat R&D spending as an asset where it
is one, remove one-off items. *DAM-32, WIKI (EVA).*

**EQ-RI13 [derived]** **Agreement between models.** With consistent forecasts, residual income, dividend and free cash flow models give the same value.
From RI3. *DAM-32 makes the same point for EVA and cash flow.*

**EQ-RI14 [flagged]** What makes persistence high or low (payout, accruals, special items, industry). Traces to Dechow,
Hutton and Sloan (1999), but only exam-prep pages gave the list. The paper needs reading. Searched again December 23, 2026 and left out for good.

### Worked example

Book value 10 per share, ROE 15%, r 10%, no dividends. RI1 = 0.50. Opening book then 11.50, RI2 = 0.575.
Opening book 13.225, RI3 = 0.66125, fading after with w = 0.6. Value at year 2 = 0.66125 / 0.5 = 1.3225.
Value = 10 + 0.50/1.10 + (0.575 + 1.3225)/1.21 = 12.02.

### Traps

- Charge equity on **opening** book value.
- The fade formula gives value one year before the RI in it.
- RI uses net income and the cost of equity. EVA uses NOPAT and WACC.

---

## 6. Private company valuation

**EQ-PV1 [confirmed]** **Private and public companies.** Private and public differ. Private: often smaller, owner-managed, less disclosure, shares hard to
sell, personal and business costs mixed. *DAM-24, CFAI-R.*

**EQ-PV2 [confirmed]** **Reasons to value a company.** Transactions (sale, financing), compliance (tax, financial reporting) and
litigation. The purpose sets the definition of value. *CFAI-R, MARC, WIKI (Business valuation).*

**EQ-PV3 [confirmed]** **Normalized earnings.** Restate owner pay to market level, remove personal costs, move related-party
rent to market, remove one-offs. *DAM-24, WIKI (Business valuation), CFAI-R.*

**EQ-PV4 [confirmed]** **Discount rate for a private company.** Size, little access to capital and an undiversified owner can raise it. *CFAI-R,
DAM-24.*

**EQ-PV5 [derived]** **Models for the required return.** CAPM, expanded CAPM, build-up. See `CORP-CC18`. Beta from listed peers
fits poorly when the company is very small.

**EQ-PV6 [confirmed]** **Three approaches.** Income: present value of future cash. Market: multiples from other companies or
deals. Asset-based: assets less liabilities at current value. *CFAI-R, WIKI (Business valuation), WILEY.*

**EQ-PV7 [confirmed]** **Asset-based approach.** Asset-based fits holding companies, companies worth more broken up, and very small or new ones. It
rarely fits a healthy operating business. *CFAI-R, WILEY.*

**EQ-PV8 [confirmed]** **Capitalized cash flow.** `Firm value = FCFF1 / (WACC - g)`, then subtract debt. Fits steady growth.
*WILEY, DAM-15 (same formula).*

**EQ-PV9 [confirmed]** **Excess earnings method.** Take normalized earnings, subtract a required return on working capital and on
fixed assets, and capitalize what is left as intangibles. Add the three values. *WILEY, CFA Institute blog on intangibles
(extract).*

**EQ-PV10 [confirmed]** **Market methods.** Guideline public company: listed peers' multiples, minority basis. Guideline
transactions: whole-company deals, control basis. Prior transactions: the company's own past share sales, best when recent
and at arm's length. *MERC, WILEY, CFAI-R.*

**EQ-PV11 [confirmed]** **Discount for lack of control.** `DLOC = 1 - 1 / (1 + control premium)` *TOP, FTI.*

**EQ-PV12 [confirmed]** **Discount for lack of marketability.** Bigger when shares are restricted, no listing is likely,
or cash flow is weak. Evidence: restricted stock studies, pre-IPO studies, put option models. *DAM-24, IRS, WIKI (Business
valuation).*

**EQ-PV13 [derived]** **Combining discounts.** Discounts multiply. `Total = 1 - (1 - DLOC) x (1 - DLOM)`. Each one applies to what is left.
*FORV says to multiply, not add.*

**EQ-PV14 [derived]** **Matching the discount.** Match the discount to the starting value. A control value going to a minority holder needs DLOC. A
value from listed peers is already minority, so it does not. From PV10 and PV11.

### Worked example

Reported EBIT 400. Owner pay 350, market 200. Personal costs 50. Rent paid to the owner 80, market 120.
Normalized EBIT = 400 + 150 + 50 - 40 = 560.
Excess earnings: next year's normalized earnings 300. Working capital 500 at 6%, fixed assets 1,500 at 10%.
Left over: 300 - 30 - 150 = 120. Capitalized at 15% less 3% growth: 1,000. Company value 3,000.

### Traps

- Rent **below** market makes profit look too high. The adjustment cuts it.
- Do not add discounts together.
- Transaction multiples already include control.

---

## How Level II tests this topic

Vignettes give several models' inputs at once, so the first job is choosing. Expect: value from a stated model, the return
or growth a price implies, a justified multiple, and a verdict against price. Calculation errors usually come from timing
(D0 or D1, opening or closing book value) or from pairing the wrong rate with a cash flow.
This is my own summary of the public outline, not of any exam.

## Open flags

RI14. It is not used on a card or in a question.
