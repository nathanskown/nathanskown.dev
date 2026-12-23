# Alternative Investments

Exam weight 5-10%. Four modules in the 2027 outline. Checked December 23, 2026.
Status marks and rules: see `README.md`. Worked examples use fictional figures.

Symbols: NOI net operating income, NAVPS net asset value per share, FFO funds from operations, AFFO adjusted FFO.

## Source keys

"Extract" means the passage was read through a search extract, not on the full page. The other pages below were downloaded
and the relevant passages read.

| Key | Source |
|---|---|
| NAREIT | Nareit glossary and guides to REITs |
| SEC | SEC investor pages on REITs and hedge funds |
| FOOL, FET | Motley Fool and Financial Edge pages on REIT value |
| CFIN | Corporate Finance Institute pages on property types and hedge funds |
| COST | CoStar and Crexi pages on property sectors (extract) |
| BISP | Bank for International Settlements paper on commercial property indexes (extract) |
| MITG | Fisher and Geltner, MIT slides on property indexes (extract) |
| MP | Mitchell and Pulvino (2001) on merger arbitrage (extract) |
| AQR | Hurst, Ooi and Pedersen on trend following (extract) |
| BGL | Brown, Goetzmann and Liang on funds of funds fees (extract) |
| SK | Seward and Kissel note on multi-strategy funds (extract) |
| HFW, IFEC | WealthManagement.com and Hong Kong's Investor and Financial Education Council on hedge fund styles |
| CFAI-R | CFA Institute public reading summaries (paraphrased, never copied) |
| WIKI | Wikipedia article on the named topic (only ever a second source) |

Exam-prep pages came up in searches. No entry rests on them and nothing was taken from them.

---

## 1. Commodities

**AI-CM1 [confirmed]** **Commodity sectors.** Energy, grains, base metals, livestock, precious metals and softs. They differ in storage, weather and politics.
*CFAI-R, WIKI (Commodity market).*

**AI-CM2 [confirmed]** **Valuing commodities.** Commodities pay no cash flow. Value rests on a forecast of future prices from supply and demand, less the cost of storing. *CFAI-R,
WIKI (Cost of carry).*

**AI-CM3 [confirmed]** **Traders in commodities.** Hedgers, speculators and arbitrageurs. *CFAI-R, WIKI (Commodity market).*

**AI-CM4 [confirmed]** **Contango and backwardation.** Contango: futures above spot. Backwardation: futures below spot. *WIKI (Contango), CFAI-R.*

**AI-CM5 [confirmed]** **What sets futures prices.** `Futures - spot = interest + storage - convenience yield`. *WIKI (Contango, Cost of carry).* *Two articles, plus CFAI-R for the
role of storage.*

**AI-CM6 [confirmed]** **Convenience yield.** The benefit of having the goods on hand. It is high when stocks are low, which pushes toward backwardation.
*WIKI (Convenience yield, Theory of storage), CFAI-R.*

**AI-CM7 [confirmed]** **Insurance theory (Keynes).** Producers sell futures to lock in prices and pay buyers for taking the risk, so futures sit below the
expected spot. *WIKI (Normal backwardation), CFAI-R.*

**AI-CM8 [confirmed]** **Hedging pressure.** Both producers and users hedge. The side with more hedging pays the premium. *CFAI-R, search extracts.*

**AI-CM9 [confirmed]** **Commodity total return.** `Total return = spot return + roll return + collateral return`. *CFAI-R, WIKI (Commodity price index).*

**AI-CM10 [confirmed]** **Roll return.** `Roll return = (near price - far price) / near price x share rolled`. Negative in contango, positive in backwardation. *CFAI-R,
WIKI (Contango, Commodity price index).*

**AI-CM11 [confirmed]** **Commodity index design.** Index design matters: which commodities, weights by production or by liquidity with caps, how contracts are rolled, how often it
rebalances. *CFAI-R, WIKI (S&P GSCI, Bloomberg Commodity Index).*

**AI-CM12 [confirmed]** **Commodity swap.** Fixed price for floating price, with no delivery. Lets a user lock in cost, or an investor gain exposure. *WIKI
(Commodity swap), CFAI-R.*

**AI-CM13 [flagged]** Exact payoffs of excess return, basis and variance swaps on commodities. One source only. Searched again December 23, 2026 and left out for good.

### Worked example

Near contract 50, far contract 52: roll return -4%. Spot return 5%, collateral 2%: total 3%.

