# 5. Lot matching rules

Date: 2027-01-01

## Status

Accepted

## Context

The engine has to decide how a sell consumes earlier buys. Before writing it,
we compared how the market leaders (Koinly, CoinTracker, CoinLedger, the
Coinbase and Kraken tax centers) handle the same questions, and checked the
IRS digital asset FAQs (FAQ 50, 52, 53, 56, 86).

Findings:

- All leaders add buy fees to the cost basis, as IRS FAQ 56 requires.
- IRS FAQ 52 reduces the amount realized by the transaction costs of the sale.
- FIFO is the IRS default; LIFO and HIFO are forms of specific
  identification, and every leader offers all three.
- Since 2025 the IRS requires cost basis per wallet or account.
- Trades with the same timestamp are a known pain point: Koinly users report
  "missing purchase history" errors when a sell is ordered before a buy made
  in the same minute.
- The holding period starts on the day after the acquisition (FAQ 50), and a
  gain is long-term only if the asset was held for more than one year.

## Decision

1. **Buy fee** is part of the lot's total cost.
2. **Sell fee** reduces the proceeds. When one sell consumes several lots, the
   fee is split between them in proportion to quantity, and the last piece
   takes the exact remainder.
3. **Partial lots**: the cost basis of a piece is the lot's remaining cost
   multiplied by the share of the remaining quantity it takes. The piece that
   empties a lot takes the exact remaining cost, so no digits are lost.
4. **Order of lots** for a sell:
   - FIFO: oldest acquisition first;
   - LIFO: newest acquisition first;
   - HIFO: highest cost per unit first;
   - ties: earlier acquisition first, then the smaller buy id, so the result
     is always the same.
5. **Order of transactions**: by execution time; at the same moment buys go
   before sells; then by id. A sell can therefore use a buy made in the same
   second, and the result does not depend on the order of rows in a file.
6. **Not enough lots**: the covered part becomes disposals as usual. The
   missing quantity becomes an `insufficient-lots` issue. The engine never
   assumes a zero cost basis on its own. The covered part gets its share of
   the net proceeds once, before any lot is taken, so the total does not
   depend on the method (added 2027-01-01 after the property-based tests
   found a difference in the last digit).
7. **Holding period**: long-term when the disposal happens after the
   one-year anniversary of the acquisition date, with dates taken in UTC.
   Precisely, the first long-term day is one year after the day after the
   acquisition, so buys on 28 and 29 February 2024 both become long-term on
   1 March 2025, and a buy on 28 February 2015 sold on 29 February 2016 is
   still short-term (added 2027-01-02).
8. **Scope**: one portfolio is one wallet or account. Several wallets and
   transfers between them stay in the roadmap.

## Consequences

- Totals add up exactly: the sum of the pieces always equals the lot and the
  sell they came from.
- The engine is deterministic, which the property-based tests rely on.
- Users see missing history as an issue instead of a silently wrong gain.
- The rules are written down once here and explained on the Methodology page.
