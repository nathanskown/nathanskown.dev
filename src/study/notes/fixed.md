# Fixed Income

Exam weight 10-15%. Five modules in the 2027 outline. Checked December 23, 2026.
Status marks and rules: see `README.md`. Worked examples use fictional figures.

Symbols: z_n spot rate for n years, f forward rate, DF discount factor, σ rate volatility, PD default probability, LGD loss given default.

## Source keys

"Extract" means the passage was read through a search extract, not on the full page. Course notes below were downloaded
and the relevant passages read.

| Key | Source |
|---|---|
| HAU | Haugh, Columbia University, notes on term structure, lattices, credit models and swaps |
| CWRU | Case Western Reserve University notes on interest rate trees |
| NYU | Carpenter, New York University, notes on callable bonds |
| B411 | BUS 411 course notes on embedded options and spreads |
| NTU | National Taiwan University notes on term structure theories |
| PACE | Pace University notes on term structure theories |
| OFR | Office of Financial Research paper 22-02 on the term structure of credit |
| IMP | Imperial College paper on converting CDS quotes |
| NYF | New York Fed paper on the CDS-bond basis |
| FED | Federal Reserve notes on corporate bond spreads and the yield curve |
| CFAI-R | CFA Institute public reading summaries (paraphrased, never copied) |
| WIKI | Wikipedia article on the named topic (only ever a second source) |

Exam-prep pages came up in searches. No entry rests on them and nothing was taken from them.

---

## 1. Term structure

**FI-TS1 [confirmed]** **Spot and forward rates.** `(1 + z_2)^2 = (1 + z_1) x (1 + f)`, where f is the one-year rate one year
from now. A spot rate is a geometric average of the short rate and the forwards. *HAU, NTU, CFAI-R.*

**FI-TS2 [confirmed]** **Forwards and the spot curve.** An upward-sloping spot curve has forwards above spots. Downward, forwards are below. Flat, they are
equal. *NTU, CFAI-R.*

**FI-TS3 [confirmed]** **Bootstrapping spot rates.** Solve for spot rates one maturity at a time from par bonds, using the spot rates already
found to discount the earlier coupons. *WIKI (Bootstrapping), HAU.*

**FI-TS4 [confirmed]** **When forwards come true.** If today's forward rates come true, every bond earns the one-period spot rate, whatever its maturity.
*CFAI-R, NTU.*

**FI-TS5 [derived]** **Forward rates and active views.** From TS4: if you expect future spot rates below today's forwards, the bond is cheap to you.
Buy. If above, avoid.

**FI-TS6 [confirmed]** **Rolling down the curve.** With an upward-sloping curve that doesn't move, a bond longer than your horizon
gains as it ages into lower yields. The risk is that the curve rises. *WIKI (Yield curve), CFAI-R.*

**FI-TS7 [derived]** **Yield and realized return.** Yield to maturity equals realized return only if you hold to maturity, get paid in full and reinvest
coupons at that yield. From the definition of yield. *B411 for reinvestment.*

**FI-TS8 [confirmed]** **Swap spread.** `Swap spread = swap fixed rate - government yield` of the same maturity. It reflects credit, liquidity
and supply. It can be negative. *WIKI (Swap spread), CFAI-R.*

**FI-TS9 [confirmed]** **Swap curve as a benchmark.** The swap curve is an alternative benchmark to government yields. Swap markets are active at many
maturities and are not tied to one government's bond supply. *CFAI-R, WIKI (Interest rate swap).*

**FI-TS10 [confirmed]** **TED spread.** TED spread: interbank rate less the T-bill rate. A wider spread signals worry about
bank credit or liquidity. *WIKI (TED spread), CFAI-R.*

**FI-TS11 [confirmed]** **Pure expectations theory.** Forwards are unbiased forecasts and there is no term premium. *NTU, PACE.*

**FI-TS12 [confirmed]** **Liquidity preference.** Lenders want a premium for longer maturities, so forwards overstate
expected spot rates. A flat rate outlook still gives an upward-sloping curve. *NTU, PACE.*

