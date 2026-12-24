# Portfolio Construction

Exam weight 10-15%. Six modules in the 2027 outline. Checked December 23, 2026.
Status marks and rules: see `README.md`. Worked examples use fictional figures.

Symbols: IR information ratio, SR Sharpe ratio, IC information coefficient, TC transfer coefficient, BR breadth.

## Source keys

"Extract" means the passage was read through a search extract, not on the full page. The other papers and course notes below
were downloaded and the relevant passages read.

| Key | Source |
|---|---|
| HAU | Haugh, Columbia University, notes on risk measures, value at risk, scenarios and asset allocation |
| CLARKE | Technical appendix to the fundamental law, published by CFA Institute |
| CFI | Corporate Finance Institute page on the fundamental law |
| CONNOR | Connor (1995) comparing three types of factor models (extract) |
| HARV | Harvey and Liu, evaluating trading strategies |
| SEC, FINRA | Regulators' investor pages on exchange-traded products |
| SCHW, MSTAR | Schwab and Morningstar pages on ETF costs (extract) |
| FED | Federal Reserve note on the excess bond premium |
| NMV | Novy-Marx and Velikov, study of anomalies and their trading costs, NBER working paper 20721 (extract) |
| LSZ | Lesmond, Schill and Zhou (2004) on momentum profits and trading costs (extract) |
| CFAI-R | CFA Institute public reading summaries (paraphrased, never copied) |
| WIKI | Wikipedia article on the named topic (only ever a second source) |

Exam-prep pages came up in searches. No entry rests on them and nothing was taken from them.

---

## 1. Economy and markets

**PC-EM1 [confirmed]** **How news reaches prices.** News moves a price only through one of three doors: expected cash flows, the default-free rate, or a risk premium. *CFAI-R,
HAU for discounted cash flow pricing.*

**PC-EM2 [derived]** **Surprises and prices.** Only surprises move prices. What everyone expects is already in them. From EM1.

**PC-EM3 [confirmed]** **Real interest rates.** Average real short rates are higher where growth is faster, and where growth is more volatile. *CFAI-R, WIKI
(Consumption-based CAPM).*

**PC-EM4 [confirmed]** **Taylor rule.** `Policy rate = neutral real rate + inflation + 0.5 x (inflation - target) + 0.5 x output gap`. *WIKI (Taylor
rule), CFAI-R for direction.*

**PC-EM5 [confirmed]** **Breakeven inflation.** `Breakeven inflation = nominal yield - inflation-linked yield`. It holds expected inflation plus a premium for uncertain
inflation, so it isn't a clean forecast. *CFAI-R, WIKI (Risk premium), search extracts.*

**PC-EM6 [confirmed]** **Yield curve and the cycle.** Yield curves tend to flatten or invert late in an expansion, and steepen in a recession as policy rates are cut. *WIKI
(Yield curve), CFAI-R.*

**PC-EM7 [confirmed]** **Credit spreads and recession.** Credit spreads widen in recessions and narrow in expansions. Low-rated bonds move most. *FED, CFAI-R.*

**PC-EM8 [derived]** **Credit quality and the cycle.** Issuers of goods people can put off buying (cars, machinery) see credit quality swing more with the cycle than makers of
staples. From EM7 and cash flow cyclicality.

**PC-EM9 [confirmed]** **Why stocks earn a premium.** Stocks are a poor consumption hedge: they fall in bad times, when money matters most. So they need a premium. *CFAI-R, WIKI
(Equity premium puzzle, Consumption-based CAPM).*

**PC-EM10 [confirmed]** **What moves P/E ratios.** P/E ratios tend to rise in expansions. Lower real rates, a lower premium or higher expected growth all raise them. *CFAI-R,
arithmetic from the Gordon model.*

**PC-EM11 [confirmed]** **Commercial property.** Commercial property is part bond (rent) and part stock (residual value). It moves with the cycle and is illiquid, so it
needs both an equity-like premium and a liquidity premium. *CFAI-R, SEC (real estate funds).*

---

## 2. Active management

**PC-AM1 [confirmed]** **Value added.** `Value added = portfolio return - benchmark return = sum(active weight x asset return)`. Active weights sum to zero. *CFAI-R,
WIKI (Active return).*

