import * as fc from "fast-check";

import type { AssetId } from "@/domain/assetId";
import { toDecimal } from "@/domain/decimal";
import type { CostBasisMethod, Transaction } from "@/domain/types";
import { makeBuy, makeSell } from "@/test/factories";

// Random but realistic inputs for property-based tests. Amounts are drawn as
// whole numbers of the smallest unit and turned into decimal strings, so every
// generated value is exact.

export const COST_BASIS_METHODS = [
  "fifo",
  "lifo",
  "hifo",
] as const satisfies readonly CostBasisMethod[];

const ASSET_IDS = [
  "coingecko:bitcoin",
  "coingecko:ethereum",
] as const satisfies readonly AssetId[];
const DAYS_IN_RANGE = 60;
const MAX_TRANSACTIONS = 30;

// 10^8 units make one coin (one satoshi is 0.00000001 BTC), 100 cents make
// one dollar.
const QUANTITY_DECIMALS = 8;
const MONEY_DECIMALS = 2;

function fromMinorUnits(value: number, decimals: number): string {
  return toDecimal(String(value))
    .div(toDecimal(`1${"0".repeat(decimals)}`))
    .toString();
}

const tradeArbitrary = fc.record({
  type: fc.constantFrom("buy", "sell"),
  assetId: fc.constantFrom(...ASSET_IDS),
  day: fc.integer({ min: 1, max: DAYS_IN_RANGE }),
  quantity: fc.integer({ min: 1, max: 1_000_000_000 }),
  price: fc.integer({ min: 1, max: 10_000_000 }),
  fee: fc.integer({ min: 0, max: 10_000 }),
});

export const transactionsArbitrary: fc.Arbitrary<Transaction[]> = fc
  .array(tradeArbitrary, { maxLength: MAX_TRANSACTIONS })
  .map((trades) =>
    trades.map((trade, index) => {
      const input = {
        id: `t${index}`,
        day: trade.day,
        assetId: trade.assetId,
        quantity: fromMinorUnits(trade.quantity, QUANTITY_DECIMALS),
        price: fromMinorUnits(trade.price, MONEY_DECIMALS),
        fee: fromMinorUnits(trade.fee, MONEY_DECIMALS),
      };

      return trade.type === "buy" ? makeBuy(input) : makeSell(input);
    }),
  );

export const marketPriceArbitrary = fc
  .integer({ min: 1, max: 10_000_000 })
  .map((cents) => toDecimal(fromMinorUnits(cents, MONEY_DECIMALS)));
