import { describe, expect, it } from "vitest";

import { calculateCostBasis } from "@/domain/costBasis";
import { sumDecimals } from "@/domain/decimal";
import { dayToTimestamp, makeBuy, makeSell } from "@/test/factories";

describe("calculateCostBasis with FIFO", () => {
  it("returns empty results for no transactions", () => {
    const result = calculateCostBasis([], "fifo");

    expect(result.openLots).toEqual([]);
    expect(result.disposals).toEqual([]);
    expect(result.issues).toEqual([]);
  });

  it("keeps a buy as an open lot", () => {
    const result = calculateCostBasis(
      [makeBuy({ id: "b1", day: 1, quantity: "2", price: "100" })],
      "fifo",
    );

    expect(result.openLots).toHaveLength(1);
    expect(result.openLots[0]?.remainingQuantity.eq("2")).toBe(true);
    expect(result.disposals).toEqual([]);
  });

  it("takes a proportional share of the lot cost for a partial sell", () => {
    const result = calculateCostBasis(
      [
        makeBuy({ id: "b1", day: 1, quantity: "4", price: "100", fee: "4" }),
        makeSell({ id: "s1", day: 2, quantity: "1", price: "150" }),
      ],
      "fifo",
    );

    const [disposal] = result.disposals;
    const [lot] = result.openLots;

    // Lot cost 4 × 100 + 4 = 404, a quarter of it is 101.
    expect(disposal?.costBasis.eq("101")).toBe(true);
    expect(disposal?.proceeds.eq("150")).toBe(true);
    expect(lot?.remainingQuantity.eq("3")).toBe(true);
    expect(lot?.remainingCost.eq("303")).toBe(true);
  });

  it("sells the oldest lot first and splits a sell across lots", () => {
    const result = calculateCostBasis(
      [
        makeBuy({ id: "b2", day: 2, quantity: "1", price: "200" }),
        makeBuy({ id: "b1", day: 1, quantity: "1", price: "100" }),
        makeSell({ id: "s1", day: 3, quantity: "1.5", price: "300" }),
      ],
      "fifo",
    );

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
    const result = calculateCostBasis(
      [
        // Cost 3 × 33.333333 + 0.000001 = 100; a third of it never ends.
        makeBuy({
          id: "b1",
          day: 1,
          quantity: "3",
          price: "33.333333",
          fee: "0.000001",
        }),
        makeSell({ id: "s1", day: 2, quantity: "1", price: "50" }),
        makeSell({ id: "s2", day: 3, quantity: "2", price: "50" }),
      ],
      "fifo",
    );

    const totalCostBasis = sumDecimals(
      result.disposals.map((disposal) => disposal.costBasis),
    );

    expect(result.disposals[0]?.costBasis.toString()).toBe(
      "33.333333333333333333333333333333",
    );
    expect(totalCostBasis.eq("100")).toBe(true);
    expect(result.openLots).toEqual([]);
  });

  it("lowers the proceeds by the sell fee and splits it between lots", () => {
    const result = calculateCostBasis(
      [
        makeBuy({ id: "b1", day: 1, quantity: "1", price: "100" }),
        makeBuy({ id: "b2", day: 2, quantity: "2", price: "100" }),
        makeSell({ id: "s1", day: 3, quantity: "3", price: "200", fee: "10" }),
      ],
      "fifo",
    );

    const [first] = result.disposals;

    // Net proceeds 3 × 200 − 10 = 590, split 1 : 2.
    expect(first?.proceeds.toString()).toBe(
      "196.666666666666666666666666666667",
    );
    expect(
      sumDecimals(result.disposals.map((disposal) => disposal.proceeds)).eq(
        "590",
      ),
    ).toBe(true);
  });

  it("lets a sell use a buy made at the same moment", () => {
    const result = calculateCostBasis(
      [
        makeSell({ id: "s1", day: 1, quantity: "1", price: "100" }),
        makeBuy({ id: "b1", day: 1, quantity: "1", price: "90" }),
      ],
      "fifo",
    );

    expect(result.issues).toEqual([]);
    expect(result.disposals).toHaveLength(1);
  });

  it("gives the same result whatever the order of the input", () => {
    const transactions = [
      makeBuy({ id: "b1", day: 1, quantity: "1", price: "100" }),
      makeBuy({ id: "b2", day: 2, quantity: "1", price: "120" }),
      makeSell({ id: "s1", day: 3, quantity: "1.5", price: "150", fee: "1" }),
      makeBuy({ id: "b3", day: 3, quantity: "1", price: "140" }),
    ];

    const forward = calculateCostBasis(transactions, "fifo");
    const backward = calculateCostBasis([...transactions].reverse(), "fifo");

    expect(JSON.stringify(backward)).toBe(JSON.stringify(forward));
  });

  it("reports the part of a sell that has no lots instead of guessing", () => {
    const result = calculateCostBasis(
      [
        makeBuy({ id: "b1", day: 1, quantity: "1", price: "100" }),
        makeSell({ id: "s1", day: 2, quantity: "1.5", price: "200" }),
      ],
      "fifo",
    );

    expect(result.disposals).toHaveLength(1);
    expect(result.disposals[0]?.quantity.eq("1")).toBe(true);
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]?.type).toBe("insufficient-lots");
    expect(result.issues[0]?.missingQuantity.eq("0.5")).toBe(true);
  });

  it("gives the matched part of a sell the same proceeds with every method", () => {
    // Found by the property-based tests: when lots cover only part of a sell,
    // the proceeds used to depend on the order the lots were taken in.
    const transactions = [
      makeBuy({ id: "b1", day: 1, quantity: "3.01685508", price: "0.01" }),
      makeBuy({
        id: "b2",
        day: 1,
        quantity: "0.00000028",
        price: "0.01",
        fee: "0.01",
      }),
      makeSell({
        id: "s1",
        day: 1,
        quantity: "5.21296174",
        price: "0.01",
        fee: "0.05",
      }),
    ];

    const proceeds = (["fifo", "lifo", "hifo"] as const).map((method) =>
      sumDecimals(
        calculateCostBasis(transactions, method).disposals.map(
          (disposal) => disposal.proceeds,
        ),
      ).toString(),
    );

    expect(new Set(proceeds).size).toBe(1);
  });

  it("keeps lots of different assets apart", () => {
    const result = calculateCostBasis(
      [
        makeBuy({ id: "b1", day: 1, quantity: "1", price: "100" }),
        makeSell({
          id: "s1",
          day: 2,
          quantity: "1",
          price: "10",
          assetId: "coingecko:ethereum",
        }),
      ],
      "fifo",
    );

    expect(result.disposals).toEqual([]);
    expect(result.issues[0]?.assetId).toBe("coingecko:ethereum");
    expect(result.openLots[0]?.assetId).toBe("coingecko:bitcoin");
  });

  it("links every disposal to its sell and its lot", () => {
    const result = calculateCostBasis(
      [
        makeBuy({ id: "b1", day: 1, quantity: "1", price: "100" }),
        makeSell({ id: "s1", day: 5, quantity: "1", price: "150" }),
      ],
      "fifo",
    );

    expect(result.disposals[0]).toMatchObject({
      sellId: "s1",
      buyId: "b1",
      assetId: "coingecko:bitcoin",
      acquiredAt: dayToTimestamp(1),
      disposedAt: dayToTimestamp(5),
    });
  });
});

