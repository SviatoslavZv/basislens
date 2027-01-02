import "fake-indexeddb/auto";

import { liveQuery } from "dexie";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createDatabase, type Database } from "@/data/database";
import {
  addTransaction,
  deleteAllData,
  deleteTransaction,
  loadTransactions,
} from "@/data/transactionRepository";
import { makeBuy } from "@/test/factories";

// useTransactions is built on Dexie live queries. Dexie tracks live queries
// only through the global IndexedDB, so this file replaces it with an
// in-memory one. Each test uses its own database name.

let database: Database;

beforeEach(() => {
  database = createDatabase(undefined, `live-${crypto.randomUUID()}`);
});

afterEach(() => {
  database.close();
});

// Collects the IDs that a live query over loadTransactions reports, and lets
// a test wait until the next report arrives.
function watchTransactionIds() {
  const reports: string[][] = [];
  let notify: (() => void) | null = null;

  const subscription = liveQuery(() => loadTransactions(database)).subscribe(
    (result) => {
      reports.push(
        result.ok ? result.value.transactions.map(({ id }) => id) : [],
      );
      notify?.();
    },
  );

  async function nextReport(): Promise<string[]> {
    const count = reports.length;
    await new Promise<void>((resolve) => {
      notify = () => {
        if (reports.length > count) {
          resolve();
        }
      };
    });
    return reports.at(-1) ?? [];
  }

  return { nextReport, stop: () => subscription.unsubscribe() };
}

describe("live transaction updates", () => {
  it("reports every add and delete", async () => {
    const watcher = watchTransactionIds();
    await expect(watcher.nextReport()).resolves.toEqual([]);

    const added = watcher.nextReport();
    await addTransaction(database, makeBuy({ id: "buy-1", day: 1 }));
    await expect(added).resolves.toEqual(["buy-1"]);

    const deleted = watcher.nextReport();
    await deleteTransaction(database, "buy-1");
    await expect(deleted).resolves.toEqual([]);

    watcher.stop();
  });

  it("reports an empty portfolio after all data is deleted", async () => {
    await addTransaction(database, makeBuy({ id: "buy-1", day: 1 }));
    const watcher = watchTransactionIds();
    await expect(watcher.nextReport()).resolves.toEqual(["buy-1"]);

    const cleared = watcher.nextReport();
    await deleteAllData(database);
    await expect(cleared).resolves.toEqual([]);

    watcher.stop();
  });
});
