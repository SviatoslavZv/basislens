import { describe, expect, it } from "vitest";

import { firstLongTermDay, holdingPeriodOf } from "@/domain/holdingPeriod";
import type { Timestamp } from "@/domain/types";

function utc(
  year: number,
  month: number,
  day: number,
  hours = 0,
  minutes = 0,
): Timestamp {
  return Date.UTC(year, month - 1, day, hours, minutes);
}

describe("firstLongTermDay", () => {
  it("is one year after the day after the purchase", () => {
    expect(firstLongTermDay(utc(2025, 3, 3))).toBe(utc(2026, 3, 4));
  });

  it("ignores the time of day of the purchase", () => {
    expect(firstLongTermDay(utc(2025, 3, 3, 23, 59))).toBe(utc(2026, 3, 4));
  });

  it("moves from the last day of a month to the first day of the next", () => {
    expect(firstLongTermDay(utc(2025, 1, 31))).toBe(utc(2026, 2, 1));
    expect(firstLongTermDay(utc(2025, 12, 31))).toBe(utc(2027, 1, 1));
  });

  it("gives 1 March for buys on both 28 and 29 February of a leap year", () => {
    expect(firstLongTermDay(utc(2024, 2, 28))).toBe(utc(2025, 3, 1));
    expect(firstLongTermDay(utc(2024, 2, 29))).toBe(utc(2025, 3, 1));
  });
});

describe("holdingPeriodOf", () => {
  it("treats a sale on the same date one year later as short-term", () => {
    expect(
      holdingPeriodOf({
        acquiredAt: utc(2025, 3, 3),
        disposedAt: utc(2026, 3, 3, 23, 59),
      }),
    ).toBe("short-term");
  });

  it("treats a sale on the next day as long-term", () => {
    expect(
      holdingPeriodOf({
        acquiredAt: utc(2025, 3, 3, 23, 59),
        disposedAt: utc(2026, 3, 4),
      }),
    ).toBe("long-term");
  });

  it("does not count 29 February as the end of a year that started on 1 March", () => {
    // A buy on 28 February 2015 is still short-term when sold on
    // 29 February 2016: the year of holding ends that day.
    expect(
      holdingPeriodOf({
        acquiredAt: utc(2015, 2, 28),
        disposedAt: utc(2016, 2, 29),
      }),
    ).toBe("short-term");
  });

  it("treats a sale within the year as short-term", () => {
    expect(
      holdingPeriodOf({
        acquiredAt: utc(2025, 1, 15),
        disposedAt: utc(2025, 7, 1),
      }),
    ).toBe("short-term");
  });
});