**FI-TS13 [confirmed]** **Segmented markets and preferred habitat.** Segmented markets: each maturity has its own supply and demand. Preferred habitat: investors will move
out of their maturity, but only for extra yield. *NTU, PACE, CFAI-R.*

**FI-TS14 [confirmed]** **Three factors.** Three factors explain most curve moves: level, steepness (slope) and curvature. Level matters most.
*WIKI (Yield curve), CFAI-R, FED.*

**FI-TS15 [confirmed]** **Key rate duration.** Price sensitivity to one point on the curve moving alone. For a parallel shift the key
rate durations add up to effective duration. *WIKI (Bond duration), CFAI-R.*

**FI-TS16 [derived]** **Price change from a curve move.** `Percent price change = -sum(key rate duration x change in that rate)`. From TS15.

**FI-TS17 [confirmed]** **Steepeners and flatteners.** Steepener: buy short-dated bonds and sell long-dated ones. Flattener: the reverse. *CFAI-R, WIKI (Yield
curve).*

**FI-TS18 [confirmed]** **Flight to quality.** Bullish means rates fall, bearish means they rise. Flight to quality usually brings a bullish flattening:
long rates fall by more than short rates. *CFAI-R, WIKI (Flight-to-quality).*

**FI-TS19 [confirmed]** **Volatility of yields.** Short-term yields tend to be more volatile than long-term yields, because rates pull back toward an average. The
curve of volatility can have a hump at short maturities. *Bank of Canada working paper, National Taiwan University lecture notes (search extracts, December 23, 2026).*

### Worked example

One-year spot 3%, two-year spot 4%. Forward = 1.04^2 / 1.03 - 1 = 5.01%.
Par rates 3% and 4%: 100 = 4 / 1.03 + 104 / (1 + z_2)^2, so z_2 = 4.02%.

---

## 2. Arbitrage-free valuation

**FI-AF1 [confirmed]** **Valuation with spot rates.** Value a bond as a package of zero-coupon bonds, each discounted at its own spot rate. Otherwise you could
strip or rebuild it for a profit. *CFAI-R, HAU.*

**FI-AF2 [confirmed]** **Binomial rate tree.** Each rate can go up or down with probability 50%. Rates are lognormal, so they can't go
below zero and moves are larger when rates are high. *CWRU, WIKI (Black-Derman-Toy), CFAI-R.*

**FI-AF3 [confirmed]** **Neighboring rates in a tree.** Neighboring rates in the same period differ by `e^(2 x σ)` (one-year steps). *CWRU, CFAI-R.*

**FI-AF4 [confirmed]** **Calibration.** Choose the rates at each step so that the tree reprices the benchmark bonds exactly. *CWRU,
CFAI-R, HAU.*

**FI-AF5 [confirmed]** **Backward induction.** `Node value = [0.5 x (up value + coupon) + 0.5 x (down value + coupon)] / (1 + node rate)`.
Start at maturity. *CWRU, HAU, CFAI-R.*

**FI-AF6 [confirmed]** **Tree and spot rates.** An option-free bond has the same value from the tree as from spot rates. *CFAI-R, CWRU.*

**FI-AF7 [confirmed]** **Pathwise valuation.** Discount along every path, then average. It gives the same value as backward
induction. *CFAI-R, HAU.*

**FI-AF8 [confirmed]** **Monte Carlo valuation.** Monte Carlo samples many random paths. Use it when cash flows depend on the path taken, as with
mortgage-backed securities. *CFAI-R, WIKI (Monte Carlo methods in finance, Option-adjusted spread).*

**FI-AF9 [confirmed]** **Vasicek model.** Rates revert to a mean with constant volatility, so negative rates are possible. *WIKI (Vasicek),
HAU.*

**FI-AF10 [confirmed]** **Cox-Ingersoll-Ross model.** Also mean-reverting, but volatility scales with the square root of the rate, so rates
stay at or above zero. *WIKI (Cox-Ingersoll-Ross), HAU.*

