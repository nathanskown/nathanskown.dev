# Economics

Exam weight 5-10%. Two modules in the 2027 outline. Checked December 23, 2026.
Status marks and rules: see `README.md`. Worked examples use fictional figures.

Quotes here are A/B: units of A for one unit of B. B is the base currency. USD/EUR 1.10 means $1.10 buys one euro.

## Source keys

"Extract" means the passage was read through a search extract, not on the full page. The other pages below were downloaded
and the relevant passages read.

| Key | Source |
|---|---|
| RBA | Reserve Bank of Australia explainers on exchange rates and economic growth |
| BIS | Bank for International Settlements papers on carry trades and covered parity |
| FEDK | Federal Reserve working paper on leading indicators of currency crises |
| SAY | Saylor Academy international finance text (purchasing power parity) |
| IMF | International Monetary Fund explainer on real exchange rates, a working paper on currency risk premiums and Rogoff's lecture (extract) |
| OSLO | University of Oslo lecture on the sticky-price exchange rate model (extract) |
| FRED | St. Louis Fed FRED Blog on real exchange rates (extract) |
| CFAI-R | CFA Institute public reading summaries (paraphrased, never copied) |
| WIKI | Wikipedia article on the named topic (only ever a second source) |

Exam-prep pages came up in searches. No entry rests on them and nothing was taken from them.

---

## 1. Quotes and arbitrage

**EC-FX1 [confirmed]** **Bid and offer.** The dealer buys the base currency at the bid and sells it at the offer. The offer is higher. You always get the worse
side. *CFAI-R, WIKI (Bid-ask spread).*

**EC-FX2 [confirmed]** **Width of the spread.** Spreads widen with volatility, large trades, thinly traded pairs and quiet hours. *CFAI-R, WIKI (Foreign exchange
market, Bid-ask spread).*

**EC-FX3 [confirmed]** **Triangular arbitrage.** Build the cross rate from two quotes. There is a profit only if the dealer's bid is above the
implied offer, or the dealer's offer is below the implied bid. *CFAI-R, WIKI (Triangular arbitrage).*

**EC-FX4 [derived]** **Implied cross rate.** `A/C bid = A/B bid x B/C bid`. `A/C offer = A/B offer x B/C offer`. To flip a
quote, `B/A bid = 1 / (A/B offer)`. From FX1.

**EC-FX5 [confirmed]** **Covered interest parity.** `Forward A/B = Spot A/B x (1 + i_A x t) / (1 + i_B x t)`. Arbitrage enforces it. *WIKI
(Interest rate parity), BIS, CFAI-R.*

**EC-FX6 [derived]** **Forward premium.** The base currency trades at a forward premium when its interest rate is the lower one. From FX5.

**EC-FX7 [confirmed]** **Forward points.** Forward points are added to spot after dividing by 10,000 (by 100 for yen quotes). *CFAI-R, WIKI (Foreign exchange
market) for the convention.*

**EC-FX8 [derived]** **Value of a currency forward.** `Value of a forward long the base currency = N x (new forward - contract forward) / (1 + i_A x t)`. Use the forward for
the time left, and discount at the price currency's rate. From forward pricing and FX5. Close a long at the bid.

### Worked example

USD/EUR 1.1000-1.1002, JPY/USD 150.00-150.05. Implied JPY/EUR 165.00-165.09. A dealer quotes 165.20-165.25.
Buy euros at 165.085 through dollars, sell to the dealer at 165.20. Profit 0.115 yen per euro.

---

## 2. Parity conditions

**EC-PR1 [confirmed]** **Uncovered interest parity.** `expected change in A/B = i_A - i_B`, about. The high-rate currency should weaken. It
isn't enforced by arbitrage. *WIKI (Interest rate parity), CFAI-R.*

**EC-PR2 [confirmed]** **Uncovered parity in practice.** In practice, high-rate currencies tend not to weaken as much as parity says in the short and medium term. *BIS, CFAI-R.*

**EC-PR3 [confirmed]** **Relative purchasing power parity.** `change in A/B = inflation in A - inflation in B`, about. The high-inflation currency
weakens. *SAY, WIKI (Purchasing power parity), CFAI-R.*

