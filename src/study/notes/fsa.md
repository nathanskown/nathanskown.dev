# Financial Statement Analysis

Exam weight 10-15%. Six modules in the 2027 outline. Checked December 27, 2026.
Status marks and rules: see `README.md`. Worked examples use fictional figures.

## Source keys

"Extract" means the passage was read through a search extract, not on the full page.

| Key | Source |
|---|---|
| IFRS | The IFRS standard itself, free at ifrs.org (2026 issued text): IAS 19, 21, 28, 29, 33, 36 and IFRS 2, 3, 9, 11 |
| KPMG-C | KPMG, "IFRS compared to US GAAP" (2021 edition) |
| KPMG-E | KPMG, "Equity method of accounting" handbook (2026) |
| KPMG-P, KPMG-G | KPMG articles on defined benefit plans, and on goodwill impairment (2022) |
| PWC | PwC Viewpoint: IFRS and US GAAP similarities, expense recognition (2025); diluted EPS guide (extract) |
| DEL | Deloitte DART roadmaps (extract) |
| VT | Varsity Tutors, CPA lesson on translating foreign statements |
| AUB, UH | Auburn and University of Houston lecture notes on translation exposure |
| BIS | Bank for International Settlements: Basel Framework (extract), LCR and NSFR summaries |
| WIKI | Wikipedia article on the named topic (only ever a second source) |
| 10-K | Company filings: Textron 2017 (pensions, read in full); extracts from EMC Insurance (trade ratios), Selective (GAAP ratios), Nu Skin, Avon and Brink's (high inflation), Clorox and Bausch + Lomb (organic growth) |
| UBPR | FFIEC bank performance report user guide (extract) |
| RSST | Richardson, Sloan, Soliman and Tuna, accrual reliability paper (2004 version) |
| CFA-BLOG | Enterprising Investor post on the Beneish model, 2013 (extract) |

---

## 1. Intercorporate investments

**FSA-IC1 [confirmed]** **Choosing the accounting method.** Little influence: financial asset. Significant influence (presumed at 20% or more
of the votes): equity method. Control (usually over 50%): consolidate. Joint venture: equity method. The percentage is
only a presumption, and the facts can override it. *IFRS (IAS 28), KPMG-E, KPMG-C.*

**FSA-IC2 [confirmed]** **Equity method carrying amount.** `Carrying amount = cost + share of investee profit - extra depreciation - dividends received`
The income statement shows one line. Dividends reduce the asset and are not income. *IFRS (IAS 28), WIKI, KPMG-E.*

**FSA-IC3 [confirmed]** **Equity method goodwill.** The amount paid above the share of book value goes first to assets whose
fair value exceeds book, then to goodwill. The part on depreciable assets is depreciated against equity income. Goodwill
stays inside the investment and is not amortized (US private companies may elect otherwise). *IFRS (IAS 28), DEL, KPMG-E.*

**FSA-IC4 [confirmed]** **Losses beyond the investment.** Losses stop when the investment reaches zero, unless the investor has guaranteed or committed
further support. *IFRS (IAS 28), DEL.*

**FSA-IC5 [confirmed]** **Impairment of an equity method investment.** Test the whole investment, never its goodwill alone.
IFRS: compare with recoverable amount, and a loss can be reversed. US GAAP: write down to fair value if the drop is other
than temporary, and never reverse. *IFRS (IAS 28), KPMG-C, KPMG-E.*

**FSA-IC6 [confirmed]** **Profit on trades with an associate.** The investor removes its own share of profit on goods not yet
sold to outsiders, upstream or downstream. It comes back when the goods are sold on. *IFRS (IAS 28), KPMG-E.*

**FSA-IC7 [confirmed]** **Classifying bonds under IFRS 9.** Hold to collect, and cash flows are only principal and interest: amortized cost.
Hold to collect and sell, same cash flow test: fair value through OCI (FVOCI). Anything else: fair value through profit
or loss (FVPL). *IFRS (IFRS 9), KPMG-C.*

**FSA-IC8 [confirmed]** **Accounting for shares.** IFRS: FVPL, with an irrevocable choice at purchase to use OCI for shares not held for
trading. Those OCI gains never move to profit. US GAAP: fair value through net income, with no OCI choice.
*IFRS (IFRS 9), KPMG-C, DEL.*

**FSA-IC9 [confirmed]** **Debt securities under US GAAP.** Held to maturity: amortized cost. Available for sale: fair value,
changes in OCI. Trading: fair value, changes in net income. *KPMG-C, DEL.*

