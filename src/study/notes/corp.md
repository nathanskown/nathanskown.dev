# Corporate Finance

Exam weight 5-10%. Four modules in the 2027 outline. Checked December 23, 2026.
Status marks and rules: see `README.md`. Worked examples use fictional figures.

## Source keys

"Extract" means the passage was read through a search extract, not on the full page.

| Key | Source |
|---|---|
| DAM-E | Damodaran, "Equity Risk Premiums" (2022 edition) |
| DAM-C | Damodaran course material: cost of debt slides, dividend slides, private company chapter; beta slides (extract) |
| RF-B | CFA Institute Research Foundation, stock buybacks literature review (2022) |
| RF-E | CFA Institute Research Foundation, equity premium review (2007, extract) |
| MGH | McGraw-Hill online note on the Lintner payout model |
| UH | University of Houston lecture notes, chapter 18 |
| MTSU | Middle Tennessee State University capital structure notes |
| NBER | Working papers 4778 (initiations and omissions) and 26958 (payout growth), extracts |
| FF | Fama and French, "Disappearing dividends" (extract); French data library factor definitions (extract) |
| IC | Ibbotson and Chen, supply-side returns paper (abstract and extract) |
| EMER | Emerald book chapter on dividend theories (extract) |
| HMRC | UK tax authority manual INTM164080 |
| MKD | Journal article comparing dividend tax systems, library.ien.bg.ac.rs (extract) |
| PBO | Australian Parliamentary Budget Office, imputation explainer (extract) |
| OECD | G20/OECD Principles of Corporate Governance (2023, read in full text); Factbook 2025 (extract) |
| LLS | La Porta, Lopez-de-Silanes and Shleifer, "Corporate Ownership Around the World" (1999, abstract, extract) |
| KIRK | Kirkpatrick paper on company groups, kdi.re.kr (extract) |
| ISSB | IFRS S1 and S2 material at ifrs.org (extract); DEL is Deloitte's summary (extract) |
| ESG-V | FTI Consulting, KPMG and CFA Institute articles on ESG in valuation (extracts) |
| JH | Janus Henderson global dividend and buyback reports, 2026 (extract) |
| MCK | McKinsey articles on buybacks and conglomerate discounts (extract) |
| CFI, WSP, FE, BDF | Free explainers: Corporate Finance Institute, Wall Street Prep, Financial Edge, Breaking Down Finance (extracts) |
| LUM | Lumen Learning accounting course (extract) |
| WIKI | Wikipedia article on the named topic (only ever a second source) |

Exam-prep pages came up in searches. No entry rests on them and nothing was taken from them.

---

## 1. Dividends and share repurchases

**CORP-DV1 [confirmed]** **Splits and stock dividends.** More shares, lower price per share, same total value and same
ownership share. A stock dividend moves an amount from retained earnings to contributed capital, so total equity does not
change. A reverse split does the opposite to share count and price. *WIKI (Stock split), LUM.*

**CORP-DV2 [derived]** **How payouts change ratios.** A cash dividend cuts cash and equity: the current ratio falls and debt to equity rises.
Stock dividends and splits change neither, because assets, debt and total equity stay the same. From DV1 and the fact that
a cash dividend reduces cash and retained earnings (*LUM*).

**CORP-DV3 [confirmed]** **Dividend irrelevance (Miller and Modigliani).** With no taxes, no costs and equal information, payout policy
does not change value. Shareholders can sell shares to make their own dividend. *EMER, UH.*

**CORP-DV4 [confirmed]** **Bird in the hand (Gordon, Lintner).** Investors see dividends as safer than future gains, so higher
payout lowers the required return and raises value. *EMER, UH, WIKI (Dividend policy).*

**CORP-DV5 [derived]** **Tax and payout.** If dividends are taxed more heavily than capital gains, or gains can be deferred,
taxable investors prefer low payout. *UH lists the tax argument. The direction is arithmetic.*

**CORP-DV6 [confirmed]** **Clientele effect.** Different investors prefer different payouts and own companies to match. A big
policy change makes some of them sell. *WIKI (Clientele effect), EMER, UH.*

**CORP-DV7 [confirmed]** **Dividend signals.** Starting or raising a dividend is usually good news about management's outlook. Cutting or
dropping one is usually bad news, and the price reaction to dropping is larger. *NBER 4778, UH, EMER.*