**PC-AM2 [confirmed]** **Information ratio.** `Information ratio = active return / active risk`. Active risk is the standard deviation of active returns. *WIKI
(Information ratio), CFAI-R.*

**PC-AM3 [derived]** **Mixing with cash.** Mixing with cash leaves the Sharpe ratio unchanged but changes the information ratio. Mixing with the benchmark leaves the
information ratio unchanged but changes the Sharpe ratio. From the definitions: both parts scale together.

**PC-AM4 [confirmed]** **Fundamental law.** `IR = TC x IC x sqrt(BR)`. `Expected active return = IR x active risk`. *CLARKE, CFI, CFAI-R.*

**PC-AM5 [confirmed]** **Skill, breadth and transfer.** IC: correlation of forecasts with results (skill). BR: independent decisions a year. TC: how well active weights follow the
forecasts, and 1.0 with no constraints. *CLARKE, CFI, CFAI-R.*

**PC-AM6 [derived]** **Combining active and passive.** `Combined SR^2 = benchmark SR^2 + IR^2` when active returns are uncorrelated with the benchmark. *Treynor-Black gives the same
result (WIKI).*

**PC-AM7 [derived]** **Optimal active risk.** `Best active risk = (IR / benchmark SR) x benchmark risk`. Maximize `(SR x σB + IR x σA) / sqrt(σB^2 + σA^2)` over σA. The
answer needs the assumption in AM6.

**PC-AM8 [derived]** **Choosing a manager.** Pick the manager with the highest IR. Your own risk tolerance then sets how much to use. From AM6.

**PC-AM9 [derived]** **Timing and stock picking.** Market timing makes few decisions a year, so it needs more skill to match a stock picker with many. From AM4.

**PC-AM10 [confirmed]** **Limits of the fundamental law.** Skill is hard to estimate in advance, and decisions are rarely fully independent, so breadth is overstated. *CFAI-R,
CLARKE.*

### Worked example

TC 0.8, IC 0.05, BR 100: IR = 0.40. At 5% active risk, expected active return is 2.0%.
Benchmark SR 0.40, IR 0.30, benchmark risk 16%: best active risk 12%, combined SR 0.50.

---

## 3. Exchange-traded funds

**PC-EF1 [confirmed]** **Creating shares.** Authorized participants swap a basket of securities for new ETF shares, or give shares back for securities. Everyone else
trades on the exchange. *SEC, WIKI (Exchange-traded fund, Creation unit), CFAI-R.*

**PC-EF2 [confirmed]** **Creation and redemption.** ETF above its holdings' value: the participant buys the basket, creates shares and sells them. Below: buys shares, redeems and
sells the basket. *WIKI (Exchange-traded fund), CFAI-R.*

**PC-EF3 [confirmed]** **ETF taxes.** Swapping in kind lets the fund hand out low-cost shares, so it realizes fewer taxable gains than a mutual fund. *CFAI-R, WIKI
(Exchange-traded fund).*

**PC-EF4 [confirmed]** **Tracking difference and tracking error.** Tracking error is the standard deviation of daily return gaps. Tracking difference is the actual return gap over a period, and
tells you more about cost. *MSTAR, CFAI-R, WIKI (Tracking error).*

**PC-EF5 [confirmed]** **Sources of tracking gaps.** Fees, holding a sample, index changes, depositary receipts, taxes. Securities lending income can
offset some. *CFAI-R, MSTAR.*

**PC-EF6 [confirmed]** **ETF spreads.** Spreads are wider when the holdings are illiquid, hedging is hard, or few dealers compete. *SCHW, CFAI-R.*

**PC-EF7 [confirmed]** **Premium to net asset value.** Premiums and discounts to net asset value come from stale prices for the holdings, closed foreign markets, or a fast market.
*CFAI-R, SEC, WIKI (Exchange-traded fund).*

**PC-EF8 [confirmed]** **Cost of owning an ETF.** Trading costs matter most over short holding periods. Fees matter most over long ones. *SCHW, CFAI-R.*

**PC-EF9 [confirmed]** **Exchange-traded notes.** An exchange-traded note is unsecured debt of the issuer. If the bank fails, you can lose everything. *WIKI (Exchange-traded
note), FINRA, CFAI-R.*

