import type { AssetId } from "@/domain/assetId";
import { toDecimal } from "@/domain/decimal";
import type {
  BuyTransaction,
  SellTransaction,
  Timestamp,
} from "@/domain/types";

// Shared builders for test data. Tests state only what matters to them;
// everything else takes a neutral default.

export type TradeInput = {
  readonly id: string;
  readonly day: number;
  readonly quantity?: string;
  readonly price?: string;
  readonly fee?: string;
  readonly assetId?: AssetId;
};

const DEFAULT_TRADE = {
  quantity: "1",
  price: "100",
  fee: "0",
  assetId: "coingecko:bitcoin",
} as const satisfies Required<Omit<TradeInput, "id" | "day">>;

// Day numbers keep tests readable: day 1 is 1 January 2026, 00:00 UTC.
export function dayToTimestamp(day: number): Timestamp {
  return Date.UTC(2026, 0, day);
}

export function makeBuy(input: TradeInput): BuyTransaction {
  return {
    id: input.id,
    type: "buy",
    assetId: input.assetId ?? DEFAULT_TRADE.assetId,
    executedAt: dayToTimestamp(input.day),
    quantity: toDecimal(input.quantity ?? DEFAULT_TRADE.quantity),
    pricePerUnit: toDecimal(input.price ?? DEFAULT_TRADE.price),
    fee: toDecimal(input.fee ?? DEFAULT_TRADE.fee),
  };
}

export function makeSell(input: TradeInput): SellTransaction {
  return { ...makeBuy(input), type: "sell" };
}