**FSA-IC10 [confirmed]** **Goodwill at acquisition.** `Goodwill = price paid + noncontrolling interest (NCI) + fair value of any earlier stake - fair value of identifiable net assets`
If negative, recheck the values, then book a gain (bargain purchase). *IFRS (IFRS 3), KPMG-C.*

**FSA-IC11 [confirmed]** **Full or partial goodwill.** IFRS lets the buyer choose, deal by deal, to measure NCI at fair value
(full goodwill) or at its share of identifiable net assets (partial goodwill). US GAAP: fair value only.
*IFRS (IFRS 3), KPMG-G, DEL.*

**FSA-IC12 [derived]** **Effect of full or partial goodwill.** Full goodwill gives higher assets and higher equity than partial, by the
same amount. Net income is the same, so ROA and ROE are lower under full goodwill. From IC10 and IC11.

**FSA-IC13 [confirmed]** **Goodwill impairment, US GAAP.** One step.
`Loss = reporting unit carrying amount - fair value, limited to the unit's goodwill`
*KPMG-G, DEL.*

**FSA-IC14 [confirmed]** **Goodwill impairment, IFRS.** One step.
`Loss = cash-generating unit carrying amount - recoverable amount`
Recoverable amount is the higher of fair value less costs of disposal and value in use. The loss hits goodwill first,
then the unit's other assets pro rata. Goodwill losses are never reversed under either framework. *IFRS (IAS 36), KPMG-G.*

**FSA-IC15 [confirmed]** **Contingent consideration.** Measured at fair value on day one as part of the price. If it is a
liability, later changes go through profit or loss. If equity, it is not remeasured. *IFRS (IFRS 3), DEL.*

**FSA-IC16 [confirmed]** **Variable interest entities (US GAAP).** The primary beneficiary consolidates: it has power over the
activities that matter most, and it absorbs losses or receives benefits that could be significant. IFRS uses one control
test for everything: power, variable returns, and the link between them. *DEL, KPMG-C.*

**FSA-IC17 [derived]** **Equity method or consolidation.** Net income to the parent and parent equity are the same.
Consolidation adds all the subsidiary's sales, assets and liabilities, so net margin usually looks better under the equity
method. From IC1 and IC2.

**FSA-IC18 [confirmed]** **Joint operations (IFRS).** Each operator books its own assets, liabilities, revenue and expenses,
including its share of joint ones. *IFRS (IFRS 11), KPMG-C.*

### Worked example
Buy 30% of a company for 500. Its book net assets are 1,200. Its plant is worth 200 more than book, with 10 years left.
- Share of book 360. Excess 140: plant 60, goodwill 80. Extra depreciation 60 / 10 = 6 a year.
- Year 1 profit 150, dividends 50. Equity income = 45 - 6 = **39**. Carrying amount = 500 + 39 - 15 = **524**.

Buy 80% for 800. Identifiable net assets are 900 at fair value. NCI is worth 200.
- Full goodwill = 800 + 200 - 900 = **100**. Partial = 800 - 720 = **80**.

A unit is carried at 1,000 including goodwill of 100. Fair value is 930 and recoverable amount is 880.
- US GAAP loss **70**. IFRS loss **120**: goodwill 100, other assets 20.

### Traps
- Counting associate dividends as income.
- Taking extra depreciation on the whole fair value gap instead of the investor's share.
- Amortizing goodwill, or testing equity-method goodwill by itself.
- Forgetting the US GAAP cap at the goodwill balance.

---

## 2. Employee compensation: post-employment and share-based

**FSA-EC1 [confirmed]** **Funded status.** `Funded status = fair value of plan assets - pension obligation`
IFRS limits a surplus to the asset ceiling. *IFRS (IAS 19), 10-K (Textron), KPMG-C.*

**FSA-EC2 [confirmed]** **Pension obligation roll-forward.** `Closing = opening + service cost + interest cost + past service cost + actuarial losses - benefits paid`
*10-K (Textron), IFRS (IAS 19).*

**FSA-EC3 [confirmed]** **Plan asset roll-forward.** `Closing = opening + actual return + employer contributions - benefits paid`
*10-K (Textron), IFRS (IAS 19).*

**FSA-EC4 [derived]** **Total pension cost (profit or loss plus OCI).** `Total cost = employer contributions - change in funded status`
Subtract EC2 from EC3. Benefits paid cancel, leaving contributions less (service + interest + past service + actuarial
losses - actual return). So total cost also equals the sum of those pieces.

