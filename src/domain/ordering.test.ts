import { describe, expect, it } from "vitest";

import { toDecimal } from "@/domain/decimal";
import { openLot } from "@/domain/lot";
import { compareLotsFifo, compareTransactions } from "@/domain/ordering";
import type { BuyTransaction, SellTransaction } from "@/domain/types";

const AT = Date.UTC(2026, 0, 15);

function buy(id: string, executedAt: number): BuyTransaction {
  return {
    id,
    type: "buy",
    assetId: "bitcoin",
    executedAt,
    quantity: toDecimal("1"),
    pricePerUnit: toDecimal("100"),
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
