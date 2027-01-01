import type { CostBasisMethod, Lot, Transaction } from "@/domain/types";

// At the same moment buys go first, so a sell can use a buy made in the same
// second (ADR 0005, rule 5).
const TRANSACTION_TYPE_ORDER: Record<Transaction["type"], number> = {
  buy: 0,
  sell: 1,
};

// Plain code-unit comparison: unlike localeCompare, it gives the same order
// in every browser and locale.
function compareIds(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

export function compareTransactions(a: Transaction, b: Transaction): number {
  return (
    a.executedAt - b.executedAt ||
    TRANSACTION_TYPE_ORDER[a.type] - TRANSACTION_TYPE_ORDER[b.type] ||
    compareIds(a.id, b.id)
  );
}

type LotComparator = (a: Lot, b: Lot) => number;

// Oldest acquisition first; ties by buy id (ADR 0005, rule 4).
export function compareLotsFifo(a: Lot, b: Lot): number {
  return a.acquiredAt - b.acquiredAt || compareIds(a.buyId, b.buyId);
}

// Newest acquisition first; ties by buy id.
export function compareLotsLifo(a: Lot, b: Lot): number {
  return b.acquiredAt - a.acquiredAt || compareIds(a.buyId, b.buyId);
}

// Highest cost per unit first; ties fall back to FIFO order.
// Unit costs are compared by cross-multiplying instead of dividing:
// costA / quantityA > costB / quantityB  ⇔  costA × quantityB > costB × quantityA
// (quantities are positive), so no division and no rounding is involved.
export function compareLotsHifo(a: Lot, b: Lot): number {
  const unitCostOrder = b.remainingCost
    .times(a.remainingQuantity)
    .cmp(a.remainingCost.times(b.remainingQuantity));

  return unitCostOrder || compareLotsFifo(a, b);
}

export const LOT_ORDER: Record<CostBasisMethod, LotComparator> = {
  fifo: compareLotsFifo,
  lifo: compareLotsLifo,
  hifo: compareLotsHifo,
};
