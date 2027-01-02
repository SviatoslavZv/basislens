import { describe, expect, it } from "vitest";

import { toDecimal } from "@/domain/decimal";
import {
  formatMoney,
  formatPercent,
  formatQuantity,
  formatSignedMoney,
  formatUnitPrice,
} from "@/lib/formatNumbers";

const MINUS = "\u2212";

describe("formatMoney", () => {
  it("shows dollars and cents with thousands separators", () => {
    expect(formatMoney(toDecimal("1234.5"))).toBe("$1,234.50");
  });

  it("rounds a half cent to the even cent", () => {
    expect(formatMoney(toDecimal("0.125"))).toBe("$0.12");
    expect(formatMoney(toDecimal("0.135"))).toBe("$0.14");
  });

  it("uses the true minus sign for negative amounts", () => {
    expect(formatMoney(toDecimal("-1234.5"))).toBe(`${MINUS}$1,234.50`);
  });

  it("never shows a negative zero", () => {
    expect(formatMoney(toDecimal("-0.001"))).toBe("$0.00");
  });

  it("keeps every digit of a very large amount", () => {
    expect(formatMoney(toDecimal("12345678901234567890.125"))).toBe(
      "$12,345,678,901,234,567,890.12",
    );
  });
});

describe("formatSignedMoney", () => {
  it("marks gains with a plus and losses with a minus", () => {
    expect(formatSignedMoney(toDecimal("12.5"))).toBe("+$12.50");
    expect(formatSignedMoney(toDecimal("-12.5"))).toBe(`${MINUS}$12.50`);
  });

  it("shows zero without a sign, also when it was rounded to zero", () => {
    expect(formatSignedMoney(toDecimal("0"))).toBe("$0.00");
    expect(formatSignedMoney(toDecimal("-0.001"))).toBe("$0.00");
  });
});

describe("formatUnitPrice", () => {
  it("shows cents for prices of a dollar and more", () => {
    expect(formatUnitPrice(toDecimal("65432.109"))).toBe("$65,432.11");
  });

  it("keeps four significant digits for prices below a dollar", () => {
    expect(formatUnitPrice(toDecimal("0.00001234"))).toBe("$0.00001234");
    expect(formatUnitPrice(toDecimal("0.123456"))).toBe("$0.1235");
  });

  it("shows at least cents for a small round price", () => {
    expect(formatUnitPrice(toDecimal("0.5"))).toBe("$0.50");
    expect(formatUnitPrice(toDecimal("0"))).toBe("$0.00");
  });

  it("does not print a lone digit when a price rounds up to a dollar", () => {
    expect(formatUnitPrice(toDecimal("0.99995"))).toBe("$1.00");
  });
});

describe("formatQuantity", () => {
  it("shows up to eight decimal places and no trailing zeros", () => {
    expect(formatQuantity(toDecimal("0.00000001"))).toBe("0.00000001");
    expect(formatQuantity(toDecimal("1500"))).toBe("1,500");
  });

  it("rounds the ninth decimal place to even", () => {
    expect(formatQuantity(toDecimal("1.000000015"))).toBe("1.00000002");
    expect(formatQuantity(toDecimal("1.000000025"))).toBe("1.00000002");
  });
});

describe("formatPercent", () => {
  it("turns a ratio into a signed percentage", () => {
    expect(formatPercent(toDecimal("0.12345"))).toBe("+12.34%");
    expect(formatPercent(toDecimal("-0.5"))).toBe(`${MINUS}50%`);
    expect(formatPercent(toDecimal("0"))).toBe("0%");
  });
});
