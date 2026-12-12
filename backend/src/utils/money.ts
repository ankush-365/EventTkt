/**
 * Prices travel through the API as decimal numbers in major units (e.g. 499.99)
 * but are stored as integer cents (49999) so that arithmetic is exact.
 */
export const toCents = (amount: number): number => Math.round(amount * 100);

export const fromCents = (cents: number): number => cents / 100;

/** True when the amount has at most two decimal places (allowing for float noise). */
export const hasAtMostTwoDecimals = (amount: number): boolean =>
  Math.abs(amount * 100 - Math.round(amount * 100)) < 1e-6;
