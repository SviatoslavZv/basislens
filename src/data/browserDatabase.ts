import { createDatabase, type Database } from "@/data/database";
import { runStorageOperation, type StorageResult } from "@/data/storageError";

type Listener = () => void;

// When another tab opens a newer version of the database (or deletes it),
// this tab closes its connection and does not reopen it, so old code never
// writes into a newer schema. The UI then asks the user to reload (ADR 0007).
export function watchForUpgrades(
  database: Database,
  onUpgradeRequired: Listener,
): void {
  database.on("versionchange", () => {
    database.close({ disableAutoOpen: true });
    onUpgradeRequired();
    // Stops Dexie's default handler, which would reopen the database.
    return false;
  });
}

// A tiny store that React reads with useSyncExternalStore.
let upgradeRequired = false;
const upgradeListeners = new Set<Listener>();

function markUpgradeRequired(): void {
  upgradeRequired = true;
  for (const listener of upgradeListeners) {
    listener();
  }
}

export function isUpgradeRequired(): boolean {
  return upgradeRequired;
}

export function subscribeToUpgradeRequired(listener: Listener): () => void {
  upgradeListeners.add(listener);
  return () => {
    upgradeListeners.delete(listener);
  };
}

// One database for the whole app, created on first use. Creating it opens
// nothing, so this is safe to import on the server too.
let database: Database | null = null;

export function getDatabase(): Database {
  if (database === null) {
    database = createDatabase();
    watchForUpgrades(database, markUpgradeRequired);
  }

  return database;
}

// Run on start: without IndexedDB the sample portfolio still works, and the
// app explains why the user's own portfolio cannot be saved.
export function checkStorageAvailability(
  target: Database = getDatabase(),
): Promise<StorageResult<void>> {
  return runStorageOperation(async () => {
    await target.open();
  });
}