**EC-PR4 [confirmed]** **Purchasing power parity over time.** Parity in purchasing power is a poor short-run guide but works better over many years. *SAY, CFAI-R, WIKI.*

**EC-PR5 [confirmed]** **Fisher effect.** `nominal rate = real rate + expected inflation`. International version: `rate gap = expected inflation
gap`. It assumes equal real rates. *WIKI (Fisher hypothesis, International Fisher effect), CFAI-R.*

**EC-PR6 [confirmed]** **Forward rate as a forecast.** If covered and uncovered parity both hold, the forward rate is an unbiased forecast of the future spot rate. *CFAI-R,
WIKI (Interest rate parity).*

**EC-PR7 [confirmed]** **Equal real rates.** If uncovered parity and purchasing power parity both hold, real interest rates are equal everywhere. *CFAI-R, WIKI
(Interest rate parity).*

**EC-PR8 [confirmed]** **Real exchange rate.** `Real exchange rate A/B = nominal A/B x price level in B / price level in A`. *WIKI (Real exchange rate), IMF (extract), FRED.*

**EC-PR9 [confirmed]** **Carry trade.** Borrow the low-rate currency, invest in the high-rate one, leave it unhedged. It bets against uncovered
parity. *BIS, WIKI (Carry), CFAI-R.*

**EC-PR10 [confirmed]** **Carry trade risk.** Carry trades earn steady small gains and sometimes crash, usually when volatility jumps. *BIS, CFAI-R.*

**EC-PR11 [derived]** **Carry trade return.** `Carry return = (1 + high rate) x (1 + change in the high-rate currency) - (1 + low rate)`. From PR9.

---

## 3. What moves exchange rates

**EC-MV1 [confirmed]** **Current account deficits.** Lasting current account deficits tend to weaken a currency over time, and surpluses strengthen it. It can take years.
*CFAI-R, WIKI (Balance of payments), RBA.*

**EC-MV2 [confirmed]** **Capital inflows.** Capital inflows strengthen a currency. Large inflows can cause a boom, asset bubbles and overvaluation. *CFAI-R, RBA,
WIKI (Capital control).*

**EC-MV3 [confirmed]** **Mundell-Fleming.** Mundell-Fleming, high capital mobility, floating rates. Easy money: currency weakens. Loose fiscal policy: rates rise,
capital flows in, currency strengthens. *WIKI (Mundell-Fleming), CFAI-R.*

**EC-MV4 [confirmed]** **Policy mix with free capital.** With high mobility, loose fiscal and tight monetary policy together strengthen the currency most. *CFAI-R, derived from
MV3.*

**EC-MV5 [derived]** **Low capital mobility.** With low mobility, the trade balance dominates. Loose fiscal and loose monetary policy raise imports, so the currency
weakens. From MV3, with the capital flow effect removed.

**EC-MV6 [confirmed]** **Monetary view.** Faster money growth brings inflation, which weakens the currency through purchasing power parity.
*CFAI-R, WIKI (Overshooting model).*

**EC-MV7 [confirmed]** **Overshooting (Dornbusch).** Prices are slow to adjust, so after easing the currency falls past its long-run level, then
recovers. *WIKI (Overshooting model), IMF (Rogoff lecture, extract), OSLO.*

**EC-MV8 [confirmed]** **Portfolio balance view.** Lasting deficits add government debt. Investors want a higher return or a weaker currency to
hold it, so over the long run the currency tends to weaken. Evidence on its size is mixed. *IMF (extract), CFAI-R.*

**EC-MV9 [confirmed]** **Central bank intervention.** Central bank intervention has limited effect in deep, developed currency markets. It works better where reserves are large
relative to trading. *CFAI-R, RBA, WIKI (Currency intervention).*

**EC-MV10 [confirmed]** **Capital controls.** Capital controls aim to stop inflow surges, overvaluation and bubbles. *WIKI (Capital control), CFAI-R.*

**EC-MV11 [confirmed]** **Warning signs of a crisis.** Falling reserves, a currency well above its usual level, a fixed exchange rate, fast
growth in money, a banking crisis, higher inflation and worse terms of trade. *FEDK, CFAI-R, WIKI (Currency crisis).*

