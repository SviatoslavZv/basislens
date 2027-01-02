import { describe, expect, it, vi } from "vitest";

import {
  getPersistenceStatus,
  type PersistenceManager,
  requestPersistence,
} from "@/data/persistence";

function fakeManager(
  persisted: boolean,
  granted: boolean,
): PersistenceManager & { persist: ReturnType<typeof vi.fn> } {
  return {
    persisted: () => Promise.resolve(persisted),
    persist: vi.fn(() => Promise.resolve(granted)),
  };
}

describe("getPersistenceStatus", () => {
  it("reports whether the browser protects the data", async () => {
    await expect(getPersistenceStatus(fakeManager(true, true))).resolves.toBe(
      "persisted",
    );
    await expect(getPersistenceStatus(fakeManager(false, false))).resolves.toBe(
      "not-persisted",
    );
  });

  it("reports unsupported without the Storage API", async () => {
    await expect(getPersistenceStatus(undefined)).resolves.toBe("unsupported");
  });
});

describe("requestPersistence", () => {
  it("asks the browser when the data is not protected yet", async () => {
    const manager = fakeManager(false, true);

    await expect(requestPersistence(manager)).resolves.toBe("persisted");
    expect(manager.persist).toHaveBeenCalledOnce();
  });

  it("does not ask again when the data is already protected", async () => {
    const manager = fakeManager(true, true);

    await expect(requestPersistence(manager)).resolves.toBe("persisted");
    expect(manager.persist).not.toHaveBeenCalled();
  });

  it("reports a refusal", async () => {
    await expect(requestPersistence(fakeManager(false, false))).resolves.toBe(
      "not-persisted",
    );
  });

  it("treats a failing request as a refusal", async () => {
    const manager: PersistenceManager = {
      persisted: () => Promise.resolve(false),
      persist: () => Promise.reject(new Error("boom")),
    };

    await expect(requestPersistence(manager)).resolves.toBe("not-persisted");
  });
});
