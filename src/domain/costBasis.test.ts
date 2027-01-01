import { describe, expect, it } from "vitest";

import { calculateCostBasis } from "@/domain/costBasis";
import { toDecimal, ZERO } from "@/domain/decimal";
import type {
  BuyTransaction,
  SellTransaction,
  Timestamp,
} from "@/domain/types";

type TradeInput = {
  id: string;
  day: number;
  quantity: string;
  price: string;
  fee?: string;
  assetId?: string;
};

// Day numbers keep the tests readable; all trades happen in January 2026.
function toTimestamp(day: number): Timestamp {
  return Date.UTC(2026, 0, day);
}

function buy(input: TradeInput): BuyTransaction {
  return {
    id: input.id,
    type: "buy",
    assetId: input.assetId ?? "bitcoin",
    executedAt: toTimestamp(input.day),
    quantity: toDecimal(input.quantity),
    pricePerUnit: toDecimal(input.price),
    fee: toDecimal(input.fee ?? "0"),
  };
}

function sell(input: TradeInput): SellTransaction {
  return { ...buy(input), type: "sell" };
}

describe("calculateCostBasis", () => {
  it("returns empty results for no transactions", () => {
    const result = calculateCostBasis([]);

    expect(result.openLots).toEqual([]);
    expect(result.disposals).toEqual([]);
    expect(result.issues).toEqual([]);
  });

  it("keeps a buy as an open lot", () => {
    const result = calculateCostBasis([
      buy({ id: "b1", day: 1, quantity: "2", price: "100" }),
    ]);

    expect(result.openLots).toHaveLength(1);
    expect(result.openLots[0]?.remainingQuantity.eq("2")).toBe(true);
    expect(result.disposals).toEqual([]);
  });

  it("takes a proportional share of the lot cost for a partial sell", () => {
    const result = calculateCostBasis([
      buy({ id: "b1", day: 1, quantity: "4", price: "100", fee: "4" }),
      sell({ id: "s1", day: 2, quantity: "1", price: "150" }),
    ]);

    const [disposal] = result.disposals;
    const [lot] = result.openLots;

    // Lot cost 4 × 100 + 4 = 404, a quarter of it is 101.
    expect(disposal?.costBasis.eq("101")).toBe(true);
    expect(disposal?.proceeds.eq("150")).toBe(true);
    expect(lot?.remainingQuantity.eq("3")).toBe(true);
    expect(lot?.remainingCost.eq("303")).toBe(true);
  });

  it("sells the oldest lot first and splits a sell across lots", () => {
    const result = calculateCostBasis([
      buy({ id: "b2", day: 2, quantity: "1", price: "200" }),
      buy({ id: "b1", day: 1, quantity: "1", price: "100" }),
      sell({ id: "s1", day: 3, quantity: "1.5", price: "300" }),
    ]);

    expect(result.disposals.map((disposal) => disposal.buyId)).toEqual([
      "b1",
      "b2",
    ]);
    expect(result.disposals[0]?.quantity.eq("1")).toBe(true);
    expect(result.disposals[1]?.quantity.eq("0.5")).toBe(true);
    expect(result.disposals[1]?.costBasis.eq("100")).toBe(true);
    expect(result.openLots[0]?.remainingQuantity.eq("0.5")).toBe(true);
  });

  it("uses up a lot's cost exactly, even when it cannot be split evenly", () => {
    const result = calculateCostBasis([
      // Cost 3 × 33.333333 + 0.000001 = 100; a third of it never ends.
      buy({
        id: "b1",
        day: 1,
        quantity: "3",
        price: "33.333333",
        fee: "0.000001",
      }),
      sell({ id: "s1", day: 2, quantity: "1", price: "50" }),
      sell({ id: "s2", day: 3, quantity: "2", price: "50" }),
    ]);

    const totalCostBasis = result.disposals.reduce(
      (sum, disposal) => sum.plus(disposal.costBasis),
      ZERO,
    );

    expect(result.disposals[0]?.costBasis.toString()).toBe(
      "33.333333333333333333333333333333",
    );
    expect(totalCostBasis.eq("100")).toBe(true);
    expect(result.openLots).toEqual([]);
  });

  it("lowers the proceeds by the sell fee and splits it between lots", () => {
    const result = calculateCostBasis([
      buy({ id: "b1", day: 1, quantity: "1", price: "100" }),
      buy({ id: "b2", day: 2, quantity: "2", price: "100" }),
      sell({ id: "s1", day: 3, quantity: "3", price: "200", fee: "10" }),
    ]);

    const [first, second] = result.disposals;

    // Net proceeds 3 × 200 − 10 = 590, split 1 : 2.
    expect(first?.proceeds.toString()).toBe(
      "196.666666666666666666666666666667",
    );
    expect(first?.proceeds.plus(second?.proceeds ?? ZERO).eq("590")).toBe(true);
  });

  it("lets a sell use a buy made at the same moment", () => {
    const result = calculateCostBasis([
      sell({ id: "s1", day: 1, quantity: "1", price: "100" }),
      buy({ id: "b1", day: 1, quantity: "1", price: "90" }),
    ]);

    expect(result.issues).toEqual([]);
    expect(result.disposals).toHaveLength(1);
  });

  it("gives the same result whatever the order of the input", () => {
    const transactions = [
      buy({ id: "b1", day: 1, quantity: "1", price: "100" }),
      buy({ id: "b2", day: 2, quantity: "1", price: "120" }),
      sell({ id: "s1", day: 3, quantity: "1.5", price: "150", fee: "1" }),
      buy({ id: "b3", day: 3, quantity: "1", price: "140" }),
    ];

    const forward = calculateCostBasis(transactions);
    const backward = calculateCostBasis([...transactions].reverse());

    expect(JSON.stringify(backward)).toBe(JSON.stringify(forward));
  });

  it("reports the part of a sell that has no lots instead of guessing", () => {
    const result = calculateCostBasis([
      buy({ id: "b1", day: 1, quantity: "1", price: "100" }),
      sell({ id: "s1", day: 2, quantity: "1.5", price: "200" }),
    ]);

    expect(result.disposals).toHaveLength(1);
    expect(result.disposals[0]?.quantity.eq("1")).toBe(true);
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]?.type).toBe("insufficient-lots");
    expect(result.issues[0]?.missingQuantity.eq("0.5")).toBe(true);
  });

  it("keeps lots of different assets apart", () => {
    const result = calculateCostBasis([
      buy({ id: "b1", day: 1, quantity: "1", price: "100" }),
      sell({
        id: "s1",
        day: 2,
        quantity: "1",
        price: "10",
        assetId: "ethereum",
      }),
    ]);

    expect(result.disposals).toEqual([]);
    expect(result.issues[0]?.assetId).toBe("ethereum");
    expect(result.openLots[0]?.assetId).toBe("bitcoin");
  });

  it("links every disposal to its sell and its lot", () => {
    const result = calculateCostBasis([
      buy({ id: "b1", day: 1, quantity: "1", price: "100" }),
      sell({ id: "s1", day: 5, quantity: "1", price: "150" }),
    ]);

    expect(result.disposals[0]).toMatchObject({
      sellId: "s1",
      buyId: "b1",
      assetId: "bitcoin",
      acquiredAt: toTimestamp(1),
      disposedAt: toTimestamp(5),
    });
  });
});