**PC-EF10 [confirmed]** **Uses of exchange-traded funds.** Core holdings, rebalancing, putting cash to work, filling gaps, and moving between managers. *CFAI-R, SCHW.*

---

## 4. Multifactor models

**PC-MF1 [confirmed]** **Arbitrage pricing theory.** Arbitrage pricing theory assumes returns follow a factor model, specific risk can be diversified away, and no arbitrage exists.
It doesn't say which factors. *WIKI (Arbitrage pricing theory), CFAI-R.*

**PC-MF2 [confirmed]** **Expected return in a factor model.** `Expected return = risk-free rate + sum(sensitivity x factor premium)`. *WIKI (Arbitrage pricing theory), CFAI-R.*

**PC-MF3 [derived]** **Arbitrage test.** Build a mix of two portfolios with the same sensitivity as the third. If its return differs, buy the higher and
sell the lower. From MF1 and MF2.

**PC-MF4 [confirmed]** **Macroeconomic factor models.** Factors are surprises (actual less forecast) in things like growth and inflation. Sensitivities are
estimated. The intercept is the expected return. *CONNOR, CFAI-R.*

**PC-MF5 [confirmed]** **Fundamental factor model.** Sensitivities are company traits such as size or P/E, set first. Factor returns are then estimated. *CONNOR,
CFAI-R.*

**PC-MF6 [confirmed]** **Statistical factor model.** Factors are drawn from past returns. Few assumptions, but hard to interpret. *CONNOR, WIKI (Factor
analysis), CFAI-R.*

**PC-MF7 [confirmed]** **Active risk.** `Active risk^2 = active factor risk + active specific risk`. *CFAI-R, HAU for variance of a factor model.*

**PC-MF8 [derived]** **Return attribution by factor.** `Active return from factors = sum[(portfolio sensitivity - benchmark sensitivity) x factor return]`. The rest is security
selection. From MF2 and AM1.

**PC-MF9 [confirmed]** **Factor and tracking portfolios.** A factor portfolio has a sensitivity of 1 to one factor and 0 to the others. A tracking portfolio matches a benchmark's
sensitivities. *CFAI-R, HAU.*

**PC-MF10 [confirmed]** **Carhart model.** Market, size, value and momentum. Fama-French three-factor has the first three. *WIKI (Fama-French), Equities
notes.*

---

## 5. Market risk

**PC-VR1 [confirmed]** **What VaR means.** Value at risk (VaR) is the **minimum** loss expected a set share of the time over a set period. A one-day 5% VaR of $1 million:
expect to lose at least that on 5% of days. *WIKI (Value at risk), HAU, CFAI-R.*

**PC-VR2 [confirmed]** **Parametric VaR.** `VaR = [z x σ - mean] x value`. z is 1.65 at 5% and 2.33 at 1%. *HAU, WIKI (Value at risk).*

**PC-VR3 [confirmed]** **Limits of the parametric method.** Parametric is simple but poor with options or fat tails. *HAU, CFAI-R.*

**PC-VR4 [confirmed]** **Historical simulation.** Apply past moves to today's holdings and read off the bad tail. No distribution needed, but it assumes the
future is like the past. *HAU, WIKI (Historical simulation), CFAI-R.*

**PC-VR5 [confirmed]** **Monte Carlo simulation.** Draw random returns from a chosen distribution. Flexible, handles options, but slow and only as good as the inputs.
*HAU, CFAI-R.*

**PC-VR6 [derived]** **Scaling VaR over time.** `Multi-day VaR = one-day VaR x sqrt(days)`, if the mean is near zero and days are independent.

**PC-VR7 [confirmed]** **Strengths and limits of VaR.** Strengths: one number, comparable across desks, can be checked against results. Weaknesses: ignores losses beyond the cutoff,
illiquidity, and correlations that jump in a crisis. *WIKI (Value at risk), HAU, CFAI-R.*

**PC-VR8 [confirmed]** **Conditional VaR (expected shortfall).** Average loss beyond the VaR cutoff. *WIKI (Expected shortfall), HAU, CFAI-R.*

**PC-VR9 [confirmed]** **Incremental and marginal VaR.** Incremental VaR: change from adding or removing a whole position. Marginal VaR: change from a tiny change in it. *HAU, CFAI-R.*

