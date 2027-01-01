import * as fc from "fast-check";
import { describe, expect, it } from "vitest";

import { calculateCostBasis } from "@/domain/costBasis";
import type { Decimal } from "@/domain/decimal";
import { sumDecimals, ZERO } from "@/domain/decimal";
import type { CostBasisResult, Disposal, Transaction } from "@/domain/types";
import {
  COST_BASIS_METHODS,
  marketPriceArbitrary,
  transactionsArbitrary,
} from "@/test/arbitraries";

// Each property runs on hundreds of random portfolios. If one fails,
// fast-check shrinks the input to the smallest portfolio that still breaks it.
const RUNS = { numRuns: 300 } as const;

const methodArbitrary = fc.constantFrom(...COST_BASIS_METHODS);

function quantitiesOf(
  transactions: readonly Transaction[],
  type: Transaction["type"],
): Decimal[] {
  return transactions
    .filter((transaction) => transaction.type === type)
    .map((transaction) => transaction.quantity);
}

// Realized gain plus the paper gain on what is still held, valued at one
// market price.
function totalGain(result: CostBasisResult, marketPrice: Decimal): Decimal {
  const realized = sumDecimals(
    result.disposals.map((disposal) =>
      disposal.proceeds.minus(disposal.costBasis),
    ),
  );
  const unrealized = sumDecimals(
    result.openLots.map((lot) =>
      marketPrice.times(lot.remainingQuantity).minus(lot.remainingCost),
    ),
  );

  return realized.plus(unrealized);
}

function groupBySell(disposals: readonly Disposal[]): Disposal[][] {
  const groups = new Map<string, Disposal[]>();
  for (const disposal of disposals) {
    groups.set(disposal.sellId, [
      ...(groups.get(disposal.sellId) ?? []),
      disposal,
    ]);
  }
  return [...groups.values()];
}

describe("calculateCostBasis properties", () => {
  it("conserves quantity: every unit bought is either sold or still held", async () => {
    await fc.assert(
      fc.property(transactionsArbitrary, methodArbitrary, (txs, method) => {
        const result = calculateCostBasis(txs, method);

        const bought = sumDecimals(quantitiesOf(txs, "buy"));
        const sold = sumDecimals(result.disposals.map((d) => d.quantity));
        const held = sumDecimals(
          result.openLots.map((lot) => lot.remainingQuantity),
        );

        expect(bought.eq(sold.plus(held))).toBe(true);
      }),
      RUNS,
    );
  });

  it("accounts for every unit sold: matched to a lot or reported missing", async () => {
    await fc.assert(
      fc.property(transactionsArbitrary, methodArbitrary, (txs, method) => {
        const result = calculateCostBasis(txs, method);

        const sold = sumDecimals(quantitiesOf(txs, "sell"));
        const matched = sumDecimals(result.disposals.map((d) => d.quantity));
        const missing = sumDecimals(
          result.issues.map((issue) => issue.missingQuantity),
        );

        expect(sold.eq(matched.plus(missing))).toBe(true);
      }),
      RUNS,
    );
  });

  it("conserves cost: every dollar paid is either used or still in a lot", async () => {
    await fc.assert(
      fc.property(transactionsArbitrary, methodArbitrary, (txs, method) => {
        const result = calculateCostBasis(txs, method);

        const paid = sumDecimals(
          txs
            .filter((tx) => tx.type === "buy")
            .map((tx) => tx.quantity.times(tx.pricePerUnit).plus(tx.fee)),
        );
        const used = sumDecimals(result.disposals.map((d) => d.costBasis));
        const held = sumDecimals(
          result.openLots.map((lot) => lot.remainingCost),
        );

        expect(paid.eq(used.plus(held))).toBe(true);
      }),
      RUNS,
    );
  });

  it("gives the same total gain with every method", async () => {
    await fc.assert(
      fc.property(transactionsArbitrary, marketPriceArbitrary, (txs, price) => {
        const [first, ...others] = COST_BASIS_METHODS.map((method) =>
          totalGain(calculateCostBasis(txs, method), price),
        );

        for (const gain of others) {
          expect(gain.eq(first ?? gain)).toBe(true);
        }
      }),
      RUNS,
    );
  });

  it("does not depend on the order of the input", async () => {
    await fc.assert(
      fc.property(
        transactionsArbitrary.chain((txs) =>
          fc.tuple(
            fc.constant(txs),
            fc.shuffledSubarray(txs, {
              minLength: txs.length,
              maxLength: txs.length,
            }),
          ),
        ),
        methodArbitrary,
        ([txs, shuffled], method) => {
          expect(JSON.stringify(calculateCostBasis(shuffled, method))).toBe(
            JSON.stringify(calculateCostBasis(txs, method)),
          );
        },
      ),
      RUNS,
    );
  });

  it("never leaves empty or negative lots and pieces", async () => {
    await fc.assert(
      fc.property(transactionsArbitrary, methodArbitrary, (txs, method) => {
        const result = calculateCostBasis(txs, method);

        for (const lot of result.openLots) {
          expect(lot.remainingQuantity.gt(ZERO)).toBe(true);
          expect(lot.remainingCost.gte(ZERO)).toBe(true);
        }
        for (const disposal of result.disposals) {
          expect(disposal.quantity.gt(ZERO)).toBe(true);
        }
      }),
      RUNS,
    );
  });

  it("takes lots in the order each method promises", async () => {
    await fc.assert(
      fc.property(transactionsArbitrary, (txs) => {
        const inOrder = (
          method: (typeof COST_BASIS_METHODS)[number],
          isOrdered: (a: Disposal, b: Disposal) => boolean,
        ): void => {
          for (const pieces of groupBySell(
            calculateCostBasis(txs, method).disposals,
          )) {
            pieces.slice(1).forEach((piece, index) => {
              const previous = pieces[index];
              if (previous) {
                expect(isOrdered(previous, piece)).toBe(true);
              }
            });
          }
        };

        inOrder("fifo", (a, b) => a.acquiredAt <= b.acquiredAt);
        inOrder("lifo", (a, b) => a.acquiredAt >= b.acquiredAt);
        // Unit cost a ≥ unit cost b, compared without division.
        inOrder("hifo", (a, b) =>
          a.costBasis.times(b.quantity).gte(b.costBasis.times(a.quantity)),
        );
      }),
      RUNS,
    );
  });
});
