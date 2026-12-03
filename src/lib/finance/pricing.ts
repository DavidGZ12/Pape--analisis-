import Decimal from "decimal.js";

Decimal.set({ precision: 24, rounding: Decimal.ROUND_HALF_UP });

export type PricingMethod = "cost_markup" | "sale_margin" | "manual";

/** Calculates a unit sale price using exact decimal arithmetic.
 * rate is a percentage, e.g. 50 means 50%.
 */
export function calculateSalePrice(cost: string | number, rate: string | number, method: PricingMethod): Decimal {
  const unitCost = new Decimal(cost);
  const percentage = new Decimal(rate).div(100);
  if (unitCost.isNegative() || percentage.isNegative()) throw new Error("Cost and rate must be non-negative");
  if (method === "cost_markup") return unitCost.mul(new Decimal(1).plus(percentage)).toDecimalPlaces(2);
  if (method === "sale_margin") {
    if (percentage.greaterThanOrEqualTo(1)) throw new Error("Sale margin must be below 100%");
    return unitCost.div(new Decimal(1).minus(percentage)).toDecimalPlaces(2);
  }
  throw new Error("Manual pricing requires an explicit price");
}

export function weightedAverageCost(currentCost: string | number, currentQty: string | number, purchaseCost: string | number, purchaseQty: string | number): Decimal {
  const oldQty = new Decimal(currentQty);
  const addedQty = new Decimal(purchaseQty);
  if (oldQty.isNegative() || addedQty.lessThanOrEqualTo(0)) throw new Error("Invalid inventory quantity");
  const total = oldQty.plus(addedQty);
  return new Decimal(currentCost).mul(oldQty).plus(new Decimal(purchaseCost).mul(addedQty)).div(total).toDecimalPlaces(4);
}
