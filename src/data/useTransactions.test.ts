import { describe, expect, it } from "vitest";

import { toTransactionsState } from "@/data/useTransactions";
import { makeBuy } from "@/test/factories";

describe("toTransactionsState", () => {
  it("is loading before the first result", () => {
    expect(toTransactionsState(undefined)).toEqual({ status: "loading" });
  });

  it("passes on the transactions and corrupted rows", () => {
    const buy = makeBuy({ id: "buy-1", day: 1 });
    const corrupted = [
      { type: "corrupted-record", recordId: "broken" },
    ] as const;

    expect(
      toTransactionsState({
        ok: true,
        value: { transactions: [buy], corrupted },
      }),
    ).toEqual({ status: "ready", transactions: [buy], corrupted });
  });

  it("passes on the error kind", () => {
    expect(
      toTransactionsState({ ok: false, error: "quota-exceeded", cause: null }),
    ).toEqual({ status: "error", error: "quota-exceeded" });
  });
});
