import Decimal from "decimal.js";

Decimal.set({ precision: 24, rounding: Decimal.ROUND_HALF_UP });

export type PricingMethod = "cost_markup" | "sale_margin" | "manual";
export const MAX_MONEY = new Decimal("999999999999.99");

function nonNegativeDecimal(value: string | number, field: string): Decimal {
  const result = new Decimal(value);
  if (!result.isFinite() || result.isNegative() || result.greaterThan(MAX_MONEY)) {
    throw new Error(`${field} must be finite, non-negative, and within the supported limit`);
  }
  return result;
}

/** rate is a percentage, e.g. 50 means 50%. */
export function calculateSalePrice(cost: string | number, rate: string | number, method: PricingMethod): Decimal {
  const unitCost = nonNegativeDecimal(cost, "Cost");
  const percentage = nonNegativeDecimal(rate, "Rate").div(100);
  if (method === "cost_markup") return unitCost.mul(new Decimal(1).plus(percentage)).toDecimalPlaces(2);
  if (method === "sale_margin") {
    if (percentage.greaterThanOrEqualTo(1)) throw new Error("Sale margin must be below 100%");
    return unitCost.div(new Decimal(1).minus(percentage)).toDecimalPlaces(2);
  }
  throw new Error("Manual pricing requires an explicit price");
}

export function weightedAverageCost(currentCost: string | number, currentQty: string | number, purchaseCost: string | number, purchaseQty: string | number): Decimal {
  const oldCost = nonNegativeDecimal(currentCost, "Current cost");
  const oldQty = nonNegativeDecimal(currentQty, "Current quantity");
  const addedCost = nonNegativeDecimal(purchaseCost, "Purchase cost");
  const addedQty = nonNegativeDecimal(purchaseQty, "Purchase quantity");
  if (addedQty.isZero()) throw new Error("Purchase quantity must be greater than zero");
  const total = oldQty.plus(addedQty);
  return oldCost.mul(oldQty).plus(addedCost.mul(addedQty)).div(total).toDecimalPlaces(4);
}
