import * as fc from "fast-check";
import { describe, expect, it } from "vitest";

import {
  type RecordMeta,
  readTransactionRecords,
  toTransactionRecord,
  type TransactionRecord,
} from "@/data/transactionRecord";
import { transactionsArbitrary } from "@/test/arbitraries";
import { makeBuy, makeSell } from "@/test/factories";

const META: RecordMeta = {
  source: "manual",
  createdAt: Date.UTC(2026, 0, 1),
  updatedAt: Date.UTC(2026, 0, 2),
};

const VALID_RECORD: TransactionRecord = toTransactionRecord(
  makeBuy({ id: "buy-1", day: 1 }),
  META,
);

describe("toTransactionRecord", () => {
  it("stores decimals as plain strings", () => {
    const record = toTransactionRecord(
      makeSell({ id: "sell-1", day: 2, quantity: "0.00000001", fee: "1.5" }),
      META,
    );

    expect(record).toEqual({
      id: "sell-1",
      type: "sell",
      assetId: "coingecko:bitcoin",
      executedAt: Date.UTC(2026, 0, 2),
      quantity: "0.00000001",
      pricePerUnit: "100",
      fee: "1.5",
      ...META,
    });
  });
});

describe("readTransactionRecords", () => {
  it("returns every transaction unchanged after a round trip", async () => {
    await fc.assert(
      fc.property(transactionsArbitrary, (transactions) => {
        const rows = transactions.map((transaction) =>
          toTransactionRecord(transaction, META),
        );

        const result = readTransactionRecords(rows);

        expect(result.transactions).toEqual(transactions);
        expect(result.corrupted).toEqual([]);
      }),
      { numRuns: 300 },
    );
  });

  it.each([
    ["a missing field", { ...VALID_RECORD, fee: undefined }],
    ["exponent notation", { ...VALID_RECORD, quantity: "1e-8" }],
    ["a negative price", { ...VALID_RECORD, pricePerUnit: "-1" }],
    ["a zero quantity", { ...VALID_RECORD, quantity: "0" }],
    [
      "an asset ID without a namespace",
      { ...VALID_RECORD, assetId: "bitcoin" },
    ],
    ["an unknown type", { ...VALID_RECORD, type: "transfer" }],
    ["a fractional timestamp", { ...VALID_RECORD, executedAt: 1.5 }],
  ])("skips a row with %s and reports its ID", (_, row) => {
    const result = readTransactionRecords([row]);

    expect(result.transactions).toEqual([]);
    expect(result.corrupted).toEqual([
      { type: "corrupted-record", recordId: "buy-1" },
    ]);
  });

  it("reports a row without a readable ID with a null ID", () => {
    const result = readTransactionRecords([null, { quantity: "1" }]);

    expect(result.corrupted).toEqual([
      { type: "corrupted-record", recordId: null },
      { type: "corrupted-record", recordId: null },
    ]);
  });

  it("keeps the valid rows when one row is corrupted", () => {
    const second = { ...VALID_RECORD, id: "buy-2" };

    const result = readTransactionRecords([
      VALID_RECORD,
      { ...VALID_RECORD, id: "broken", quantity: "abc" },
      second,
    ]);

    expect(result.transactions.map((transaction) => transaction.id)).toEqual([
      "buy-1",
      "buy-2",
    ]);
    expect(result.corrupted).toEqual([
      { type: "corrupted-record", recordId: "broken" },
    ]);
  });
});