**PC-VR10 [confirmed]** **Relative VaR.** Relative VaR (ex ante tracking error) measures shortfall against a benchmark. *CFAI-R, HAU.*

**PC-VR11 [confirmed]** **Sensitivity measures.** Beta for stocks, duration and convexity for bonds, delta, gamma and vega for options. They say how much per unit
of change, not how likely. *HAU, CFAI-R.*

**PC-VR12 [confirmed]** **Scenarios.** Scenarios: historical (replay 2008) or hypothetical (invent one). They need no probabilities, but can miss how assets move
together. *HAU, WIKI (Stress test), CFAI-R.*

**PC-VR13 [confirmed]** **Reverse stress tests.** A reverse stress test starts from a bad outcome, such as a loss too large to survive, and works back to what could cause it.
*Basel Framework, ICAEW (search extracts, December 23, 2026).*

**PC-VR14 [confirmed]** **Risk limits.** Risk budget: share out total risk. Position limit: cap a holding's size. Scenario limit: cap the loss in a scenario.
Stop-loss: cut the position after a set loss. *CFAI-R, HAU for risk allocation.*

**PC-VR15 [confirmed]** **Risk measures by type of investor.** Banks: VaR, leverage, liquidity gaps, capital. Asset managers: volatility and tracking error. Pension funds: surplus at
risk. Insurers: asset-liability gaps and capital. *CFAI-R, WIKI (Value at risk) for banks.*

### Worked example

$50 million, daily mean 0.04%, daily σ 1.0%. 5% VaR = (1.65 x 1.0% - 0.04%) x 50m = $805,000.

---

## 6. Backtesting and simulation

**PC-BT1 [confirmed]** **Steps of a backtest.** A backtest applies fixed rules to past data to judge the balance of risk and return. Steps: design, run, analyze. *CFAI-R, WIKI
(Backtesting).*

**PC-BT2 [confirmed]** **Rolling windows.** Fit on one stretch of data, trade the next, roll forward. It copies how you would really invest. *CFAI-R, HARV on
out-of-sample tests.*

**PC-BT3 [confirmed]** **Survivorship bias.** Using only firms that still exist makes results look too good. Use the list as it stood then. *WIKI
(Survivorship bias), CFAI-R.*

**PC-BT4 [confirmed]** **Look-ahead bias.** Using data before it was available, such as year-end earnings on December 31. Lag it. *CFAI-R, search extracts.*

**PC-BT5 [confirmed]** **Data snooping.** Test enough ideas and one will look good by luck. Demand a higher t-statistic and test on fresh data. *HARV, WIKI
(Data dredging).*

**PC-BT6 [confirmed]** **Maximum drawdown.** The largest fall from a peak to a later low. *WIKI (Drawdown), CFAI-R.*

**PC-BT7 [confirmed]** **Shape of returns.** Returns tend to have negative skew and fat tails. A normal model understates bad losses. *CFAI-R, HAU.*

**PC-BT8 [confirmed]** **Historical and Monte Carlo simulation.** Historical simulation draws from past data, often with replacement (bootstrapping). Monte Carlo draws from a chosen
distribution. *CFAI-R, HAU.*

**PC-BT9 [confirmed]** **Sensitivity analysis.** Sensitivity analysis changes one input or the assumed distribution to see how results move. *WIKI (Sensitivity analysis),
CFAI-R.*

**PC-BT10 [confirmed]** **Scenario analysis.** Scenario analysis looks at separate regimes, such as recession or high volatility. Useful when the data has structural
breaks. *CFAI-R, HAU.*

**PC-BT11 [confirmed]** **Trading costs in a backtest.** A backtest on closing prices leaves out the cost of trading, so it flatters rules that trade often. `Yearly cost = trades a year x (cost of selling + cost of buying)` when everything is replaced each time. *NMV, LSZ.*

---

## Common traps

- Calling VaR the worst case. It is the least you lose on the bad days.
- Counting many trades on the same idea as breadth.
- Comparing information ratios after a manager adds cash.
- Reading a macro factor as the level of inflation, not the surprise.
- Judging an ETF for a long hold by its spread, or a one-day trade by its fee.

## How Level II tests this topic

Tables of sensitivities, active weights or VaR inputs, then what the number means. Many questions ask which method or limit fits a described user.
This is my own summary of the public outline, not of any exam.

## Open flags

None.