---

## 2. Real estate

**AI-RE1 [confirmed]** **Features of property.** Every property is different, fixed in place, costly to trade, illiquid, and needs managing. *CFAI-R, CFIN, WIKI
(Real estate appraisal).*

**AI-RE2 [confirmed]** **Net operating income.** `NOI = rent and other income - vacancy - operating costs`. Before debt service, income tax and depreciation. *WIKI (Net operating
income), NAREIT, FOOL.*

**AI-RE3 [confirmed]** **Capitalization rate.** `Value = NOI / cap rate`. A lower cap rate means a higher price. *WIKI (Capitalization rate), NAREIT, FOOL.*

**AI-RE4 [confirmed]** **Cap rate and growth.** `Cap rate = discount rate - NOI growth`, with steady growth. *WIKI (Capitalization rate), arithmetic from the Gordon model.*

**AI-RE5 [confirmed]** **Three approaches to value.** Income (discount or capitalize NOI), cost (land plus rebuilding, less wear), sales comparison (adjust recent
sales). *WIKI (Real estate appraisal), CFAI-R.*

**AI-RE6 [confirmed]** **What drives demand.** Offices depend on jobs, with long leases. Warehouses depend on trade and online shopping. Shops depend on consumer spending.
Apartments depend on population. *COST, CFIN, WIKI.*

**AI-RE7 [confirmed]** **Length of leases.** Short leases, as with hotels, move fast with the economy. Long leases are steadier. *COST, derived from repricing.*

**AI-RE8 [confirmed]** **Appraisal smoothing.** Appraisal-based indexes lag the market and look too smooth. That understates risk and correlation with other assets. *BISP, MITG,
WIKI (Real estate appraisal).*

**AI-RE9 [confirmed]** **Property price indexes.** Transaction-based indexes. Repeat-sales: the same property sold twice. Hedonic: a regression that controls for features. *BISP, MITG,
WIKI (Case-Shiller).*

**AI-RE10 [derived]** **Due diligence.** Leases, tenants' credit, costs, title, condition, environmental risk, tax and zoning. Each feeds NOI, the cap rate or
legal ownership. From RE2 and RE3.

---

## 3. REITs

**AI-RT1 [confirmed]** **Equity and mortgage REITs.** Equity REITs own property and collect rent. Mortgage REITs hold property loans. *NAREIT, SEC, WIKI (Real estate investment trust).*

**AI-RT2 [confirmed]** **Paying out income.** REITs avoid company-level tax by paying out most taxable income (90% in the US). So they keep little cash and often issue shares to
grow. *NAREIT, WIKI (Real estate investment trust).*

**AI-RT3 [confirmed]** **NAV per share.** `NAVPS = (expected cash NOI / cap rate + other assets - debt - other liabilities) / shares`. *FET, FOOL, NAREIT.*

**AI-RT4 [confirmed]** **Net asset value and book value.** Use NAVPS because the balance sheet carries property at cost less depreciation, not at market value. *FET, FOOL, WIKI (Net asset
value).*

**AI-RT5 [confirmed]** **Funds from operations.** `FFO = net income + property depreciation - gains on property sales + losses`. *NAREIT, WIKI (Funds from operations).*

**AI-RT6 [confirmed]** **Adjusted funds from operations.** `AFFO = FFO - recurring capital spending and leasing costs - straight-line rent adjustment`. Closer to cash that can be paid out.
No standard definition. *NAREIT, WIKI (Funds from operations), FET.*

**AI-RT7 [confirmed]** **REIT values per share.** NAVPS, price-to-FFO or price-to-AFFO multiples, and discounted dividends or cash flow. *FET, FOOL.*

**AI-RT8 [confirmed]** **REITs or direct ownership.** For REITs: liquid, small amounts, professional managers, spread of properties. Against: moves with the stock market, little control,
dilution when new shares are issued. *SEC, NAREIT.*

**AI-RT9 [derived]** **Premium to net asset value.** A premium to NAVPS suggests the market expects growth or good managers, or that private values lag. From RT3 and RE8.

### Worked example

Next-year cash NOI $60 million, cap rate 6%: property $1,000 million. Other assets 40, debt 440, shares 30 million. NAVPS = 600 / 30 = $20.

---

## 4. Hedge funds

**AI-HF1 [confirmed]** **Features of hedge funds.** Hedge funds are lightly regulated, use leverage and short sales, limit withdrawals and charge management and incentive fees. *SEC,
WIKI (Hedge fund), CFAI-R.*

