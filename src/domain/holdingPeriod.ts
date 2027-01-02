import type { Disposal, Timestamp } from "@/domain/types";

export type HoldingPeriod = "short-term" | "long-term";

// US rule: a gain is long-term only if the asset was held for more than one
// year (ADR 0005, rule 7).
export const LONG_TERM_AFTER_YEARS = 1;

// The holding period starts on the day after the acquisition (IRS digital
// asset FAQ 50). The first long-term day is that start date, one year later.
// Dates are calendar days in UTC.
//
// The start date is worked out first on purpose: a buy on 28 or 29 February
// 2024 starts the count on 29 February or 1 March, and both become long-term
// on 1 March 2025. Date.UTC rolls 29 February 2025, a date that does not
// exist, over to 1 March.
export function firstLongTermDay(acquiredAt: Timestamp): Timestamp {
  const acquired = new Date(acquiredAt);
  const start = new Date(
    Date.UTC(
      acquired.getUTCFullYear(),
      acquired.getUTCMonth(),
      acquired.getUTCDate() + 1,
    ),
  );

  return Date.UTC(
    start.getUTCFullYear() + LONG_TERM_AFTER_YEARS,
    start.getUTCMonth(),
    start.getUTCDate(),
  );
}

export function holdingPeriodOf(
  disposal: Pick<Disposal, "acquiredAt" | "disposedAt">,
): HoldingPeriod {
  return disposal.disposedAt >= firstLongTermDay(disposal.acquiredAt)
    ? "long-term"
    : "short-term";
}
