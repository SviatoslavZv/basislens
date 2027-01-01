import type { Lot, Transaction } from "@/domain/types";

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

// Oldest acquisition first; ties by buy id (ADR 0005, rule 4).
export function compareLotsFifo(a: Lot, b: Lot): number {
  return a.acquiredAt - b.acquiredAt || compareIds(a.buyId, b.buyId);
}
