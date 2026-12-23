# Derivatives

Exam weight 5-10%. Two modules in the 2027 outline. Checked December 23, 2026.
Status marks and rules: see `README.md`. Worked examples use fictional figures.

Symbols: S underlying price, F forward price, K strike, r risk-free rate, T years, DF discount factor, π risk-neutral up probability.

## Source keys

"Extract" means the passage was read through a search extract, not on the full page. Course notes below were downloaded
and the relevant passages read.

| Key | Source |
|---|---|
| HAU | Haugh, Columbia University, notes on forwards, swaps, futures, options and Black-Scholes |
| DAM | Damodaran, New York University, option pricing chapter |
| OIC | Options Industry Council education pages on the Greeks and implied volatility |
| CME | CME Group pages on Treasury futures (extract) |
| MW | MathWorks documentation on bond futures (extract) |
| CFAI-R | CFA Institute public reading summaries (paraphrased, never copied) |
| WIKI | Wikipedia article on the named topic (only ever a second source) |

Exam-prep pages came up in searches. No entry rests on them and nothing was taken from them.

---

## 1. Forwards and futures

**DV-FW1 [confirmed]** **Price and value.** The price is the fixed rate in the contract, set so the value starts at zero. The value
changes afterward. *HAU, CFAI-R.*

**DV-FW2 [confirmed]** **Forward arbitrage.** Two positions with the same future cash flows must cost the same today. If a forward is too high, buy
the asset with borrowed money and sell the forward. If too low, do the reverse. *HAU, CFAI-R, WIKI (Forward price).*

**DV-FW3 [confirmed]** **Forward price with no cash flows.** `F = S x (1 + r)^T` with no cash flows. *HAU, WIKI (Forward price).*

**DV-FW4 [confirmed]** **Forward price with benefits and costs.** Benefits lower the forward price and costs raise it. `F = (S - PV of dividends) x (1 + r)^T`. *HAU, WIKI
(Forward price).*

**DV-FW5 [confirmed]** **Index forward price.** Index with a dividend yield, continuous rates: `F = S x e^((r - dividend yield) x T)`. *HAU, WIKI (Forward price).*

**DV-FW6 [confirmed]** **Value of a forward.** `Value of a long forward = PV(new forward price - contract price)`, discounted over the time left. *HAU, WIKI
(Forward contract).*

**DV-FW7 [confirmed]** **Marking to market.** Futures are marked to market daily, so value resets to zero each day. For pricing here, treat them like forwards.
*HAU, WIKI (Futures contract), CFAI-R.*

**DV-FW8 [confirmed]** **FRA fixed rate.** FRA fixed rate = the forward rate implied by the two spot rates around it, simple interest. *HAU, WIKI (Forward rate
agreement).*

**DV-FW9 [confirmed]** **FRA payoff.** `FRA payoff at the start of the loan = N x days x (market rate - FRA rate) / (1 + market rate x days)`, days as a
fraction of the year. The long gains when rates rise. *WIKI (Forward rate agreement), HAU.*

**DV-FW10 [confirmed]** **Bond futures delivery.** The short picks which bond to deliver and picks the cheapest. Conversion factors put different bonds
on one scale. `Invoice = futures price x CF + accrued interest`. *CME, MW, WIKI (Conversion factor).*

**DV-FW11 [derived]** **Bond futures price.** `Bond futures price = [(full price - PV of coupons) x (1 + r)^T - accrued interest at delivery] / CF`. From FW4 and
FW10. Full price means the quoted price plus accrued interest.

### Worked example

S 80, a dividend of 1 in three months, r 5%, T 0.5. PV of dividend 0.988. F = (80 - 0.988) x 1.05^0.5 = 80.96.

---

## 2. Swaps

**DV-SW1 [confirmed]** **Swap fixed rate.** `Swap fixed rate = (1 - last DF) / sum of DFs`, per period. It makes the fixed leg worth par. *HAU, WIKI (Interest
rate swap).*

**DV-SW2 [confirmed]** **A swap as two bonds.** A swap is long one bond and short another. Receive-fixed is long a fixed bond and short a floater. *HAU, CFAI-R,
WIKI (Interest rate swap).*