**FSA-EC5 [confirmed]** **Pension cost under IFRS.** Profit or loss: current and past service cost, plus net interest. OCI: remeasurements,
never moved to profit later.
`Net interest = opening discount rate x opening net liability`
*IFRS (IAS 19), KPMG-P, PWC.*

**FSA-EC6 [confirmed]** **Pension cost under US GAAP.** Profit or loss: service cost + interest cost - **expected** return + amortized past
service cost + amortized actuarial losses. New past service cost, and actuarial gains or losses, go to OCI first (a company
may choose to take gains and losses straight to income). *KPMG-P, PWC.*

**FSA-EC7 [confirmed]** **Corridor method.** Only the unrecognized gain or loss above the corridor must be amortized.
`Corridor = 10% x greater of opening obligation or market-related value of plan assets`
`Amortization = (net unrecognized amount - corridor) / average remaining service life`
*KPMG-C, KPMG-P, DEL.*

**FSA-EC8 [confirmed]** **Presenting pension cost.** US GAAP: only service cost goes in operating income, and the rest goes below it.
IFRS does not say where service cost and net interest must be shown. *KPMG-P, PWC, KPMG-C.*

**FSA-EC9 [derived]** **Changing pension assumptions.** Discount rate up: obligation down. Expected return up: US GAAP expense down, with no change to the
obligation or funded status. From present value, EC1 and EC6.

**FSA-EC10 [confirmed]** **Awards settled in shares.** Fair value at grant, expensed over the vesting period, credited to
equity. Later share price moves change nothing. Settled in cash: a liability, remeasured each period until paid.
*IFRS (IFRS 2), KPMG-C, DEL.*

**FSA-EC11 [confirmed]** **Treasury stock method.** `Extra shares = shares issued - assumed proceeds / average market price`
Assumed proceeds = exercise price + average unrecognized compensation cost (IFRS: fair value of services still to come).
*IFRS (IAS 33), PWC.*

**FSA-EC12 [derived]** **Share-based pay in valuation.** Share-based pay is non-cash, so it is added back in operating cash flow, but it is still a cost to
owners through dilution. From EC10 and EC11.

### Worked example
Obligation 1,000, assets 900, discount rate 5%, expected return 6%. Service cost 50, actuarial loss 30, benefits 40,
actual return 72, contributions 60.
- Obligation 1,000 + 50 + 50 + 30 - 40 = 1,090. Assets 900 + 72 + 60 - 40 = 992. Funded status **-98** (was -100).
- Total cost 60 - 2 = **58**. Check: 50 + 50 + 30 - 72 = 58.
- IFRS profit or loss 50 + 5% x 100 = **55**. OCI loss 30 - (72 - 45) = **3**.
- US GAAP profit or loss 50 + 50 - 54 = **46**. OCI loss 30 - (72 - 54) = **12**.

100,000 options, exercise price 20, average price 25, unrecognized cost 1 each.
- Proceeds of 2,100,000 buy back 84,000 shares. Extra shares **16,000**.

### Traps
- Using the actual return in US GAAP expense, or an expected return under IFRS.
- Multiplying net interest by the closing balance.
- Dividing the whole unrecognized loss, not just the part above the corridor.
- Leaving unrecognized compensation out of assumed proceeds.

---

## 3. Multinational operations

**FSA-MN1 [confirmed]** **Transaction gains and losses.** Transaction gains and losses go to profit or loss, realized or not. If the foreign currency
strengthens, a payable loses and a receivable gains. *IFRS (IAS 21), KPMG-C. The direction is arithmetic.*

**FSA-MN2 [confirmed]** **Choosing the translation method.** Functional currency is the local currency: current rate method. Functional
currency is the parent's reporting currency: temporal method. *VT, Datastudios article on the temporal method.*

**FSA-MN3 [confirmed]** **Current rate method.** Assets and liabilities at the closing rate, revenue and expenses at the
average rate, share capital at the historical rate, dividends at the rate when declared. The gap goes to OCI as the
cumulative translation adjustment (CTA). *VT, IFRS (IAS 21) for all but share capital and dividends, AUB.*

**FSA-MN4 [confirmed]** **Temporal method.** Monetary items at the closing rate. Nonmonetary items held at cost use the
historical rate, and those held at current value use the rate at that date. Cost of sales and depreciation follow their
assets' historical rates. The gap goes to net income. *VT, Datastudios, AUB.*

**FSA-MN5 [confirmed]** **Translation exposure.** Current rate: net assets. Temporal: monetary assets less monetary liabilities. *AUB, UH.*

