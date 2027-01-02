import type { Database } from "@/data/database";
import { runStorageOperation, type StorageResult } from "@/data/storageError";
import {
  type ReadTransactionsResult,
  readTransactionRecords,
  toTransactionRecord,
  type TransactionRecord,
} from "@/data/transactionRecord";
import type { Timestamp, Transaction } from "@/domain/types";

// Components reach the database only through these functions (ADR 0007).
// Each one returns a result instead of throwing, so no failure is silent.

export function loadTransactions(
  database: Database,
): Promise<StorageResult<ReadTransactionsResult>> {
  return runStorageOperation(async () =>
    readTransactionRecords(
      await database.transactions.orderBy("executedAt").toArray(),
    ),
  );
}

export function addTransaction(
  database: Database,
  transaction: Transaction,
  now: Timestamp = Date.now(),
): Promise<StorageResult<void>> {
  const record = toTransactionRecord(transaction, {
    source: "manual",
    createdAt: now,
    updatedAt: now,
  });

  return runStorageOperation(async () => {
    await database.transactions.add(record);
  });
}

// Returns the deleted row exactly as it was stored, so the caller can undo
// the deletion with restoreTransaction. Returns null if there was no such row.
export function deleteTransaction(
  database: Database,
  id: string,
): Promise<StorageResult<TransactionRecord | null>> {
  return runStorageOperation(() =>
    database.transaction("rw", database.transactions, async () => {
      const record = await database.transactions.get(id);
      if (record === undefined) {
        return null;
      }

      await database.transactions.delete(id);
      return record;
    }),
  );
}

export function restoreTransaction(
  database: Database,
  record: TransactionRecord,
): Promise<StorageResult<void>> {
  return runStorageOperation(async () => {
    await database.transactions.add(record);
  });
}

// Clears every table in one transaction. Deleting the whole database would
// leave open live queries showing the old rows; clearing lets them, in this
// tab and in others, show the empty portfolio at once.
export function deleteAllData(
  database: Database,
): Promise<StorageResult<void>> {
  return runStorageOperation(() =>
    database.transaction("rw", database.tables, async () => {
      await Promise.all(database.tables.map((table) => table.clear()));
    }),
  );
}
