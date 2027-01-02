import { useLiveQuery } from "dexie-react-hooks";
import { useSyncExternalStore } from "react";

import {
  getDatabase,
  isUpgradeRequired,
  subscribeToUpgradeRequired,
} from "@/data/browserDatabase";
import type { StorageErrorKind, StorageResult } from "@/data/storageError";
import type {
  CorruptedRecord,
  ReadTransactionsResult,
} from "@/data/transactionRecord";
import { loadTransactions } from "@/data/transactionRepository";
import type { Transaction } from "@/domain/types";

export type TransactionsState =
  | { readonly status: "loading" }
  | {
      readonly status: "ready";
      readonly transactions: readonly Transaction[];
      readonly corrupted: readonly CorruptedRecord[];
    }
  | { readonly status: "error"; readonly error: StorageErrorKind };

// useLiveQuery gives undefined until the first result arrives.
export function toTransactionsState(
  result: StorageResult<ReadTransactionsResult> | undefined,
): TransactionsState {
  if (result === undefined) {
    return { status: "loading" };
  }

  if (!result.ok) {
    return { status: "error", error: result.error };
  }

  return { status: "ready", ...result.value };
}

// The user's transactions, kept up to date: any change to the table, in this
// tab or another one, runs the query again and re-renders the component.
export function useTransactions(): TransactionsState {
  const result = useLiveQuery(() => loadTransactions(getDatabase()), []);
  return toTransactionsState(result);
}

// True once another tab has upgraded the database; the app must be reloaded.
export function useUpgradeRequired(): boolean {
  return useSyncExternalStore(
    subscribeToUpgradeRequired,
    isUpgradeRequired,
    // The server never has a newer tab.
    () => false,
  );
}