**FSA-MN6 [derived]** **Direction of translation gains.** Net asset exposure gains when the foreign currency strengthens, and net liability
exposure loses. Reverse both when it weakens. A company that owes more than its cash and receivables can show a CTA gain
under one method and an income loss under the other, from the same currency move. From MN3 to MN5.

**FSA-MN7 [derived]** **Ratios after translation.** Ratios built only from the balance sheet, or only from the
income statement, keep their local-currency values, because each statement uses one rate. Ratios mixing the two change.
Under the temporal method most ratios change. From MN3 and MN4. *VT supports the balance sheet half.*

**FSA-MN8 [confirmed]** **High inflation, US GAAP.** At about 100% or more over three years, remeasure as if the parent's
currency were the functional currency (the temporal method), with the result in net income.
*10-K (Nu Skin, Avon, Brink's), KPMG-C, VT.*

**FSA-MN9 [confirmed]** **High inflation, IFRS.** First restate for the local price index, then translate everything at the
closing rate. Closing monetary items are not restated. The purchasing power gain or loss goes to profit or loss.
*IFRS (IAS 21, IAS 29), KPMG-C.*

**FSA-MN10 [derived]** **Purchasing power gain or loss.** In high inflation, holding net monetary assets loses purchasing power, and owing net monetary
liabilities gains, because the debt is repaid in cheaper units. *Also stated in IFRS (IAS 29).*

**FSA-MN11 [confirmed]** **Disposal of a foreign operation.** On disposal of the foreign operation, the CTA moves from equity to profit or loss.
*IFRS (IAS 21), VT.*

**FSA-MN12 [confirmed]** **Organic growth.** Organic sales growth strips out currency effects and acquisitions or divestitures.
*10-K (Clorox, Bausch + Lomb).*

**FSA-MN13 [confirmed]** **Effective tax rate and profit mix.** A multinational's effective tax rate moves with where it earns profit. More profit in low-tax countries lowers it. The
tax note shows this as a line for foreign rate differences. *KPMG effective tax rate study, NBER Digest (2014) (search extracts, December 23, 2026), and arithmetic.*

**FSA-MN14 [confirmed]** **Three kinds of currency.** Functional currency: the one of the main economy a business works in, judged first by what
drives its selling prices and its costs. Presentation currency: the one the statements are shown in, which can be any. Local
currency: the one of the country it sits in. A subsidiary's local and functional currencies can differ.
*IFRS (IAS 21), KPMG and BDO articles on IAS 21 (search extracts, December 27, 2026).*

### Worked example
Local net assets 250. Monetary assets 100, monetary liabilities 350. The rate moves from 1.00 to 1.20, balances constant.
- Current rate: 250 x 0.20 = **+50** to OCI.
- Temporal: (100 - 350) x 0.20 = **-50** to net income.

### Traps
- Putting the temporal result in OCI, or the current rate result in net income.
- Using the average rate for cost of sales or depreciation under the temporal method.
- Using net assets as the exposure under the temporal method.

---

## 4. Analysis of financial institutions

**FSA-FI1 [confirmed]** **CAMELS ratings.** Capital adequacy, asset quality, management, earnings, liquidity, sensitivity to market
risk. Each is rated 1 (best) to 5 (worst). *WIKI. The official outline names the same six.*

**FSA-FI2 [confirmed]** **Basel capital ratios.** Basel III minimums, as a share of risk-weighted assets: common equity Tier 1 (CET1) 4.5%, Tier 1
6%, total capital 8%. Buffers sit on top. *BIS, WIKI.*

**FSA-FI3 [confirmed]** **Liquidity coverage ratio.** Liquidity coverage ratio, at least 100%.
`LCR = high-quality liquid assets / net cash outflows over a 30-day stress`
*BIS, WIKI.*

**FSA-FI4 [confirmed]** **Net stable funding ratio.** Net stable funding ratio, at least 100%.
`NSFR = available stable funding / required stable funding`
*BIS, WIKI.*

**FSA-FI5 [confirmed]** **Bank earnings ratios.** A lower efficiency ratio is better.
`Net interest margin = net interest income / average earning assets`
`Efficiency ratio = noninterest expense / (net interest income + noninterest income)`
*UBPR, WIKI.*

**FSA-FI6 [confirmed]** **Insurance ratios, trade basis.** A combined ratio above 100% is an underwriting loss.
`Loss ratio = (losses + loss adjustment expense) / net premiums earned`
`Expense ratio = underwriting expense / net premiums written`
`Combined ratio = loss ratio + expense ratio`
*10-K (EMC), WIKI (Insurance), NAIC glossary.* Some insurers (Selective) use premiums **earned** for everything, so use
whatever the vignette defines.

**FSA-FI7 [confirmed]** **Combined ratio after dividends.** The combined ratio after dividends adds policyholder dividends / net premiums earned.
*10-K (EMC), Verisk industry reports.*

**FSA-FI8 [confirmed]** **Coverage of bad loans.** `Coverage of bad loans = allowance / nonperforming loans`. Higher means more cushion. Other versions use net charge-offs and
need defining in the question. *ECB banking supervision, BBVA, American Banker (search extracts, December 23, 2026).*

**FSA-FI9 [confirmed]** **How banks differ.** Debt is a bank's raw material as well as its financing. Its assets are mostly financial, and many are
carried close to market value, so book equity tells more than it does elsewhere. Regulators set the capital it must hold, because
one failure can spread to others. *Damodaran (chapter on financial service firms), BIS (search extracts, December 27, 2026).*

**FSA-FI10 [confirmed]** **Beyond CAMELS.** The six ratings leave out likely government support, the bank's competitive setting, and
exposures off the balance sheet. *S&P bank rating method, AnalystPrep (search extracts, December 27, 2026).*

### Worked example
Premiums written 1,000, earned 800. Losses and adjustment expense 560, underwriting expense 280, policyholder dividends 8.
- 560 / 800 = 70%. 280 / 1,000 = 28%. Combined **98%**. After dividends (8 / 800 = 1%): **99%**.

### Traps
- Swapping written and earned premiums.
- Reading a high CAMELS score as good.
- Using total assets instead of risk-weighted assets for capital ratios.

---

## 5. Evaluating quality of financial reports

**FSA-QR1 [confirmed]** **Net operating assets.** `NOA = (total assets - cash and short-term investments) - (total liabilities - total debt)`
*Quant Investing glossary, Omni Calculator (operating assets less operating liabilities), 4calculators (extract).*

**FSA-QR2 [confirmed]** **Balance sheet accruals ratio.** `(closing NOA - opening NOA) / average NOA`
*Quant Investing, Omni Calculator.*

**FSA-QR3 [confirmed]** **Cash flow accruals ratio.** `(net income - CFO - CFI) / average NOA`
*4calculators (extract), Omni Calculator.* Some sources leave out CFI, so follow the vignette.

**FSA-QR4 [confirmed]** **Accruals and persistence.** High or rising accruals mean lower quality earnings. Accruals persist less than cash earnings, so
profits built on them fade toward the average faster. *RSST, NBER working paper 13525 (extract).*

**FSA-QR5 [confirmed]** **Beneish M-score.** Beneish M-score, eight variables. A **higher** (less negative) score means manipulation is more
likely. The cutoff is -1.78 with these weights. *WIKI, CFA-BLOG.*
`M = -4.84 + 0.92 DSRI + 0.528 GMI + 0.404 AQI + 0.892 SGI + 0.115 DEPI - 0.172 SGAI + 4.679 TATA - 0.327 LVGI`

**FSA-QR6 [confirmed]** **Altman Z-score.** Altman Z-score, public manufacturers. **Higher** is safer. Below 1.81 distress, above 2.99 safe.
`Z = 1.2 WC/TA + 1.4 RE/TA + 3.3 EBIT/TA + 0.6 market equity/liabilities + 1.0 sales/TA`
*WIKI, ChatFin article (extract).*

**FSA-QR7 [flagged]** M-score cutoff of -2.22. Often quoted, but not found in the sources checked. Searched again December 23, 2026 and left out for good.

**FSA-QR8 [confirmed]** **Accruals weight in the M-score.** The TATA weight in the M-score is 4.679. One source printed 4.697, which looks like two swapped digits. *Wikipedia (Beneish
M-score), LSEG developer article (search extracts, December 23, 2026).*

**FSA-QR9 [confirmed]** **Reporting quality and earnings quality.** Reporting quality asks if the statements show what really happened. Earnings
quality asks if the profit is adequate and can last. A company can report honestly and still have poor earnings, such as a
one-time gain. Without good reporting, earnings quality can't be judged. *CFA Institute reading on financial reporting
quality, IFT (search extracts, December 27, 2026).*

**FSA-QR10 [confirmed]** **Signs of early revenue.** Receivables growing faster than sales, so customers seem to take longer to pay. Bill-and-hold sales
(billed but not shipped). Stuffing distributors with more than they can sell, which comes back later as returns.
`Days of sales in receivables = receivables / sales x 365`
*Motley Fool, Journal of Accountancy, Wharton (search extracts, December 27, 2026).*

**FSA-QR11 [confirmed]** **Costs recorded as assets.** Capitalizing a running cost raises profit and assets now, and lowers later profit through depreciation. It
also moves the payment from operating to investing cash flow, so operating cash flow looks better. Total cash flow is the same.
WorldCom did this with network costs. *Wharton, Congressional Research Service RS21253 (search extracts, December 27, 2026).*

**FSA-QR12 [confirmed]** **Boosts to operating cash flow.** Paying suppliers later lifts operating cash flow, but only while payables keep growing. A bank that
pays suppliers early for the company is close to a loan, even if it sits in payables. *Trade Credit newsletter on Carillion,
Financial Modeling Prep (search extracts, December 27, 2026).*

**FSA-QR13 [confirmed]** **Balance sheet quality.** Ask if it is complete (debts or commitments left off), if values are unbiased (old goodwill, estimates) and if
it is clear. Purchase commitments and the equity method can both hide debt from the ratios. *CFA Institute reading on evaluating
reports, Deloitte India, AnalystPrep (search extracts, December 27, 2026).*

**FSA-QR14 [confirmed]** **Where to look for risk.** The auditor's report (doubt about surviving as a going concern matters most), a change of auditor (US companies
must report it within four business days), the notes and management's discussion. *SEC staff statement (May 2024), PwC
Viewpoint, Deloitte DART (search extracts, December 27, 2026).*

