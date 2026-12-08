import Decimal from "decimal.js";
import { z } from "zod";

const money = z.string().regex(/^\d{1,12}(\.\d{1,2})?$/).transform(value=>new Decimal(value));
const inputSchema = z.object({sales:money,variable:money,fixed:money,target:money,goalSales:money});
export const scenarios=[["Conservador","0.90"],["Base","1.00"],["Optimista","1.10"]] as const;

export function financialPlan(input: unknown) {
  const parsed=inputSchema.safeParse(input);
  if (!parsed.success) return null;
  const {sales,variable,fixed,target,goalSales}=parsed.data;
  if (sales.lte(0)) return null;
  const margin=sales.minus(variable).div(sales);
  return {
    marginPercent:margin.mul(100).toFixed(2),
    breakEven:margin.gt(0)?fixed.div(margin).toFixed(2,Decimal.ROUND_CEIL):null,
    salesNeeded:margin.gt(0)?fixed.plus(target).div(margin).toFixed(2,Decimal.ROUND_CEIL):null,
    projected:scenarios.map(([label,factor])=>{
      const revenue=sales.mul(factor);
      const projectedCost=variable.mul(factor).plus(fixed);
      return {label,revenue:revenue.toFixed(2),cost:projectedCost.toFixed(2),
        profit:revenue.minus(projectedCost).toFixed(2),
        goalPercent:goalSales.gt(0)?revenue.div(goalSales).mul(100).toFixed(2):null};
    }),
  };
}
