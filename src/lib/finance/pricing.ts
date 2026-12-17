import Decimal from "decimal.js";

Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

export type PricingMethod = "cost_markup" | "sale_margin" | "manual";
// PostgreSQL numeric(14,2), numeric(14,4), numeric(14,3) respectively.
export const MAX_MONEY = new Decimal("999999999999.99");
export const MAX_UNIT_COST = new Decimal("9999999999.9999");
export const MAX_QUANTITY = new Decimal("99999999999.999");

function bounded(value: string | number, max: Decimal, field: string): Decimal {
  const result = new Decimal(value);
  if (!result.isFinite() || result.isNegative() || result.greaterThan(max)) {
    throw new Error(`${field} is outside the supported PostgreSQL range`);
  }
  return result;
}
function validMoneyResult(value: Decimal): Decimal {
  const result=value.toDecimalPlaces(2);
  if (!result.isFinite() || result.isNegative() || result.greaterThan(MAX_MONEY)) {
    throw new Error("Calculated price exceeds the supported monetary limit");
  }
  return result;
}

export function validateMoneyAmount(value:string|number):Decimal { return validMoneyResult(bounded(value,MAX_MONEY,"Amount")); }
export function validateUnitCost(value:string|number):Decimal { return bounded(value,MAX_UNIT_COST,"Unit cost").toDecimalPlaces(4); }
export function validateQuantity(value:string|number):Decimal { const quantity=bounded(value,MAX_QUANTITY,"Quantity"); return quantity; }
export function roundMoneyResult(value:Decimal):Decimal {
  const rounded=value.toDecimalPlaces(2);
  if(!rounded.isFinite()||rounded.abs().greaterThan(MAX_MONEY)) throw new Error("Calculated amount exceeds numeric(14,2)");
  return rounded;
}
export function multiplyToMoney(unitValue:string|number,quantity:string|number):Decimal {
  const unit=validateUnitCost(unitValue),qty=validateQuantity(quantity);
  return roundMoneyResult(unit.mul(qty));
}

/** rate is a percentage, e.g. 50 means 50%. */
export function calculateSalePrice(cost: string | number, rate: string | number, method: PricingMethod): Decimal {
  const unitCost = bounded(cost, MAX_UNIT_COST, "Cost");
  const percentage = bounded(rate, new Decimal(100000), "Rate").div(100);
  if (method === "cost_markup") return validMoneyResult(unitCost.mul(new Decimal(1).plus(percentage)));
  if (method === "sale_margin") {
    if (percentage.greaterThanOrEqualTo(1)) throw new Error("Sale margin must be below 100%");
    return validMoneyResult(unitCost.div(new Decimal(1).minus(percentage)));
  }
  throw new Error("Manual pricing requires an explicit price");
}

export function weightedAverageCost(currentCost: string | number, currentQty: string | number, purchaseCost: string | number, purchaseQty: string | number): Decimal {
  const oldCost = bounded(currentCost, MAX_UNIT_COST, "Current cost");
  const oldQty = bounded(currentQty, MAX_QUANTITY, "Current quantity");
  const addedCost = bounded(purchaseCost, MAX_UNIT_COST, "Purchase cost");
  const addedQty = bounded(purchaseQty, MAX_QUANTITY, "Purchase quantity");
  if (addedQty.isZero() || oldQty.plus(addedQty).greaterThan(MAX_QUANTITY)) throw new Error("Invalid total inventory quantity");
  const total = oldQty.plus(addedQty);
  const result=oldCost.mul(oldQty).plus(addedCost.mul(addedQty)).div(total).toDecimalPlaces(4);
  if (!result.isFinite() || result.greaterThan(MAX_UNIT_COST)) throw new Error("Average cost exceeds the database limit");
  return result;
}