**DV-SW3 [derived]** **Swap value.** `Value to receive fixed = N x (old rate - new swap rate) x sum of remaining DFs`, on a payment date. Pay-fixed is the
negative. From SW1 and SW2: the floater is worth par on that date.

**DV-SW4 [confirmed]** **Currency swap.** Each leg is a bond in its own currency, priced with its own curve. Principal is exchanged at the
start and the end. *WIKI (Currency swap, Cross-currency swap), CFAI-R.*

**DV-SW5 [derived]** **Value of a currency swap.** `Currency swap value = value of the bond received - value of the bond paid x spot rate`, in one currency. From SW4.

**DV-SW6 [confirmed]** **Equity swap.** One side pays the return on a stock or index, the other pays fixed, floating or another equity return.
*WIKI (Equity swap), CFAI-R.*

**DV-SW7 [derived]** **Value of an equity swap.** `Value to receive equity, pay fixed = N x (index now / index at last reset) - value of the fixed bond`. The payment
can go negative, so the equity receiver may pay on both legs. From SW2 and SW6.

### Worked example

DFs 0.970, 0.935, 0.900. Fixed rate = 0.100 / 2.805 = 3.57%.
A year later DFs are 0.965 and 0.925. Receive fixed on 50 million at 3.565%: 50m x (0.03565 x 1.890 + 0.925 - 1) = -381,075.

---

## 3. Binomial options

**DV-BN1 [confirmed]** **Risk-neutral probability.** `π = (1 + r - d) / (u - d)`. Risk-neutral, so it isn't the real chance of a rise. *HAU, DAM, WIKI (Binomial options
pricing model).*

**DV-BN2 [confirmed]** **Binomial option value.** `Option value = [π x up payoff + (1 - π) x down payoff] / (1 + r)`. *HAU, WIKI (Binomial), CFAI-R.*

**DV-BN3 [confirmed]** **Hedge ratio.** `Hedge ratio = (up payoff - down payoff) / (up price - down price)`. Positive for calls, negative for puts. *HAU, DAM,
WIKI (Binomial).*

**DV-BN4 [confirmed]** **Arbitrage with replication.** A call is a hedge ratio of shares bought partly with borrowed money. If the option costs more than
that portfolio, sell the option and buy the portfolio. *HAU, DAM, CFAI-R.*

**DV-BN5 [confirmed]** **Two-period trees.** Value each later node, then step back. For American options, use the higher of the node value and
exercise value. *HAU, WIKI (Binomial), CFAI-R.*

**DV-BN6 [confirmed]** **Early exercise.** An American call on a stock with no dividends is never worth exercising early. With a dividend it can
be, just before the payment. Deep in-the-money puts can be. *HAU, DAM.*

**DV-BN7 [confirmed]** **Put-call parity.** `Call - put = S - PV(K)` for European options with no dividends. *WIKI (Put-call parity), HAU, DAM.*

**DV-BN8 [derived]** **Interest rate option on a tree.** Payoff = notional x (rate - strike) for a call, or strike - rate for a put. Work
back at each node's own rate with 50% probabilities. From BN2 and the rate tree in Fixed Income.

### Worked example

S 100, K 100, u 1.2, d 0.8, r 5%, two periods. π = 0.625. Put payoffs 0, 4, 36. Up node 1.43, down node 15.24.
European put 6.29. American: exercise at the down node for 20, so 7.99.

---

## 4. Black-Scholes-Merton and Black

**DV-BS1 [confirmed]** **Assumptions of the model.** Prices are lognormal and move smoothly, constant known volatility and risk-free rate, no costs or taxes,
short selling allowed, continuous trading, European exercise. *HAU, WIKI (Black-Scholes), DAM, CFAI-R.*

**DV-BS2 [confirmed]** **Black-Scholes-Merton call.** `Call = S x N(d1) - PV(K) x N(d2)`. Holding N(d1) shares, partly paid for with borrowing of `PV(K) x N(d2)`. *HAU, WIKI
(Black-Scholes), CFAI-R.*

**DV-BS3 [confirmed]** **Black-Scholes-Merton put.** `Put = PV(K) x N(-d2) - S x N(-d1)`. Long bonds, short shares. *HAU, WIKI (Black-Scholes).*