**CORP-DV8 [confirmed]** **Agency costs of cash.** Payouts take spare cash away from managers who might waste it on poor projects. This
matters most for mature companies with few good investments. *RF-B, EMER.*

**CORP-DV9 [confirmed]** **What drives payout policy.** Lower payout: many good projects, volatile earnings, high share
issue costs, tight debt covenants. *BDF, WIKI (Dividend policy), Fiveable course guide (extract).* Law can also cap
dividends, for example Delaware limits them to surplus or recent profits. *Delaware Code section 170.*

**CORP-DV10 [derived]** **Double taxation.** Profit is taxed at the company, then the dividend is taxed again.
`Effective rate = 1 - (1 - corporate rate) x (1 - dividend rate)`
*Definition: MKD, WIKI. The formula is arithmetic.*

**CORP-DV11 [confirmed]** **Dividend imputation.** The shareholder gets credit for tax the company already paid, so the profit ends up
taxed at the shareholder's own rate. Below the company rate, they get the difference back if credits are refundable (as in
Australia). *PBO, WIKI (Dividend imputation), MKD.*

**CORP-DV12 [derived]** **Split-rate tax.** Distributed profit is taxed at a different, usually lower, company rate than retained
profit. The dividend is then taxed again.
`Effective rate = 1 - (1 - corporate rate on distributed profit) x (1 - dividend rate)`
*Definition: HMRC, MKD. The formula is arithmetic.*

**CORP-DV13 [confirmed]** **Stable dividend, partial adjustment (Lintner).** `Expected dividend = last dividend + (expected EPS x target payout - last dividend) x adjustment factor`
`Adjustment factor = 1 / number of years to adjust`
*MGH, WIKI (Dividend policy).* The published model may add a constant. The second line is the usual even-pace reading.

**CORP-DV14 [derived]** **Constant payout policy.** `Dividend = EPS x payout ratio`. The dividend swings with earnings, while the
stable policy smooths it. From the definition of the payout ratio and DV13.

**CORP-DV15 [confirmed]** **Payout trends.** Fewer US companies paid dividends after the late 1970s. Total US payout grew mostly
through buybacks, which are now rising in Europe and Japan too. *FF, NBER 26958, RF-B, JH.*

**CORP-DV16 [confirmed]** **Repurchase methods.** Open market: most common and flexible, with no duty to finish. Fixed-price
tender: one stated price, prorated if too many shares are offered. Dutch auction: a price range, and all accepted shares
get the lowest price that fills the order. Direct negotiation: a deal with one large holder. *RF-B, WIKI (Share
repurchase).* Greenmail is a negotiated buyback at a premium to end a takeover threat. *UH, WIKI (Greenmail).*

**CORP-DV17 [derived]** **EPS after a repurchase.** `New EPS = (net income - after-tax cost of funds) / (shares - shares bought)`
The cost is the lost after-tax interest on cash, or the after-tax interest on new debt. Idle cash costs nothing.

**CORP-DV18 [confirmed]** **When a repurchase raises EPS.** EPS rises if the earnings yield (EPS / price) is above the after-tax cost of funds, is
unchanged if equal, and falls if below. *arXiv 1911.04199 (extract); also follows from DV17.* A rise in EPS is not proof
of value created. *MCK.*

**CORP-DV19 [derived]** **Book value after a repurchase.** `New BVPS = (equity - cash spent) / remaining shares`
Price paid above BVPS lowers it. Price below BVPS raises it.

**CORP-DV20 [derived]** **Dividend or buyback.** Dividend or buyback of the same amount, at market price, same taxes: shareholder wealth is the same.
From DV3. If the company pays more than the shares are worth, value moves from those who stay to those who sell.

**CORP-DV21 [confirmed]** **Why use repurchases.** Flexibility (stopping is punished less than a dividend cut), a signal that
shares look cheap, tax advantages, offsetting employee share awards, and adding leverage. *RF-B, WIKI (Share repurchase).*

**CORP-DV22 [confirmed]** **Dividend and FCFE coverage.** `Dividend coverage = net income / dividends`
`FCFE coverage = FCFE / (dividends + share repurchases)`
Below 1.0 the payout is not covered and cash or borrowing fills the gap. *WIKI (Dividend cover), Georgia Tech Financial
Analysis Lab (extract), DAM-C (FCFE as what a company could pay).* *Georgia Tech uses free cash flow after preferred
dividends in place of FCFE.*