---

## 4. Growth

**EC-GR1 [confirmed]** **Growth accounting.** `GDP growth = TFP growth + α x capital growth + (1 - α) x labor growth`. α is capital's share of income. *WIKI (Growth
accounting), CFAI-R.*

**EC-GR2 [confirmed]** **Potential growth.** `Potential GDP growth = labor force growth + labor productivity growth`. *CFAI-R, RBA, WIKI (Potential output).*

**EC-GR3 [derived]** **Labor productivity growth.** `Labor productivity growth = TFP growth + α x growth in capital per worker`. Rearranged from GR1 and GR2.

**EC-GR4 [confirmed]** **Capital deepening.** More capital per worker. It moves along the production curve and has diminishing returns. Technology
shifts the whole curve up. *CFAI-R, WIKI (Capital deepening, Solow-Swan), RBA.*

**EC-GR5 [confirmed]** **Earnings and potential growth.** Over the long run, earnings can't grow faster than potential GDP. So stock prices are tied to it too. *CFAI-R, derived:
otherwise profits would exceed the whole economy.*

**EC-GR6 [confirmed]** **Output above potential.** Actual GDP above potential points to rising inflation. That is bad for bonds. *CFAI-R, WIKI (Potential output).*

**EC-GR7 [confirmed]** **Labor supply.** Labor supply depends on population, participation and immigration. *CFAI-R, RBA, WIKI (Participation rate).*

**EC-GR8 [confirmed]** **Natural resources and Dutch disease.** Natural resources help but aren't required. What matters is access to them. Heavy exports can push up the currency and hurt
other industries (Dutch disease). *WIKI (Dutch disease, Resource curse), CFAI-R.*

**EC-GR9 [confirmed]** **Classical growth theory (Malthus).** Gains in income raise population until income falls back to subsistence. *WIKI (Malthusianism), CFAI-R.*

**EC-GR10 [confirmed]** **Neoclassical growth theory (Solow).** Diminishing returns to capital. More saving lifts the level of output, but not long-run growth. That
comes from technology, set outside the model. *WIKI (Solow-Swan), CFAI-R.*

**EC-GR11 [confirmed]** **Steady state growth.** `growth in output per worker = TFP growth / (1 - α)`. `Total growth = that + labor force growth`. *CFAI-R,
WIKI (Solow-Swan).*

**EC-GR12 [confirmed]** **Endogenous growth theory.** Technology comes from choices inside the model. Capital in the broad sense needn't have diminishing
returns, so more saving can lift growth for good. *WIKI (Endogenous growth), CFAI-R.*

**EC-GR13 [confirmed]** **Convergence.** Absolute: poor countries catch up regardless. Conditional: they catch up to their own steady state. Club:
only those with the right institutions catch up. *WIKI (Convergence), CFAI-R.*

**EC-GR14 [confirmed]** **Research and spillovers.** Firms underinvest in research because others copy the gains. That spillover is the case for tax breaks and patents. *WIKI
(Endogenous growth), CFAI-R.*

**EC-GR15 [confirmed]** **Open economies.** Open economies tend to grow faster: larger markets, more competition, foreign capital and shared technology. *CFAI-R, WIKI
(Convergence).*

**EC-GR16 [confirmed]** **What holds growth back.** Growth is held back by low saving, weak property rights, instability, poor schooling and health, and trade barriers.
*CFAI-R, WIKI (Convergence).*

### Worked example

TFP 1.2%, α 0.3, capital growth 4%, labor growth 1%. GDP growth = 1.2 + 1.2 + 0.7 = 3.1%.

---

## Common traps

- Reading the quote backward. Name the base currency first.
- Discounting a currency forward at the base currency's rate. Use the price currency's.
- Saying covered parity predicts the spot rate. It only fixes the forward.
- Treating capital deepening as a source of permanent growth in the neoclassical model.
- Mixing up a level effect and a growth effect.

## How Level II tests this topic

Bid-offer tables for a profit or a mark-to-market, then which parity condition a statement describes. Growth questions name a theory or ask
for potential GDP. This is my own summary of the public outline, not of any exam.

## Open flags

None.