**DV-BS4 [confirmed]** **Meaning of N(d1) and N(d2).** N(d2) is the risk-neutral chance that a call finishes in the money. N(d1) is the call's delta. *WIKI
(Black-Scholes), CFAI-R.*

**DV-BS5 [confirmed]** **Dividends and foreign interest.** Dividends or a foreign interest rate: replace S with `S x e^(-yield x T)`. They lower calls and raise puts. *DAM, WIKI
(Black-Scholes), HAU.*

**DV-BS6 [confirmed]** **Black model.** Options on futures and forwards. Replace S with the futures price and discount both terms. *WIKI (Black
model), CFAI-R, HAU.*

**DV-BS7 [confirmed]** **Caps and floors.** A cap is a set of calls on a rate (caplets). A floor is a set of puts (floorlets). *WIKI (Interest rate cap and
floor), CFAI-R.*

**DV-BS8 [derived]** **Long a cap, short a floor.** Same strike: long cap and short floor equals a pay-fixed swap. From BS7: one pays when rates are above the strike, the
other costs when below.

**DV-BS9 [confirmed]** **Swaptions.** Payer swaption: right to pay fixed. Gains when rates rise. Receiver swaption: right to receive fixed. Gains when rates
fall. *WIKI (Swaption), CFAI-R.*

**DV-BS10 [derived]** **Callable bonds and swaptions.** A callable bond is a straight bond less a receiver swaption. Both the call and the swaption pay off when rates fall.
*CFAI-R agrees.*

---

## 5. Greeks and volatility

**DV-GK1 [confirmed]** **Delta.** Change in option price per one-unit change in the underlying. Calls 0 to 1, puts -1 to 0. *OIC, WIKI (Greeks),
HAU.*

**DV-GK2 [confirmed]** **Gamma.** Change in delta. Positive for all long options, and largest at the money near expiration. *OIC, WIKI (Greeks),
HAU.*

**DV-GK3 [confirmed]** **Vega.** Price change per change in volatility. Positive for all long options. *OIC, WIKI (Greeks).*

**DV-GK4 [confirmed]** **Theta.** Price change as time passes. Usually negative for long options. *OIC, WIKI (Greeks).*

**DV-GK5 [confirmed]** **Rho.** Price change per change in rates. Positive for calls, negative for puts. *OIC, WIKI (Greeks).*

**DV-GK6 [confirmed]** **Delta hedge.** `Shares needed = -option position x delta`. Short calls are hedged by buying shares. *HAU, WIKI (Delta
neutral), OIC.*

**DV-GK7 [confirmed]** **Delta plus gamma.** `Option price change = delta x move + 0.5 x gamma x move^2`. Delta alone misses the curve. *HAU, WIKI (Greeks), CFAI-R.*

**DV-GK8 [confirmed]** **Gamma risk.** A delta hedge fails if the price jumps. Short options are short gamma and lose on a jump either way.
*HAU, CFAI-R, OIC.*

**DV-GK9 [confirmed]** **Hedging gamma.** A delta hedge must be rebalanced as delta changes. Stock has a gamma of zero, so gamma is hedged only with options.
*HAU, WIKI (Delta neutral).*

**DV-GK10 [confirmed]** **Implied volatility.** The volatility that makes the model price equal the market price. It looks ahead. Historical
volatility looks back. *OIC, WIKI (Implied volatility), CFAI-R.*

**DV-GK11 [confirmed]** **Volatility skew.** If BSM held, implied volatility would be the same at every strike and date. In practice it forms a smile or skew.
*WIKI (Volatility smile), HAU, CFAI-R.*

**DV-GK12 [derived]** **Trading volatility.** If you expect more volatility than implied, buy options and delta hedge. If less, sell. From GK3 and
GK10.

---

## Common traps

- Mixing simple and compound rates. FRAs and swaps use simple day-count interest. Equity and bond forwards compound.
- Forgetting to discount an FRA payoff, since it is paid at the start of the loan period.
- Forgetting the conversion factor or the accrued interest in a bond futures price.
- Not checking for early exercise at the middle node of an American put.
- Using the real-world chance of a rise in place of π.

## How Level II tests this topic

Small calculations with a table of rates, then a question on who gains or what the arbitrage is. Greeks come as a position to hedge.
This is my own summary of the public outline, not of any exam.

## Open flags

None.
