import { proportionalShare, ZERO } from "@/domain/decimal";
import { openLot } from "@/domain/lot";
import {
  compareLotsFifo,
  compareTransactions,
  LOT_ORDER,
} from "@/domain/ordering";
import type {
  CostBasisMethod,
  CostBasisResult,
  Disposal,
  Issue,
  Lot,
  SellTransaction,
  Transaction,
} from "@/domain/types";
import { assertNever } from "@/lib/assertNever";

type SellOutcome = {
  readonly lots: readonly Lot[];
  readonly disposals: readonly Disposal[];
  readonly issue: Issue | null;
};

// Matches one sell against the open lots of its asset, in the order the
// cost basis method sets.
function applySell(
  lots: readonly Lot[],
  sell: SellTransaction,
  method: CostBasisMethod,
): SellOutcome {
  const orderedLots = [...lots].sort(LOT_ORDER[method]);
  const remainingLots: Lot[] = [];
  const disposals: Disposal[] = [];

  // The sell fee lowers the proceeds (ADR 0005, rule 2).
  let remainingQuantity = sell.quantity;
  let remainingProceeds = sell.quantity
    .times(sell.pricePerUnit)
    .minus(sell.fee);

  for (const lot of orderedLots) {
    if (remainingQuantity.eq(ZERO)) {
      remainingLots.push(lot);
      continue;
    }

    const quantity = remainingQuantity.lt(lot.remainingQuantity)
      ? remainingQuantity
      : lot.remainingQuantity;
    const costBasis = proportionalShare(
      lot.remainingCost,
      lot.remainingQuantity,
      quantity,
    );
    const proceeds = proportionalShare(
      remainingProceeds,
      remainingQuantity,
      quantity,
    );

    disposals.push({
      sellId: sell.id,
      buyId: lot.buyId,
      assetId: sell.assetId,
      acquiredAt: lot.acquiredAt,
      disposedAt: sell.executedAt,
      quantity,
      costBasis,
      proceeds,
    });

    remainingQuantity = remainingQuantity.minus(quantity);
    remainingProceeds = remainingProceeds.minus(proceeds);

    const lotQuantityLeft = lot.remainingQuantity.minus(quantity);
    if (lotQuantityLeft.gt(ZERO)) {
      remainingLots.push({
        ...lot,
        remainingQuantity: lotQuantityLeft,
        remainingCost: lot.remainingCost.minus(costBasis),
      });
    }
  }

  // Not enough lots: the missing part is reported, never guessed
  // (ADR 0005, rule 6).
  const issue: Issue | null = remainingQuantity.gt(ZERO)
    ? {
        type: "insufficient-lots",
        sellId: sell.id,
        assetId: sell.assetId,
        missingQuantity: remainingQuantity,
      }
    : null;

  return { lots: remainingLots, disposals, issue };
}

export function calculateCostBasis(
  transactions: readonly Transaction[],
  method: CostBasisMethod,
): CostBasisResult {
  const lotsByAsset = new Map<string, readonly Lot[]>();
  const disposals: Disposal[] = [];
  const issues: Issue[] = [];

  for (const transaction of [...transactions].sort(compareTransactions)) {
    const lots = lotsByAsset.get(transaction.assetId) ?? [];

    switch (transaction.type) {
      case "buy":
        lotsByAsset.set(transaction.assetId, [...lots, openLot(transaction)]);
        break;
      case "sell": {
        const outcome = applySell(lots, transaction, method);
        lotsByAsset.set(transaction.assetId, outcome.lots);
        disposals.push(...outcome.disposals);
        if (outcome.issue) {
          issues.push(outcome.issue);
        }
        break;
      }
      default:
        assertNever(transaction);
    }
  }

  // Open lots are listed oldest first whatever the method, so the list reads
  // the same way on every screen.
  const openLots = [...lotsByAsset.values()].flat().sort(compareLotsFifo);

  return { openLots, disposals, issues };
}
