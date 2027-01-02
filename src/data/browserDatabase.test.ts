import "fake-indexeddb/auto";

import Dexie from "dexie";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { describe, expect, it, vi } from "vitest";

import {
  checkStorageAvailability,
  getDatabase,
  isUpgradeRequired,
  subscribeToUpgradeRequired,
} from "@/data/browserDatabase";
import { createDatabase, DATABASE_NAME } from "@/data/database";
import { loadTransactions } from "@/data/transactionRepository";

// This file replaces the global IndexedDB with an in-memory one, so the
// app's shared database works here exactly as in a browser tab.

describe("getDatabase", () => {
  it("returns the same database every time", () => {
    expect(getDatabase()).toBe(getDatabase());
  });

  it("closes for good and notifies when another tab upgrades", async () => {
    const listener = vi.fn();
    const unsubscribe = subscribeToUpgradeRequired(listener);
    await getDatabase().open();

    // A newer version of the app opens the same database in another tab.
    const newerTab = new Dexie(DATABASE_NAME);
    newerTab.version(2).stores({});
    await newerTab.open();

    expect(listener).toHaveBeenCalledOnce();
    expect(isUpgradeRequired()).toBe(true);
    // Closed for good: Dexie does not try to reopen the old schema.
    await expect(loadTransactions(getDatabase())).resolves.toMatchObject({
      ok: false,
      error: "blocked",
      cause: { name: "DatabaseClosedError" },
    });

    unsubscribe();
    newerTab.close();
  });
});

describe("checkStorageAvailability", () => {
  it("succeeds when IndexedDB works", async () => {
    const database = createDatabase({
      indexedDB: new IDBFactory(),
      IDBKeyRange,
    });

    await expect(checkStorageAvailability(database)).resolves.toEqual({
      ok: true,
      value: undefined,
    });
    database.close();
  });

  it("reports unavailable when the browser forbids IndexedDB", async () => {
    // What Firefox does when the user blocks cookies for every site.
    const forbidden = {
      open: () => {
        throw new DOMException("The operation is insecure.", "SecurityError");
      },
    };
    const database = createDatabase({ indexedDB: forbidden, IDBKeyRange });

    await expect(checkStorageAvailability(database)).resolves.toMatchObject({
      ok: false,
      error: "unavailable",
    });
  });
});
