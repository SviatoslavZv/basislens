import Dexie, { type DexieOptions, type EntityTable } from "dexie";

import type { TransactionRecord } from "@/data/transactionRecord";

export const DATABASE_NAME = "basislens";

// One row per setting; each key gets its own Zod schema when it is added.
export type SettingRecord = {
  readonly key: string;
  readonly value: unknown;
};

export type Database = Dexie & {
  transactions: EntityTable<TransactionRecord, "id">;
  settings: EntityTable<SettingRecord, "key">;
};

// A published version is never edited. A change adds a new version with an
// upgrade function and a test (ADR 0007).
const SCHEMA_VERSIONS = [
  {
    version: 1,
    stores: {
      transactions: "id, executedAt, assetId",
      settings: "key",
    },
  },
] as const;

// Options let tests pass their own in-memory IndexedDB.
export function createDatabase(
  options?: DexieOptions,
  name: string = DATABASE_NAME,
): Database {
  // Dexie's documented way to type tables: the declared tables are created
  // by version().stores() below.
  const database = new Dexie(name, options) as Database;

  for (const { version, stores } of SCHEMA_VERSIONS) {
    database.version(version).stores(stores);
  }

  return database;
}