**CORP-DV23 [derived]** **Warning signs for a dividend.** Coverage falling or below 1.0, FCFE below payout, debt used to pay it,
high leverage, volatile earnings, a yield far above peers. From DV9 and DV22.

### Worked example
- Double taxation, 30% company, 20% dividend: 1 - 0.70 x 0.80 = **44%**. Split rate, 20% on distributed, 25% dividend:
  1 - 0.80 x 0.75 = **40%**. Imputation, shareholder at 40%: **40%**.
- Last dividend 1.00, expected EPS 4.00, target payout 35%, five years: 1.00 + (1.40 - 1.00) x 0.20 = **1.08**. Constant
  payout: **1.40**.
- Net income 100m, 50m shares, EPS 2.00, price 40, equity 1,000m. Buy 5m shares for 200m.
  - Idle cash: 100 / 45 = **2.22**. Debt at 4% after tax: 92 / 45 = **2.04**. Debt at 6% after tax: 88 / 45 = **1.96**.
  - Earnings yield is 2 / 40 = 5%, so 4% helps and 6% hurts.
  - BVPS 20.00 falls to 800 / 45 = **17.78**, because 40 is above 20.
- Net income 100, dividends 40, buybacks 40, FCFE 60: coverage **2.5**, FCFE coverage 60 / 80 = **0.75**.

### Traps
- Using the pre-tax interest rate in the EPS test.
- Using the retained-profit rate in a split-rate system.
- Leaving buybacks out of FCFE coverage.
- Treating the target payout as this year's dividend under a stable policy.

---

## 2. ESG considerations

**CORP-EG1 [confirmed]** **Ownership and conflict.** Dispersed owners: the main conflict is managers against shareholders.
A controlling owner: the main conflict is that owner against minority shareholders. *OECD, LLS, WIKI (Principal-agent
problem).*

**CORP-EG2 [confirmed]** **Control beyond ownership.** Pyramids, cross-shareholdings and shares with extra votes let someone
control more votes than the money they have at risk. The wider that gap, the larger the possible agency cost. *OECD, KIRK, LLS.*

**CORP-EG3 [confirmed]** **Dual-class shares.** Dual-class shares usually give founders or insiders extra votes per share. This protects a long-term
plan but weakens outside shareholders. *WIKI (Dual-class stock), OECD.* Evidence on performance is mixed.

**CORP-EG4 [confirmed]** **Concentrated ownership.** Concentrated ownership is common worldwide, so minority protection matters in most markets. *OECD
Factbook 2025, LLS.*

**CORP-EG5 [confirmed]** **Related-party deals.** Related-party deals are a main way controllers take value. Look for independent directors reviewing
them, and for full disclosure. *OECD, KIRK.*

**CORP-EG6 [confirmed]** **Judging a board.** Enough independent members, a split chair and chief executive or a lead
independent director, relevant skills, an independent audit committee, and pay tied to long-term results. *OECD,
Dimensional review and Stanford Closer Look (extracts).* No single feature decides it: research on staggered boards and an
independent chair is mixed.

**CORP-EG7 [confirmed]** **Materiality by industry.** Materiality depends on the industry. A factor counts if it could reasonably affect cash flow, access
to finance or cost of capital. *ISSB (S1), SASB Standards site, DEL.*

**CORP-EG8 [confirmed]** **Physical and transition risk.** Climate risk comes in two kinds. Physical: damage from weather and long-term change. Transition: new
rules, technology and demand. *ISSB (S2), DEL.*

**CORP-EG9 [confirmed]** **ESG in a valuation.** Adjust forecasts (sales, costs, capital spending), the discount rate,
or the terminal value, or run scenarios. Adjusting cash flows is usually clearer. *PRI framework and ESG-V.*

**CORP-EG10 [confirmed]** **Double counting ESG.** Do not count the same risk twice, for example in both cash flows and the discount rate, or when the
market price already includes it. *ESG-V (CFA Institute, FTI).*

**CORP-EG11 [derived]** **ESG for bonds.** A bondholder's gain is capped, so ESG analysis for debt focuses on downside, and
long-dated bonds are more exposed to slow-moving risks than short ones. From how bond payoffs work.

### Traps
- Calling a company well governed because one box is ticked.
- Treating every ESG issue as material to every industry.
- Raising the discount rate for a risk already in the forecasts.

---

## 3. Cost of capital: advanced topics

