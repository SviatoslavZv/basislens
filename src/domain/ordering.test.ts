import { describe, expect, it } from "vitest";

import { openLot } from "@/domain/lot";
import {
  compareLotsFifo,
  compareLotsHifo,
  compareLotsLifo,
  compareTransactions,
  LOT_ORDER,
} from "@/domain/ordering";
import { makeBuy, makeSell } from "@/test/factories";

describe("compareTransactions", () => {
  it("orders transactions by time", () => {
    const sorted = [
      makeBuy({ id: "b", day: 2 }),
      makeBuy({ id: "a", day: 1 }),
    ].sort(compareTransactions);

    expect(sorted.map((transaction) => transaction.id)).toEqual(["a", "b"]);
  });

  it("puts a buy before a sell made at the same moment", () => {
    const sorted = [
      makeSell({ id: "a", day: 1 }),
      makeBuy({ id: "b", day: 1 }),
    ].sort(compareTransactions);

    expect(sorted.map((transaction) => transaction.type)).toEqual([
      "buy",
      "sell",
    ]);
  });

  it("breaks remaining ties by id", () => {
    const sorted = [
      makeBuy({ id: "b", day: 1 }),
      makeBuy({ id: "a", day: 1 }),
    ].sort(compareTransactions);

    expect(sorted.map((transaction) => transaction.id)).toEqual(["a", "b"]);
  });
});

describe("compareLotsFifo", () => {
  it("puts the oldest lot first", () => {
    const sorted = [
      openLot(makeBuy({ id: "b", day: 2 })),
      openLot(makeBuy({ id: "a", day: 1 })),
    ].sort(compareLotsFifo);

    expect(sorted.map((lot) => lot.buyId)).toEqual(["a", "b"]);
  });

  it("breaks a tie in time by buy id", () => {
    const sorted = [
      openLot(makeBuy({ id: "b", day: 1 })),
      openLot(makeBuy({ id: "a", day: 1 })),
    ].sort(compareLotsFifo);

    expect(sorted.map((lot) => lot.buyId)).toEqual(["a", "b"]);
  });
});

describe("compareLotsLifo", () => {
  it("puts the newest lot first", () => {
    const sorted = [
      openLot(makeBuy({ id: "a", day: 1 })),
      openLot(makeBuy({ id: "b", day: 2 })),
    ].sort(compareLotsLifo);

    expect(sorted.map((lot) => lot.buyId)).toEqual(["b", "a"]);
  });
});

describe("compareLotsHifo", () => {
  it("puts the lot with the highest unit cost first", () => {
    const sorted = [
      openLot(makeBuy({ id: "a", day: 1, price: "100" })),
      openLot(makeBuy({ id: "b", day: 2, price: "300" })),
      openLot(makeBuy({ id: "c", day: 3, price: "200" })),
    ].sort(compareLotsHifo);

    expect(sorted.map((lot) => lot.buyId)).toEqual(["b", "c", "a"]);
  });

  it("falls back to the oldest lot when unit costs are equal", () => {
    const sorted = [
      openLot(makeBuy({ id: "b", day: 2 })),
      openLot(makeBuy({ id: "a", day: 1 })),
    ].sort(compareLotsHifo);

    expect(sorted.map((lot) => lot.buyId)).toEqual(["a", "b"]);
  });
});

describe("LOT_ORDER", () => {
  it("has a lot order for every cost basis method", () => {
    expect(Object.keys(LOT_ORDER).sort()).toEqual(["fifo", "hifo", "lifo"]);
  });
});