describe("calculateCostBasis with LIFO and HIFO", () => {
  const transactions = [
    makeBuy({ id: "b1", day: 1, quantity: "1", price: "100" }),
    makeBuy({ id: "b2", day: 2, quantity: "1", price: "300" }),
    makeBuy({ id: "b3", day: 3, quantity: "1", price: "200" }),
    makeSell({ id: "s1", day: 4, quantity: "1", price: "250" }),
  ];

  it("sells the newest lot first with LIFO", () => {
    const result = calculateCostBasis(transactions, "lifo");

    expect(result.disposals[0]?.buyId).toBe("b3");
  });

  it("sells the lot with the highest unit cost first with HIFO", () => {
    const result = calculateCostBasis(transactions, "hifo");

    expect(result.disposals[0]?.buyId).toBe("b2");
  });

  it("counts the buy fee in the unit cost HIFO compares", () => {
    const result = calculateCostBasis(
      [
        makeBuy({ id: "b1", day: 1, quantity: "1", price: "100", fee: "50" }),
        makeBuy({ id: "b2", day: 2, quantity: "1", price: "120" }),
        makeSell({ id: "s1", day: 3, quantity: "1", price: "200" }),
      ],
      "hifo",
    );

    // 100 + 50 = 150 per unit beats 120 per unit.
    expect(result.disposals[0]?.buyId).toBe("b1");
  });

  it("uses the full cost of every lot once everything is sold", () => {
    const sellAll = [
      ...transactions.slice(0, 3),
      makeSell({ id: "s1", day: 4, quantity: "3", price: "250" }),
    ];

    for (const method of ["fifo", "lifo", "hifo"] as const) {
      const result = calculateCostBasis(sellAll, method);
      const totalCostBasis = sumDecimals(
        result.disposals.map((disposal) => disposal.costBasis),
      );

      expect(totalCostBasis.eq("600")).toBe(true);
    }
  });
});
