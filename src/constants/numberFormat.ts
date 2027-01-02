type NumberFormatConfig = {
  readonly locale: string;
  readonly currency: string;
  readonly roundingMode: Intl.NumberFormatOptions["roundingMode"];
  readonly moneyFractionDigits: number;
  readonly unitPriceSignificantDigits: number;
  readonly quantityMaxFractionDigits: number;
  readonly percentMaxFractionDigits: number;
  readonly minusSign: string;
};

// One set of display rules for every number the app shows. The domain keeps
// full precision; numbers are rounded only here, when they are shown.
export const numberFormat = {
  // A fixed locale, not the browser's: the server and the browser must print
  // the same text, and the app works in US dollars.
  locale: "en-US",
  currency: "USD",
  // Banker's rounding, the same rule as the domain's decimal arithmetic.
  roundingMode: "halfEven",
  moneyFractionDigits: 2,
  // Prices below $1 keep this many significant digits: $0.00001234.
  unitPriceSignificantDigits: 4,
  // One satoshi is 0.00000001 BTC.
  quantityMaxFractionDigits: 8,
  percentMaxFractionDigits: 2,
  // The true minus sign (U+2212) is as wide as the plus sign, so signed
  // columns line up; the hyphen "-" is narrower.
  minusSign: "\u2212",
} as const satisfies NumberFormatConfig;
