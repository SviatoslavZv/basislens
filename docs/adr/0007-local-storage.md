# 7. Local storage in IndexedDB

Date: 2027-01-02

## Status

Accepted

## Context

BasisLens keeps the user's trades only in their browser. There is no account
and no server-side copy, so the browser database is the only place the data
lives. Browsers can delete it: Safari removes script-writable storage of a
site that has not been used for seven days, and every browser evicts the
least recently used sites when the disk runs low. IndexedDB can also be
missing (some private windows, company policies) and can be shared by several
open tabs that run different versions of the app.

## Decision

### Storage and schema

1. **IndexedDB through Dexie**, read in React with live queries. The database
   is the single source of truth; there is no second copy in a state library.
2. **Tables:** `transactions` and `settings` (cost basis method and other
   preferences, one typed key per setting).
3. **Indexes:** the primary key `id`, plus `executedAt` and `assetId`.
   Compound indexes are added only when a query needs them.
4. **Values:** decimals are stored as strings, moments as UTC milliseconds
   (ADR 0004). IDs come from `crypto.randomUUID()`.
5. **Fields for later stages:** every transaction has `source` (`"manual"` or
   `"csv"`), `createdAt` and `updatedAt`. The CSV fingerprint for idempotent
   import arrives in stage 2 together with its index, as the first real
   migration.
6. **Migrations** use Dexie versions. An existing version is never edited;
   each change adds a new version with an upgrade function and a test.

### Asset identifiers

7. **`assetId` is namespaced:** `"coingecko:bitcoin"`, as DefiLlama names
   coins by provider. The list of known namespaces lives in one constant, and
   an ID with no namespace or an unknown one is rejected when read.
8. **Changing the provider** means a crosswalk from the old IDs to the new
   ones and one Dexie migration that rewrites them, so the engine never sees
   the same coin under two IDs. An asset with no match keeps its ID and gets
   an issue; its cost basis still works, because it uses the user's own
   prices.
9. **Coin names and tickers are not stored** in the user's database: they are
   CoinGecko data (API Terms 6.2) and come from the server cache.

### Boundaries and errors

10. **The data layer lives in `src/data/`.** Components call its functions and
    hooks and never touch Dexie directly (ADR 0001).
11. **Every row is validated with Zod when read.** A row that fails is skipped,
    reported as a `corrupted-record` issue with its ID, and left untouched in
    the database, so one bad row never hides the rest of the portfolio.
12. **Storage errors are mapped in one place** to a small union:
    `unavailable`, `quota-exceeded`, `blocked` and `unknown`. A write either
    succeeds or returns one of them; nothing fails silently.
13. **Round trip is tested as a property:** for random transactions,
    domain → stored → domain returns the same values, using the existing
    fast-check arbitraries.

### Keeping the data

14. **`navigator.storage.persist()`** is requested when the first transaction
    is saved, and the app shows where the data lives and whether the browser
    protects it.
15. **Availability is checked on start.** Without IndexedDB the sample
    portfolio still works and the app explains why the user's own portfolio
    cannot be saved.
16. **Tabs and upgrades:** on `versionchange` the old tab closes its
    connection without reopening and asks the user to reload, so old code
    never writes into a newer schema.
17. **Deleting a trade** can be undone by adding the same record back from
    memory; there is no soft-delete flag that every query would have to
    filter.
18. **`deleteAllData()`** removes all the user's data; a settings screen will
    call it. The JSON backup stays in stage 2. It clears every table in one
    transaction instead of deleting the database, because open live queries
    do not notice a deleted database and would keep showing the old rows
    (changed 2027-01-02 after a test of live queries).

### Sample portfolio

19. **The sample portfolio lives in memory**, built from constants and
    read-only. It is never written to the database, so it cannot mix with
    the user's data.

## Consequences

- A backup is the only protection against a browser wiping its storage; the
  app says so plainly until stage 2 adds the JSON backup.
- Data in IndexedDB is readable by any script running on the site, so a
  strict Content Security Policy is required before `/app` is released.
- The data layer is tested in Node with `fake-indexeddb`.
- Switching the price provider is a planned migration, not a rewrite.
