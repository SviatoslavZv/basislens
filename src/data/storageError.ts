// Every storage failure is turned into one of a few kinds in this one place
// (ADR 0007), so the UI can explain it in plain words and nothing fails
// silently.
export type StorageErrorKind =
  "unavailable" | "quota-exceeded" | "blocked" | "unknown";

export type StorageResult<T> =
  | { readonly ok: true; readonly value: T }
  | {
      readonly ok: false;
      readonly error: StorageErrorKind;
      // The original error, kept for debugging only.
      readonly cause: unknown;
    };

// Names of IndexedDB errors (DOMException) and Dexie errors.
const ERROR_KIND_BY_NAME = new Map<string, StorageErrorKind>([
  // The disk or the browser's storage limit is full.
  ["QuotaExceededError", "quota-exceeded"],
  // No IndexedDB at all, or the browser forbids it (some private windows,
  // blocked cookies, company policies).
  ["MissingAPIError", "unavailable"],
  ["SecurityError", "unavailable"],
  ["InvalidStateError", "unavailable"],
  ["OpenFailedError", "unavailable"],
  // Another tab runs a newer version of the app, or this tab closed its
  // connection because of such an upgrade.
  ["VersionError", "blocked"],
  ["DatabaseClosedError", "blocked"],
]);

export function toStorageErrorKind(error: unknown): StorageErrorKind {
  if (!(error instanceof Error)) {
    return "unknown";
  }

  // Dexie wraps the browser's error in its own and keeps it as `inner`. The
  // inner error is more precise: an OpenFailedError may hide a full disk.
  if ("inner" in error) {
    const innerKind = toStorageErrorKind(error.inner);
    if (innerKind !== "unknown") {
      return innerKind;
    }
  }

  return ERROR_KIND_BY_NAME.get(error.name) ?? "unknown";
}

export async function runStorageOperation<T>(
  operation: () => Promise<T>,
): Promise<StorageResult<T>> {
  try {
    return { ok: true, value: await operation() };
  } catch (error) {
    return { ok: false, error: toStorageErrorKind(error), cause: error };
  }
}