**AI-HF2 [confirmed]** **Long/short and market neutral.** Long/short equity: long good stocks, short weak ones, usually still net long. Market neutral: beta near zero, low return per trade,
so it uses leverage. *WIKI (Long/short equity, Market neutral), HFW.*

**AI-HF3 [confirmed]** **Short bias.** Net short. Returns tend to fall when stocks rise, so it diversifies but earns little over time. *HFW, WIKI (Short
selling).*

**AI-HF4 [confirmed]** **Merger arbitrage.** Cash deal: buy the target. Stock deal: buy the target and short the acquirer. Risk: the deal fails. *WIKI (Merger
arbitrage), HFW.*

**AI-HF5 [confirmed]** **Merger arbitrage returns.** Merger arbitrage pays like selling insurance: small steady gains, rare large losses, worst when markets crash. *MP finds it like
selling index puts, WIKI (Merger arbitrage).*

**AI-HF6 [derived]** **Merger arbitrage odds.** `Break-even chance of success = loss if it fails / (loss if it fails + gain if it closes)`. From HF4.

**AI-HF7 [confirmed]** **Distressed investing.** Buy claims on firms in or near bankruptcy. Illiquid and slow, tied to how the process ends. *WIKI (Distressed
securities), HFW.*

**AI-HF8 [confirmed]** **Convertible arbitrage.** Buy the convertible and short the stock in proportion to delta. It gains from volatility and a cheap option.
Risks: credit, liquidity and short squeezes. *WIKI (Convertible arbitrage), HFW, IFEC.*

**AI-HF9 [confirmed]** **Fixed-income arbitrage.** Small price gaps between related bonds, with heavy leverage. *HFW, CFAI-R on leverage.*

**AI-HF10 [confirmed]** **Global macro.** Bets on rates, currencies and countries, from judgment or models. *WIKI (Global macro), HFW, CFIN.*

**AI-HF11 [confirmed]** **Managed futures.** Mostly trend following across many markets, with low correlation to stocks. It has tended to do well in long
crises, but suffers when trends reverse fast. *AQR, WIKI (Managed futures account).*

**AI-HF12 [confirmed]** **Volatility trading.** Buy cheap and sell dear volatility, hedging delta. Being long volatility helps in a crash and costs money in calm
markets. *WIKI (Volatility arbitrage), CFAI-R.*

**AI-HF13 [confirmed]** **Life settlements.** Buy policies cheaply, pay premiums, collect at death. The risk is people living longer. *WIKI (Life settlement),
arithmetic: longer lives mean more premiums and later payment.*

**AI-HF14 [confirmed]** **Fund of funds.** Access and diversification, for a second layer of fees. *WIKI (Fund of funds), BGL.*

**AI-HF15 [confirmed]** **Netting risk.** A fund of funds pays incentive fees to winning funds even when others' losses wipe out the gain. In one
multi-strategy fund, gains and losses can be netted first. *BGL, SK.* Some multi-strategy funds pass such costs on, so read the terms.

**AI-HF16 [derived]** **Factor exposure.** Factor models split a fund's return into market exposures and what is left. If factors explain it, you are paying high fees for cheap
exposure. From the multifactor models in Portfolio Construction.

**AI-HF17 [confirmed]** **Hedge funds in a portfolio.** Hedge funds can raise a stock and bond portfolio's risk-adjusted return when correlation is low. Those that behave like stocks add
return more than diversification. *CFAI-R, WIKI (Hedge fund).*

**AI-HF18 [flagged]** Ranking of single strategies by how much each improves a 60/40 portfolio. One source only. Searched again December 23, 2026 and left out for good.

### Worked example

Cash offer $44, target trades at $40, falls to $30 if the deal fails. Break-even chance = 10 / (10 + 4) = 71%.

---

## Common traps

- Mixing up the shape of the curve and the return. Backwardation helps the long's roll return, not the spot return.
- Taking debt service or depreciation out of NOI.
- Using book equity for a REIT.
- Forgetting to remove gains on sales from FFO.
- Treating smooth appraisal returns as low risk.

## How Level II tests this topic

NAVPS, FFO and AFFO from a short table, a futures curve to break into three returns, and a strategy to match to its description. This is my own summary of the public outline, not of any exam.

## Open flags

CM13, HF18. Neither is used on a card or in a question.
