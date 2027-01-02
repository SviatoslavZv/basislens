import { describe, expect, expectTypeOf, it } from "vitest";

import { openLot } from "@/domain/lot";
import type { BuyTransaction } from "@/domain/types";
import { dayToTimestamp, makeBuy } from "@/test/factories";

const buy = makeBuy({
  id: "buy-1",
  day: 15,
  quantity: "0.5",
  price: "60000.12",
  fee: "1.5",
});

describe("openLot", () => {
  it("includes the fee in the total cost", () => {
    const lot = openLot(buy);

    // 0.5 × 60000.12 + 1.5
    expect(lot.totalCost.eq("30001.56")).toBe(true);
  });

  it("starts with the whole lot remaining", () => {
    const lot = openLot(buy);

    expect(lot.remainingQuantity.eq(buy.quantity)).toBe(true);
    expect(lot.remainingCost.eq(lot.totalCost)).toBe(true);
  });

  it("links the lot to the buy that opened it", () => {
    const lot = openLot(buy);

    expect(lot.buyId).toBe("buy-1");
    expect(lot.assetId).toBe("coingecko:bitcoin");
    expect(lot.acquiredAt).toBe(dayToTimestamp(15));
  });

  it("accepts only buy transactions", () => {
    expectTypeOf(openLot).parameter(0).toEqualTypeOf<BuyTransaction>();
  });
});
