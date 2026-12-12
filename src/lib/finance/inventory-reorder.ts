import Decimal from "decimal.js";

export function reorderByDemand(units:string,days:number,stock:string,lead:string,safety:string) {
  if (!Number.isInteger(days)||days<1||days>367||!/^\d{1,3}$/.test(lead)
      ||Number(lead)<1||Number(lead)>365||!/^\d{1,11}(\.\d{1,3})?$/.test(safety)) return null;
  const sold=new Decimal(units);
  if(sold.lte(0))return null;
  const expected=sold.div(days).mul(lead).plus(safety);
  return Decimal.max(0,expected.minus(stock)).toFixed(3,Decimal.ROUND_CEIL);
}