**FI-AF11 [confirmed]** **Ho-Lee model.** Calibrated to today's curve, normal rates, constant volatility, no mean reversion. Negative rates are
possible. *WIKI (Ho-Lee), HAU.*

**FI-AF12 [confirmed]** **Equilibrium and arbitrage-free models.** Equilibrium models (Vasicek, CIR) may not fit today's prices. Arbitrage-free models (Ho-Lee, BDT) start from
them. *CFAI-R, WIKI (Short-rate model).*

### Worked example

Rate today 3%. Next year 3.50% or 3.50% x e^(2 x 0.15) = 4.72%. Two-year 4% annual bond.
Up node 104 / 1.0472 = 99.31. Down node 104 / 1.035 = 100.48. Today [(99.31 + 100.48) / 2 + 4] / 1.03 = 100.87.

---

## 3. Embedded options

**FI-EO1 [confirmed]** **Value of an embedded option.** `Callable = straight - call`. The issuer owns the call. `Putable = straight + put`. The investor owns the put.
*B411, CFAI-R, WIKI (Callable bond, Puttable bond).*

**FI-EO2 [confirmed]** **Options in the tree.** In the tree, a callable node is worth the lower of its value and the call price. A putable node is worth the
higher of its value and the put price. *B411, NYU, CFAI-R.*

**FI-EO3 [confirmed]** **Volatility and embedded options.** Higher rate volatility raises both options. The callable falls, the putable rises, the straight bond doesn't
change. *CFAI-R, B411.*

**FI-EO4 [derived]** **Yield curve shape and options.** Lower rates raise the call's value and cap the callable's gain. Higher rates raise the put's value and cushion
the putable. As an upward curve flattens, forwards fall, so calls gain value and puts lose it. From EO1 and TS2.

**FI-EO5 [confirmed]** **Option-adjusted spread (OAS).** The constant spread added to every rate in the tree that makes model value equal
market price. It strips out the option. *WIKI (Option-adjusted spread), B411, CFAI-R.*

**FI-EO6 [confirmed]** **Option cost.** `Option cost = Z-spread - OAS`. Positive for a callable, negative for a putable. *WIKI (Option-adjusted
spread), B411.*

**FI-EO7 [confirmed]** **Volatility and OAS.** Raise assumed volatility and a callable's OAS falls. A putable's rises. *CFAI-R (callable), derived from EO3
(putable).*

**FI-EO8 [derived]** **Comparing OAS.** For similar risk, a higher OAS means a cheaper bond. From EO5.

**FI-EO9 [confirmed]** **Effective duration.** `Effective duration = (PV if rates fall - PV if rates rise) / (2 x change x PV now)`. Reprice with the OAS held
constant. *WIKI (Bond duration), B411, CFAI-R.*

**FI-EO10 [confirmed]** **Effective convexity.** `Effective convexity = (PV down + PV up - 2 x PV now) / (change^2 x PV now)`. *WIKI (Bond convexity), HAU.*

**FI-EO11 [confirmed]** **Duration of callable and putable bonds.** Callable and putable durations can't exceed the straight bond's. The callable's shortens when rates fall, the
putable's when rates rise. *CFAI-R, NYU, B411.*

**FI-EO12 [confirmed]** **Convexity and options.** Callable bonds have negative convexity when the call is near the money. Straight and putable bonds are always
positive. *CFAI-R, NYU, B411.*

**FI-EO13 [confirmed]** **One-sided duration.** One-sided durations suit bonds near an exercise price. A callable at the money loses more when rates rise than
it gains when they fall. *CFAI-R, NYU for the asymmetry.*

**FI-EO14 [confirmed]** **Caps and floors in floaters.** `Capped floater = straight floater - cap`. `Floored floater = straight floater + floor`. The cap helps the
issuer, the floor helps the investor. *CFAI-R, WIKI (Interest rate cap and floor, Floating rate note).*

**FI-EO15 [derived]** **Key rates for callable bonds.** Which key rate matters most follows the likely life of the bond. A low-coupon callable is unlikely to be called, so the
maturity rate matters most. A high-coupon callable is likely to be called, so the call-date rate does. For a putable it is reversed: low coupon means the
put date, high coupon means maturity. From the exercise rules for embedded options.