### Worked example
Assets 1,000 then 1,150. Cash 100 then 120. Liabilities 600 then 680. Debt 300 then 330. Net income 90, CFO 70, CFI -60.
- NOA 900 - 300 = 600, then 1,030 - 350 = 680. Average 640.
- Balance sheet: 80 / 640 = **12.5%**. Cash flow: (90 - 70 + 60) / 640 = **12.5%**.

### Traps
- The sign of CFI. It is usually negative, so subtracting it adds.
- Mixing up directions. A high M is bad and a high Z is good.

---

## 6. Integration of analysis techniques

**FSA-IN1 [confirmed]** **Five-part DuPont.** `ROE = (NI/EBT) x (EBT/EBIT) x (EBIT/sales) x (sales/average assets) x (average assets/average equity)`
Tax burden, interest burden, EBIT margin, asset turnover, leverage. *WIKI, xplaind (extract).*

**FSA-IN2 [derived]** **Reading DuPont.** Higher tax burden and interest burden ratios are **good**, because more profit is kept.
Adding debt raises leverage but lowers the interest burden ratio. From IN1.

**FSA-IN3 [derived]** **Removing associates.** Equity income sits in profit with no matching sales, so remove it from profit,
and the investment from assets, before comparing margins and turnover. From IC2 and IN1.

