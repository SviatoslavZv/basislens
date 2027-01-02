import { describe, expect, it } from "vitest";

import { isAssetId, parseAssetId, toAssetId } from "@/domain/assetId";

describe("toAssetId", () => {
  it("joins the namespace and the provider ID", () => {
    expect(toAssetId("coingecko", "bitcoin")).toBe("coingecko:bitcoin");
  });

  it("rejects an empty provider ID or one with a separator or space", () => {
    expect(() => toAssetId("coingecko", "")).toThrow();
    expect(() => toAssetId("coingecko", "a:b")).toThrow();
    expect(() => toAssetId("coingecko", "usd coin")).toThrow();
  });
});

describe("parseAssetId", () => {
  it("splits a valid asset ID into its parts", () => {
    expect(parseAssetId("coingecko:usd-coin")).toEqual({
      namespace: "coingecko",
      providerId: "usd-coin",
    });
  });

  it("rejects an ID without a namespace", () => {
    expect(parseAssetId("bitcoin")).toBeNull();
  });

  it("rejects an unknown namespace", () => {
    expect(parseAssetId("coinpaprika:btc-bitcoin")).toBeNull();
  });

  it("rejects an empty provider ID", () => {
    expect(parseAssetId("coingecko:")).toBeNull();
  });
});

describe("isAssetId", () => {
  it("accepts only valid asset IDs", () => {
    expect(isAssetId("coingecko:ethereum")).toBe(true);
    expect(isAssetId("ethereum")).toBe(false);
  });
});