**CORP-CC1 [derived]** **Top-down and bottom-up factors.** Top-down: interest rates, credit spreads, inflation, exchange rates, the state
of the economy. Bottom-up: how volatile sales and earnings are, fixed costs, existing debt, asset quality. From CC2, CC4
and the build-up of each rate.

**CORP-CC2 [confirmed]** **Business and financial risk.** More fixed costs or more debt make earnings swing more, which raises
beta and the cost of equity. *DAM-C, WIKI (Hamada's equation).*

**CORP-CC3 [confirmed]** **Debt level and cost of capital.** Some debt lowers WACC through cheaper funding and the tax saving. Past a point,
distress costs outweigh it. *MTSU, MIT OpenCourseWare 15.402 (tax shield).* Compare with peers using market-value weights.

**CORP-CC4 [confirmed]** **Cost of debt.** Cost of debt, by what is available. Traded straight bond: yield to maturity. Rated: risk-free rate
plus the spread for that rating. Unrated: estimate a rating from ratios such as interest coverage, then add its spread.
*DAM-C, CFI.*
`After-tax cost of debt = pre-tax cost x (1 - tax rate)`

**CORP-CC5 [confirmed]** **Matrix pricing.** Thinly traded bonds: matrix pricing. Estimate the yield from traded bonds with similar maturity,
coupon and credit quality. *CFI, CFA Institute's public reading summary on bond
valuation (extracts).*

**CORP-CC6 [confirmed]** **Discount rate for a lease.** Use the rate implicit in the lease if it can be found, otherwise the incremental borrowing
rate: what the lessee would pay to borrow for a similar asset, term and security. *IFRS Interpretations Committee 2019,
BDO, KPMG (extracts).*

**CORP-CC7 [confirmed]** **Historical equity risk premium.** Average past stock return less government bond or bill return.
Problems: large sampling error, changing conditions, and survivorship bias, which pushes it **up**. *DAM-E, RF-E.*

**CORP-CC8 [confirmed]** **Choices in the historical premium.** The arithmetic mean is at least as high as the geometric mean.
With an upward-sloping yield curve, a premium over bills is larger than one over long bonds. Match the risk-free rate in
the ERP to the one in the model. *DAM-E. The mean rule is mathematics and the curve rule is arithmetic.*

**CORP-CC9 [confirmed]** **Equity risk premium, Gordon model.** `ERP = expected dividend yield + expected growth - long-term government yield`
*RF-E, DAM-E, European Central Bank bulletin 2018 (extract).*

**CORP-CC10 [confirmed]** **Equity risk premium, Grinold-Kroner.** `Expected return = dividend yield - change in share count + inflation + real earnings growth + change in P/E`
`ERP = expected return - risk-free rate`
Net buybacks shrink the share count, so they **add** to return. *WIKI (Grinold and Kroner), DayTrading.com explainer
(extract).* *One search summary stated the buyback effect backwards. The formula settles it.*

**CORP-CC11 [confirmed]** **Supply-side equity premium (Ibbotson and Chen).** Build the return from inflation, real earnings growth, P/E
change and income. Past P/E growth is treated as a one-off, so the estimate is a little below the historical one. *IC,
DAM-E, Ibbotson interview at CFA Institute (extract).*

**CORP-CC12 [confirmed]** **Survey equity premium.** Easy to collect, but answers lean on recent returns. *DAM-E, RF-E.*

**CORP-CC13 [confirmed]** **Cost of equity from dividends.** `Return on equity = next dividend / price + growth`
Needs a dividend-paying company with steady growth. *DAM-E, WIKI (Dividend policy, Cost of equity).*

**CORP-CC14 [confirmed]** **Bond yield plus a risk premium.** Add a judged premium to the company's own long-term bond yield. A
rough cross-check. *WIKI (Cost of equity), Brigham, Shome and Vinson 1985 (extract).*

**CORP-CC15 [confirmed]** **Capital asset pricing model.** `Return = risk-free rate + beta x ERP` *DAM-E, WIKI (Cost of equity).*

**CORP-CC16 [confirmed]** **Fama-French models.** Three factors: market, size (SMB, small minus big), value (HML, high minus low
book-to-market). Five factors add profitability (RMW, robust minus weak) and investment (CMA, conservative minus
aggressive).
`Return = risk-free rate + sum of (factor beta x factor premium)`
*FF data library, CFA Institute blog 2022, WIKI.*

**CORP-CC17 [confirmed]** **Beta for a private company.** Take listed peers' beta, remove their debt, then add back the target's.
`Unlevered beta = levered beta / [1 + (1 - tax) x D/E]`
`Relevered beta = unlevered beta x [1 + (1 - tax) x target D/E]`
*DAM-C, WIKI (Hamada's equation).* Assumes the debt is close to risk-free. Without tax terms: multiply or divide by 1 + D/E.

**CORP-CC18 [confirmed]** **Private company return.** Expanded CAPM: CAPM plus size and company-specific premiums. Build-up: the
same with no beta.
`Build-up = risk-free rate + ERP + size premium + specific premium`
*DAM-C, Valutico explainer (extract), WIKI on size premium.* The size premium is common practice, but Damodaran doubts it.

**CORP-CC19 [confirmed]** **Country risk premium (Damodaran's method).** `CRP = sovereign yield spread x (equity volatility / bond volatility)`
Add it to the cost of equity for a risky country. The scaling is a modeling choice, and some models add the spread unscaled.
*Damodaran, Fair Price Index, IWP Finance (search extracts, December 23, 2026).*

**CORP-CC20 [flagged]** The 3 to 5 point range for the premium in CC14. Often quoted, but it traces to one textbook. Searched again December 23, 2026 and left out for good.

**CORP-CC21 [flagged]** Whether collateral and covenants lower the cost of debt. Theory says yes. The studies found are
mixed. Searched again December 23, 2026 and left out for good.

### Worked example
- Gordon ERP: 2.5% + 5.0% - 4.5% = **3.0%**.
- Grinold-Kroner: 2.0% + 0.5% (share count falls 0.5%) + 2.2% + 1.8% - 0.3% = 6.2%. Less 4.0% = **2.2%**.
- Three factors: 4% + 1.1 x 5% + 0.4 x 2% - 0.2 x 3% = **9.7%**.
- Peer beta 1.20, D/E 0.50, tax 25%: 1.20 / 1.375 = 0.873. Target D/E 0.25: 0.873 x 1.1875 = **1.04**.
- Expanded CAPM: 4% + 1.04 x 5% + 3% + 2% = **14.2%**.
- Unrated company: 4.0% + 1.6% = 5.6% before tax, x 0.75 = **4.2%** after.

### Traps
- Adding share count growth instead of subtracting it.
- Using a bill-based ERP with a long bond risk-free rate.
- Forgetting to relever, or using the peers' D/E twice.
- Putting a beta in the build-up method.

---

## 4. Corporate restructuring

**CORP-CR1 [confirmed]** **Types of investment.** Equity investment: a stake without control. Joint venture: a business with shared
control. Acquisition: control. *IFRS (IAS 28, IFRS 3, IFRS 11), KPMG IFRS and US GAAP comparison.* Accounting follows `FSA-IC1`.

**CORP-CR2 [confirmed]** **Spin-off.** Parent's shareholders get shares in the new company pro rata. **No cash** comes in.
*WIKI (Corporate spin-off), Peony explainer (extract).*

**CORP-CR3 [confirmed]** **Sale or equity carve-out.** Sale (divestiture): the unit is sold for cash and control ends. Equity carve-out: part of a unit is
sold to the public for cash, and the parent usually keeps control. *Peony, iPleaders (extracts), WIKI (Equity carve-out).*

**CORP-CR4 [confirmed]** **Reasons to separate a business.** Sharper focus, a unit that does not fit, value hidden inside the group, raising cash
(sale only), or pressure from regulators, lenders or activists. *iPleaders, Warwick Business School, Bain (extracts).*

**CORP-CR5 [confirmed]** **Leveraged buyout.** An acquisition paid for mostly with debt, serviced by the target's own cash flow.
Good targets have steady cash flow, low existing debt and assets to pledge. *WIKI (Leveraged buyout), Carta, CFA Institute
blog 2026 (extracts).*

**CORP-CR6 [confirmed]** **Sale-leaseback and dividend recapitalization.** Sale-leaseback: sell an asset, lease it back, get cash and keep using it.
Dividend recapitalization: borrow to pay owners, so leverage rises. *WIKI (Leaseback, Leveraged recapitalization), DEL.*

**CORP-CR7 [confirmed]** **Reorganization in distress.** Lenders agree to new terms or swap debt for shares, in or out of court.
Existing shareholders are usually heavily diluted, sometimes wiped out. *WIKI (Debt restructuring), Travers Smith and
MoneyWeek (extracts).*

**CORP-CR8 [confirmed]** **Outsourcing and offshoring.** Outsourcing: another company does the work. Offshoring: the work moves to another
country, whether or not the company still does it itself. They can be combined. *Harvard MEEI note, NetSuite (extracts).*
Sources differ on whether offshoring must stay in-house.

**CORP-CR9 [confirmed]** **Takeover premium.** `Premium = offer price / undisturbed price - 1`
Use the price before any deal news. *WSP, WIKI (Control premium).*

**CORP-CR10 [confirmed]** **Comparing market and deal multiples.** Market multiples have no control premium. Past deal multiples
already include one, so do not add another. *WSP, FE, Macabacus (extracts).*

**CORP-CR11 [confirmed]** **Sum of the parts.** Value each unit with its own peers' multiple, add them, subtract net debt.
`Conglomerate discount = sum-of-parts equity value - market value`
*WIKI (Sum-of-the-parts, Conglomerate discount), MCK, KPMG.*

**CORP-CR12 [confirmed]** **EPS after a deal.** `Pro forma EPS = (buyer income + target income + after-tax synergies - after-tax new interest - after-tax new amortization) / (buyer shares + new shares)`
*WSP, CFI.*

**CORP-CR13 [confirmed]** **P/E and all-share deals.** With no synergies, EPS rises if the buyer's P/E is above the P/E paid for the
target. This alone creates no value. *WIKI (Accretion/dilution), BDF.*

**CORP-CR14 [confirmed]** **Leverage after a deal.** `Net debt to EBITDA = (debt - cash) / EBITDA`
After a deal, add the target's EBITDA and all new or assumed debt. *CFI, Umbrex (extracts).*

**CORP-CR15 [derived]** **WACC after a deal.** Rebuild it: new market-value weights, and new costs, since more debt raises both
the cost of debt and the cost of equity. More debt does not automatically lower WACC. From CC2 and CC3.

**CORP-CR16 [derived]** **Income after selling a unit.** Income falls by the unit's profit and rises by the after-tax interest saved or
earned on the proceeds. A spin-off removes the unit's profit with no proceeds, but shareholders still own it directly.
From CR2, CR3 and DV17.

**CORP-CR18 [confirmed]** **First look at a restructuring.** Ask what is happening, when, why, and whether it is material. A deal can matter because it is
large next to the company, or because it doesn't fit what you expected of its strategy. *CFA Institute reading on corporate
restructuring, Deloitte divestiture survey (search extracts, December 27, 2026).*

**CORP-CR17 [flagged]** Size thresholds for when a restructuring is material enough to model. No free source found. Searched again December 23, 2026 and left out for good.

### Worked example
Buyer: net income 500, 100 shares, EPS 5.00, share price 100. Target: net income 80, price 1,000.
- All debt at 6%, tax 25%, after-tax synergies 10: (500 + 80 + 10 - 45) / 100 = **5.45**, up 9%.
- All shares, no synergies: 580 / 110 = **5.27**. Buyer P/E 20, target 12.5, so EPS rises.
- Net debt 1,200 and EBITDA 800 (1.5x). Add debt 1,000 and EBITDA 150: 2,200 / 950 = **2.3x**.
- WACC: 80% at 9.0% and 20% at 4.5% is 8.1%. After: 70% at 9.8% and 30% at 4.8% is **8.3%**.

Offer 60, undisturbed price 48: premium **25%**.

Units with EBITDA 100 at 10x and 60 at 6x: 1,360. Net debt 400: equity 960. Market value 800: discount **160**.

Sell a unit earning 40 for 600 after tax and repay debt costing 4.5% after tax: 27 saved, so income falls by **13**.

### Traps
- Expecting cash from a spin-off.
- Adding a control premium to a transaction multiple.
- Measuring the premium from a price that already moved on rumors.
- Reading a higher EPS as value created.
- Using pre-tax interest in pro forma EPS.

---

## How Level II tests this topic
This is judgment based on the published format and the outline, not on any exam.
- A vignette about a payout decision, a private company's cost of equity, or a deal, then four questions.
- Expect calculation (EPS after a buyback, effective tax, ERP, relevered beta, pro forma EPS) beside judgment (is the
  dividend safe, does the deal create value, how strong is governance).
- The deal module joins up with intercorporate investments in FSA, so review them together.

## Open flags

CC20, CC21, CR17. None is used on a card or in a question.
