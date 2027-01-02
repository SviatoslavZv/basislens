// Browsers may delete a site's data when the disk runs low, and Safari does
// so after seven days without a visit. Persistent storage asks the browser to
// keep our data; the app shows the result to the user (ADR 0007).

export type PersistenceStatus = "persisted" | "not-persisted" | "unsupported";

// Only the two methods we use, so tests can pass a small fake.
export type PersistenceManager = Pick<StorageManager, "persist" | "persisted">;

function browserStorageManager(): PersistenceManager | undefined {
  // Missing on the server, in old browsers and on pages served over HTTP.
  return typeof navigator !== "undefined" && "storage" in navigator
    ? navigator.storage
    : undefined;
}

export async function getPersistenceStatus(
  manager: PersistenceManager | undefined = browserStorageManager(),
): Promise<PersistenceStatus> {
  if (manager === undefined) {
    return "unsupported";
  }

  try {
    return (await manager.persisted()) ? "persisted" : "not-persisted";
  } catch {
    return "unsupported";
  }
}

// Called after the first transaction is saved. Asking again when the data is
// already persisted is skipped, so the call is cheap and never nags.
export async function requestPersistence(
  manager: PersistenceManager | undefined = browserStorageManager(),
): Promise<PersistenceStatus> {
  const status = await getPersistenceStatus(manager);
  if (status !== "not-persisted" || manager === undefined) {
    return status;
  }

  try {
    return (await manager.persist()) ? "persisted" : "not-persisted";
  } catch {
    return "not-persisted";
  }
}