### Convertibles

**FI-EO16 [confirmed]** **Minimum value of a convertible.** `Conversion value = share price x conversion ratio`. `Minimum value = higher of conversion value and straight
value`. *WIKI (Convertible bond), CFAI-R.*

**FI-EO17 [confirmed]** **Conversion premium.** `Market conversion price = bond price / ratio`. `Premium per share = that - share price`. Divide by share price
for the premium ratio. *WIKI (Convertible bond), CFAI-R.*

**FI-EO18 [confirmed]** **Downside risk of a convertible.** `Downside risk = bond price / straight value - 1`. The floor moves, since straight value changes with rates and
credit. *CFAI-R for the moving floor, WIKI (Convertible bond) for the investment premium.*

**FI-EO19 [confirmed]** **Value of a convertible bond.** `Convertible = straight + call on the stock`. Subtract an issuer call, add an investor put. *CFAI-R, WIKI.*

**FI-EO20 [confirmed]** **Convertible behavior.** Share price far below the conversion price: trades like a bond ("busted"). Far above: trades like the stock.
Between: a hybrid. *CFAI-R, WIKI (Convertible bond).*

### Worked example

Same tree, callable or putable at 100 in year 1.
Callable: [(99.31 + 100) / 2 + 4] / 1.03 = 100.64, so the call is worth 0.23. Putable: [(100 + 100.48) / 2 + 4] / 1.03 = 101.20.

---

## 4. Credit models

**FI-CR1 [confirmed]** **Expected loss.** `Expected loss = PD x LGD x exposure`. `LGD = 1 - recovery rate`. *WIKI (Expected loss, Loss given default),
CFAI-R, HAU.*

**FI-CR2 [confirmed]** **Credit valuation adjustment.** `CVA = sum of PV(expected loss)` over each period, using risk-neutral probabilities and risk-free rates. `Risky
value = risk-free value - CVA`. *WIKI (Credit valuation adjustment), CFAI-R.*

**FI-CR3 [confirmed]** **Hazard rate.** Chance of default this period given none so far. `Survival after n periods = (1 - h)^n`. `PD in period
n = h x (1 - h)^(n - 1)`. *HAU, WIKI (Probability of default), IMP.*

**FI-CR4 [derived]** **Credit spread.** Yield on the risky bond less yield on the risk-free one. Rough check: `spread = PD x LGD`. From CR1.

**FI-CR5 [confirmed]** **Credit scores and ratings.** Credit scores rank people and small firms. Credit ratings grade issuers and bonds. Both are ordinal. A score
says one is safer, not by how much. *WIKI (Credit score, Credit rating), CFAI-R.*

**FI-CR6 [confirmed]** **Rating migration.** Use transition probabilities to adjust the yield for spread changes. It usually lowers expected
return, since downgrades hurt more than upgrades help. *CFAI-R, arithmetic from duration.*

**FI-CR7 [derived]** **Price effect of a downgrade.** `Price change from a rating change = -modified duration x change in spread`. Weight by probability and add to yield.

