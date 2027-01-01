import { describe, expect, it } from "vitest";

import { toDecimal } from "@/domain/decimal";
import { openLot } from "@/domain/lot";
import {
  compareLotsFifo,
  compareLotsHifo,
  compareLotsLifo,
  compareTransactions,
  LOT_ORDER,
} from "@/domain/ordering";
import type { BuyTransaction, SellTransaction } from "@/domain/types";

const AT = Date.UTC(2026, 0, 15);

function buy(
  id: string,
  executedAt: number,
  pricePerUnit = "100",
): BuyTransaction {
  return {
    id,
    type: "buy",
    assetId: "bitcoin",
    executedAt,
    quantity: toDecimal("1"),
    pricePerUnit: toDecimal(pricePerUnit),
    fee: toDecimal("0"),
  };
}

function sell(id: string, executedAt: number): SellTransaction {
  return { ...buy(id, executedAt), type: "sell" };
}

describe("compareTransactions", () => {
  it("orders transactions by time", () => {
    const sorted = [buy("b", AT + 1), buy("a", AT)].sort(compareTransactions);

    expect(sorted.map((transaction) => transaction.id)).toEqual(["a", "b"]);
  });

  it("puts a buy before a sell made at the same moment", () => {
    const sorted = [sell("a", AT), buy("b", AT)].sort(compareTransactions);

    expect(sorted.map((transaction) => transaction.type)).toEqual([
      "buy",
      "sell",
    ]);
  });

  it("breaks remaining ties by id", () => {
    const sorted = [buy("b", AT), buy("a", AT)].sort(compareTransactions);

    expect(sorted.map((transaction) => transaction.id)).toEqual(["a", "b"]);
  });
});

describe("compareLotsFifo", () => {
  it("puts the oldest lot first", () => {
    const sorted = [openLot(buy("b", AT + 1)), openLot(buy("a", AT))].sort(
      compareLotsFifo,
    );

    expect(sorted.map((lot) => lot.buyId)).toEqual(["a", "b"]);
  });

  it("breaks a tie in time by buy id", () => {
    const sorted = [openLot(buy("b", AT)), openLot(buy("a", AT))].sort(
      compareLotsFifo,
    );

    expect(sorted.map((lot) => lot.buyId)).toEqual(["a", "b"]);
  });
});

describe("compareLotsLifo", () => {
  it("puts the newest lot first", () => {
    const sorted = [openLot(buy("a", AT)), openLot(buy("b", AT + 1))].sort(
      compareLotsLifo,
    );

    expect(sorted.map((lot) => lot.buyId)).toEqual(["b", "a"]);
  });
});

describe("compareLotsHifo", () => {
  it("puts the lot with the highest unit cost first", () => {
    const sorted = [
      openLot(buy("a", AT, "100")),
      openLot(buy("b", AT + 1, "300")),
      openLot(buy("c", AT + 2, "200")),
    ].sort(compareLotsHifo);

    expect(sorted.map((lot) => lot.buyId)).toEqual(["b", "c", "a"]);
  });

  it("falls back to the oldest lot when unit costs are equal", () => {
    const sorted = [
      openLot(buy("b", AT + 1, "100")),
      openLot(buy("a", AT, "100")),
    ].sort(compareLotsHifo);

    expect(sorted.map((lot) => lot.buyId)).toEqual(["a", "b"]);
  });
});

describe("LOT_ORDER", () => {
  it("has a lot order for every cost basis method", () => {
    expect(Object.keys(LOT_ORDER).sort()).toEqual(["fifo", "hifo", "lifo"]);
  });
});
