import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createDatabase, type Database } from "@/data/database";
import type { StorageResult } from "@/data/storageError";
import { toTransactionRecord } from "@/data/transactionRecord";
import {
  addTransaction,
  deleteAllData,
  deleteTransaction,
  loadTransactions,
  restoreTransaction,
} from "@/data/transactionRepository";
import { dayToTimestamp, makeBuy, makeSell } from "@/test/factories";

const NOW = Date.UTC(2026, 5, 1);

let database: Database;

// Every test gets its own in-memory IndexedDB, so tests never share rows.
beforeEach(() => {
  database = createDatabase({ indexedDB: new IDBFactory(), IDBKeyRange });
});

afterEach(() => {
  database.close();
});

function unwrap<T>(result: StorageResult<T>): T {
  if (!result.ok) {
    throw new Error(`Storage operation failed: ${result.error}`);
  }

  return result.value;
}

async function loadedIds(): Promise<string[]> {
  const { transactions } = unwrap(await loadTransactions(database));
  return transactions.map((transaction) => transaction.id);
}

describe("transaction repository", () => {
  it("saves a transaction with its metadata", async () => {
    const buy = makeBuy({ id: "buy-1", day: 1, quantity: "0.00000001" });

    await expect(addTransaction(database, buy, NOW)).resolves.toEqual({
      ok: true,
      value: undefined,
    });

    await expect(database.transactions.get("buy-1")).resolves.toEqual(
      toTransactionRecord(buy, {
        source: "manual",
        createdAt: NOW,
        updatedAt: NOW,
      }),
    );
  });

  it("loads transactions in the order they were executed", async () => {
    await addTransaction(database, makeSell({ id: "sell-1", day: 3 }), NOW);
    await addTransaction(database, makeBuy({ id: "buy-1", day: 1 }), NOW);
    await addTransaction(database, makeBuy({ id: "buy-2", day: 2 }), NOW);

    await expect(loadedIds()).resolves.toEqual(["buy-1", "buy-2", "sell-1"]);
  });

  it("returns the same transaction that was saved", async () => {
    const buy = makeBuy({ id: "buy-1", day: 1, price: "60000.12", fee: "1.5" });
    await addTransaction(database, buy, NOW);

    const result = await loadTransactions(database);

    expect(result).toEqual({
      ok: true,
      value: { transactions: [buy], corrupted: [] },
    });
  });

  it("reports a corrupted row and still loads the others", async () => {
    await addTransaction(database, makeBuy({ id: "buy-1", day: 1 }), NOW);
    await database
      .table("transactions")
      .put({ id: "broken", executedAt: NOW, quantity: "abc" });

    const { transactions, corrupted } = unwrap(
      await loadTransactions(database),
    );

    expect(transactions.map((transaction) => transaction.id)).toEqual([
      "buy-1",
    ]);
    expect(corrupted).toEqual([
      { type: "corrupted-record", recordId: "broken" },
    ]);
  });

  it("does not overwrite a transaction with the same ID", async () => {
    await addTransaction(database, makeBuy({ id: "buy-1", day: 1 }), NOW);

    const result = await addTransaction(
      database,
      makeBuy({ id: "buy-1", day: 2 }),
      NOW,
    );

    expect(result.ok).toBe(false);
    await expect(loadedIds()).resolves.toEqual(["buy-1"]);
    expect((await database.transactions.get("buy-1"))?.executedAt).toBe(
      dayToTimestamp(1),
    );
  });

  it("deletes a transaction and restores it unchanged", async () => {
    await addTransaction(database, makeBuy({ id: "buy-1", day: 1 }), NOW);
    const stored = await database.transactions.get("buy-1");

    const deleted = unwrap(await deleteTransaction(database, "buy-1"));

    expect(deleted).toEqual(stored);
    await expect(loadedIds()).resolves.toEqual([]);

    if (deleted === null) {
      throw new Error("Nothing was deleted");
    }
    unwrap(await restoreTransaction(database, deleted));

    await expect(database.transactions.get("buy-1")).resolves.toEqual(stored);
  });

  it("returns null when deleting a transaction that does not exist", async () => {
    await expect(deleteTransaction(database, "missing")).resolves.toEqual({
      ok: true,
      value: null,
    });
  });

  it("deletes all data and keeps the database usable", async () => {
    await addTransaction(database, makeBuy({ id: "buy-1", day: 1 }), NOW);
    await database.settings.put({ key: "costBasisMethod", value: "fifo" });

    await expect(deleteAllData(database)).resolves.toEqual({
      ok: true,
      value: undefined,
    });

    await expect(loadedIds()).resolves.toEqual([]);
    await expect(database.settings.count()).resolves.toBe(0);

    unwrap(
      await addTransaction(database, makeBuy({ id: "buy-2", day: 2 }), NOW),
    );
    await expect(loadedIds()).resolves.toEqual(["buy-2"]);
  });

  it("reports an unavailable database instead of throwing", async () => {
    // Node has no IndexedDB, just like a browser that forbids it.
    const noStorage = createDatabase();

    await expect(loadTransactions(noStorage)).resolves.toMatchObject({
      ok: false,
      error: "unavailable",
    });
  });
});
