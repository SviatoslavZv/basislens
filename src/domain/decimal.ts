import Big from "big.js";

// Quantities have up to 18 decimal places; 12 more digits keep the rounding
// error of a division far below anything the user can ever see.
const DIVISION_DECIMAL_PLACES = 30;

// The largest limit big.js accepts, so toString() never switches to "1e-8".
const EXPONENT_NOTATION_LIMIT = 1_000_000;

// A private copy of the constructor: changing settings on it cannot affect
// any other code that uses big.js, and nobody outside can change ours.
const DecimalConstructor = Big();
DecimalConstructor.strict = true;
DecimalConstructor.DP = DIVISION_DECIMAL_PLACES;
DecimalConstructor.RM = Big.roundHalfEven;
// Always plain notation: one satoshi is "0.00000001", never "1e-8".
DecimalConstructor.NE = -EXPONENT_NOTATION_LIMIT;
DecimalConstructor.PE = EXPONENT_NOTATION_LIMIT;

export type Decimal = Big;

export function toDecimal(value: string): Decimal {
  return new DecimalConstructor(value);
}

export const ZERO = toDecimal("0");

export function sumDecimals(values: readonly Decimal[]): Decimal {
  return values.reduce((sum, value) => sum.plus(value), ZERO);
}

// The part of `amount` that belongs to `part` units out of `quantity` units.
// The part that takes every remaining unit gets the exact amount, so the
// pieces of a split always add up to the whole without a rounding gap.
export function proportionalShare(
  amount: Decimal,
  quantity: Decimal,
  part: Decimal,
): Decimal {
  if (part.eq(quantity)) {
    return amount;
  }

  return amount.times(part).div(quantity);
}