**FI-CR8 [confirmed]** **Structural model (Merton).** Equity is a call on the firm's assets with strike equal to the debt. `Risky debt =
risk-free debt - put on assets`. *WIKI (Merton model), HAU, CFAI-R.*

**FI-CR9 [confirmed]** **Limits of structural models.** Explains why default happens, but assets aren't observable and balance sheets can mislead. *WIKI
(Merton model), CFAI-R.*

**FI-CR10 [confirmed]** **Reduced form models.** Default arrives randomly at a rate driven by observable data. Says when, not why. *WIKI
(Jarrow-Turnbull), HAU, CFAI-R.*

**FI-CR11 [confirmed]** **Spreads and the economy.** Spreads widen in a weak economy and narrow in a strong one. *FED, CFAI-R, OFR.*

**FI-CR12 [confirmed]** **Credit spread curves.** Spread curves slope up on average. For issuers near default they invert, since the danger is soon. *OFR, CFAI-R.*

**FI-CR13 [confirmed]** **Spread curves in distress.** Very distressed bonds trade near recovery value at every maturity, so their spread curve says little. *CFAI-R,
OFR.*

**FI-CR14 [confirmed]** **Analyzing securitized debt.** Analyze the pool, the structure and the servicer, not one company. Many small similar loans suit
statistics. A few large ones need loan-by-loan work. *CFAI-R, WIKI (Asset-backed security).*

### Worked example

One-year zero, face 100, PD 2%, recovery 40%, DF 0.96. CVA = 100 x 0.60 x 0.02 x 0.96 = 1.152. Value = 96 - 1.152 = 94.85.

---

## 5. Credit default swaps

**FI-CD1 [confirmed]** **Sides of a credit default swap.** The protection buyer pays a coupon and is short credit. The seller is long credit. *HAU, WIKI (Credit default
swap), CFAI-R.*

**FI-CD2 [confirmed]** **Credit events.** Bankruptcy, failure to pay, and in some markets restructuring. *WIKI (Credit default swap, Credit
event), CFAI-R.*

**FI-CD3 [confirmed]** **Settlement.** Settlement is physical (deliver the bond, get par) or cash (par less an auction price). The buyer delivers the
cheapest bond that qualifies. *WIKI (Credit default swap), CFAI-R, HAU.*

**FI-CD4 [confirmed]** **CDS payout.** `Payout = notional x (1 - recovery)`. *HAU, WIKI.*

**FI-CD5 [confirmed]** **Standard coupons.** Standard coupons are 1% or 5%. The gap to the market spread is settled upfront. *IMP, CFAI-R.*

**FI-CD6 [confirmed]** **CDS upfront payment.** `Upfront to the seller = (CDS spread - coupon) x duration`, about. If the spread is above the coupon, the buyer
pays. If below, the seller pays. *IMP, and arithmetic: the side getting the richer leg pays.* *Note: the CFA Institute public summary
states the direction the other way round. Its wording conflicts with IMP and with the arithmetic, so this entry does not rest on it.*

**FI-CD7 [derived]** **Gain on a CDS.** `Gain to the buyer = change in spread x duration x notional`. Protection gains when spreads widen. From CD6.

**FI-CD8 [confirmed]** **Index CDS.** One trade covers many names, equally weighted. After a default the index carries on without that
name. *WIKI (Credit default swap index), CFAI-R.*

**FI-CD9 [confirmed]** **What sets the price of protection.** Hazard rate, loss given default and time. A higher hazard rate or a lower recovery raises the
spread. *HAU, IMP, CFAI-R.*

**FI-CD10 [derived]** **Credit curve trades.** Credit curve steepener: sell short-dated protection and buy long-dated. It gains if long spreads widen relative to
short ones. A flattener is the reverse. From CD7.

**FI-CD11 [confirmed]** **CDS-bond basis.** `CDS-bond basis = CDS spread - bond credit spread`. Negative basis trade: buy the bond and buy protection. *NYF,
WIKI (Credit default swap).*

**FI-CD12 [confirmed]** **Quoting a CDS as a price.** High-yield CDS are quoted as a price: 100 less the upfront percent the protection buyer pays. A price below 100 means
the buyer pays upfront. *GlobalCapital, Wikipedia (Credit default swap index) (search extracts, December 23, 2026).*

### Worked example

Spread 3.2%, coupon 1%, duration 4.5: the buyer pays (3.2% - 1%) x 4.5 = 9.9% upfront.

---

## Common traps

- Adding a coupon to the wrong node, or discounting at next period's rate instead of the node's own.
- Capping the callable node after adding the coupon. Compare the ex-coupon value with the call price.
- Treating higher volatility as bad for every bond. It helps putables.
- Reading a high Z-spread on a callable as cheap. Check the OAS.
- Using today's default rate for later years without the survival probability.

## How Level II tests this topic

A small tree to work through, a bond with an option to reprice, a CVA table with a gap, and a trade to match to a view on the curve
or on credit. This is my own summary of the public outline, not of any exam.

## Open flags

None.