**FSA-IN4 [confirmed]** **Pension adjustments.** Keep service cost in operating profit, move interest and asset returns to financing,
and treat the net deficit as debt. Many analysts take the deficit after tax. *Society of Actuaries (2026), Financial Edge (search extracts, December 23, 2026).*

**FSA-IN5 [confirmed]** **Moving LIFO to FIFO.** Do this before comparing with companies that use FIFO.
`FIFO inventory = LIFO inventory + LIFO reserve`
`FIFO cost of sales = LIFO cost of sales - rise in the LIFO reserve`
*AccountingCoach, AccountingTools (search extracts, December 27, 2026).*

**FSA-IN6 [confirmed]** **Cash conversion.** `Cash conversion = operating cash flow before interest and tax / operating profit`
Well below 1, year after year, means profit isn't turning into cash. Put interest and tax back so both sides match.
*Fidelity, Financial Edge (search extracts, December 27, 2026).*

### Worked example
0.80 x 0.90 x 12.5% x 1.2 x 2.0 = **21.6%**.

---

## How Level II tests this topic
This is judgment based on the published format and the outline, not on any exam.
- A vignette with statement extracts, then four questions. Expect a mix of calculation, classification, ratio effect, and
  IFRS versus US GAAP.
- Practice direction questions (higher, lower, the same) as much as calculations.
- Small details in the exhibits decide the method: functional currency, percentage owned, reporting framework.

## Open flags

QR7. It is not used on a card or in a question. The KPMG comparison is the 2021 edition, so recheck anything that
looks dated.
