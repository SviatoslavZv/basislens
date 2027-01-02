# 6. Price data provider

Date: 2027-01-02

## Status

Accepted

## Context

BasisLens needs current prices to value open positions and daily prices for
the portfolio chart. The project is free, has no budget for data, and must
not depend on data it is not allowed to show.

The prices of the user's own trades do not come from a provider: they are
entered by hand or imported from an exchange CSV. Market data is needed only
for current value, the chart and an optional "fill in the price" hint when a
recent trade is entered by hand.

We compared free providers in October 2026 and checked them again on
2 January 2027:

| Provider           | Free history | Key      | Terms for a public site                   |
| ------------------ | ------------ | -------- | ----------------------------------------- |
| CoinGecko Demo     | 1 year daily | free key | allowed with attribution                  |
| CoinPaprika Free   | 1 year daily | none     | personal use only                         |
| CoinMarketCap Free | almost none  | free key | not useful                                |
| DefiLlama          | longer       | none     | personal, non-commercial; no republishing |
| CoinDesk Data      | none         | —        | free tier closed on 21 May 2026           |

Coinbase, Binance and Kraken were rejected in October 2026 because their
market data terms do not allow showing the data in a third-party app.

## Decision

1. **CoinGecko Demo is the only provider in Core.** Limits: 100 requests per
   minute, 10,000 per month, one year of daily history.
2. **All requests go through our own Route Handler.** The key lives only in
   `.env.local` and in Vercel, without the `NEXT_PUBLIC_` prefix, so it never
   reaches the browser.
3. **Caching follows the CoinGecko API Terms (version of 5 September 2025):**
   the server cache is refreshed at least every 24 hours (6.1.1), nothing is
   stored in the repository or the user's backup (6.2), and the cache is
   dropped if access ends (6.1.4). The cache holds market prices only, never
   user data.
4. **Attribution**: "Powered by CoinGecko" with a link, shown prominently in
   a legible font no smaller than 10 pt (4.3).
5. **Terms of Use and Privacy pages** meet section 7: the API is CoinGecko's
   property, CoinGecko is not liable, and we warn about data limits and
   crypto volatility.
6. **`PriceProvider` interface**: the rest of the app never calls CoinGecko
   directly, so a second provider can be added without touching it. Without
   a key the provider falls back to CoinGecko's keyless API for local runs.
7. **When the API is unavailable** the app shows the last cached prices with
   a "prices as of …" badge instead of an error.

The app is free. The Ko-fi link supports the author and does not sell access
to data; the terms do not mention donations and forbid only reselling,
sub-licensing or redistributing API access (4.1.6).

## Consequences

- The chart covers at most one year; there is no "All" period.
- A price hint is offered only for trades from the last year; older trades
  need the user's own price, as in any CSV import.
- The monthly limit is enough only with caching, so prices are fetched per
  asset list and reused, never per page view.
- CoinPaprika stays a candidate second provider in the roadmap, because free
  tiers can close, as CoinDesk Data's did.
