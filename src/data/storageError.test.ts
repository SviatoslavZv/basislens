import Dexie from "dexie";
import { describe, expect, it } from "vitest";

import { runStorageOperation, toStorageErrorKind } from "@/data/storageError";

describe("toStorageErrorKind", () => {
  it.each([
    [
      "a full disk",
      new DOMException("", "QuotaExceededError"),
      "quota-exceeded",
    ],
    ["a missing IndexedDB", new Dexie.MissingAPIError(), "unavailable"],
    [
      "a forbidden IndexedDB",
      new DOMException("", "SecurityError"),
      "unavailable",
    ],
    ["a newer schema in another tab", new Dexie.VersionError(), "blocked"],
    [
      "a connection closed by an upgrade",
      new Dexie.DatabaseClosedError(),
      "blocked",
    ],
    ["an unexpected error", new Error("boom"), "unknown"],
    ["a thrown value that is not an error", "boom", "unknown"],
  ])("maps %s", (_, error, kind) => {
    expect(toStorageErrorKind(error)).toBe(kind);
  });

  it("prefers the wrapped browser error when Dexie has one", () => {
    const error = new Dexie.OpenFailedError(
      "Open failed",
      new DOMException("", "QuotaExceededError"),
    );

    expect(toStorageErrorKind(error)).toBe("quota-exceeded");
  });

  it("falls back to the Dexie error when the wrapped one is unknown", () => {
    const error = new Dexie.OpenFailedError("Open failed", new Error("boom"));

    expect(toStorageErrorKind(error)).toBe("unavailable");
  });
});

describe("runStorageOperation", () => {
  it("returns the value of a successful operation", async () => {
    await expect(
      runStorageOperation(() => Promise.resolve(42)),
    ).resolves.toEqual({ ok: true, value: 42 });
  });

  it("returns the error kind and keeps the cause of a failed one", async () => {
    const cause = new Dexie.MissingAPIError();

    await expect(
      runStorageOperation(() => Promise.reject(cause)),
    ).resolves.toEqual({ ok: false, error: "unavailable", cause });
  });
});
