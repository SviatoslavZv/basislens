import { numberFormat } from "@/constants/numberFormat";
import type { Decimal } from "@/domain/decimal";
import { toDecimal } from "@/domain/decimal";

const {
  locale,
  currency,
  roundingMode,
  moneyFractionDigits,
  unitPriceSignificantDigits,
  quantityMaxFractionDigits,
  percentMaxFractionDigits,
  minusSign,
} = numberFormat;

const ONE_DOLLAR = toDecimal("1");

const MONEY_OPTIONS = {
  style: "currency",
  currency,
  roundingMode,
} as const satisfies Intl.NumberFormatOptions;

// Creating a formatter is slow and formatting is fast, so each formatter is
// created once and reused.
const moneyFormatter = new Intl.NumberFormat(locale, {
  ...MONEY_OPTIONS,
  minimumFractionDigits: moneyFractionDigits,
  maximumFractionDigits: moneyFractionDigits,
  // "negative" hides the sign of a value that rounds to zero: never "-$0.00".
  signDisplay: "negative",
});

const signedMoneyFormatter = new Intl.NumberFormat(locale, {
  ...MONEY_OPTIONS,
  minimumFractionDigits: moneyFractionDigits,
  maximumFractionDigits: moneyFractionDigits,
  // Gains get "+", losses get the minus sign, zero gets neither.
  signDisplay: "exceptZero",
});

const quantityFormatter = new Intl.NumberFormat(locale, {
  maximumFractionDigits: quantityMaxFractionDigits,
  roundingMode,
  signDisplay: "negative",
});

const percentFormatter = new Intl.NumberFormat(locale, {
  style: "percent",
  maximumFractionDigits: percentMaxFractionDigits,
  roundingMode,
  signDisplay: "exceptZero",
});

const smallPriceFormatters = new Map<number, Intl.NumberFormat>();

function smallPriceFormatter(fractionDigits: number): Intl.NumberFormat {
  const cached = smallPriceFormatters.get(fractionDigits);
  if (cached) {
    return cached;
  }

  const formatter = new Intl.NumberFormat(locale, {
    ...MONEY_OPTIONS,
    minimumFractionDigits: moneyFractionDigits,
    maximumFractionDigits: fractionDigits,
    signDisplay: "negative",
  });
  smallPriceFormatters.set(fractionDigits, formatter);
  return formatter;
}

// Intl.NumberFormat formats a numeric string at full precision, with no
// detour through a floating-point number. big.js always prints plain
// notation (see decimal.ts), which TypeScript cannot know, so the type is
// stated here, once.
function toNumericString(value: Decimal): Intl.StringNumericLiteral {
  return value.toString() as Intl.StringNumericLiteral;
}

function format(formatter: Intl.NumberFormat, value: Decimal): string {
  return formatter
    .formatToParts(toNumericString(value))
    .map((part) => (part.type === "minusSign" ? minusSign : part.value))
    .join("");
}

// Totals, costs and proceeds: "$1,234.50".
export function formatMoney(value: Decimal): string {
  return format(moneyFormatter, value);
}

// Gains and losses: "+$12.50", "−$12.50", "$0.00".
export function formatSignedMoney(value: Decimal): string {
  return format(signedMoneyFormatter, value);
}

// Prices per unit. Below $1 the price keeps a fixed number of significant
// digits, so cheap coins do not show up as "$0.00".
export function formatUnitPrice(value: Decimal): string {
  if (value.abs().gte(ONE_DOLLAR)) {
    return format(moneyFormatter, value);
  }

  // big.js keeps the exponent of the first significant digit in `e`:
  // 0.00001234 has e = −5, so it needs 5 − 1 + 4 = 8 fraction digits.
  const fractionDigits = Math.max(
    moneyFractionDigits,
    -value.e - 1 + unitPriceSignificantDigits,
  );
  return format(smallPriceFormatter(fractionDigits), value);
}

// Coin amounts: "0.00000001", "1,500".
export function formatQuantity(value: Decimal): string {
  return format(quantityFormatter, value);
}

// Changes as a share: 0.1234 is "+12.34%".
export function formatPercent(ratio: Decimal): string {
  return format(percentFormatter, ratio);
}
