import Decimal from "decimal.js";
import { z } from "zod";

const money = z.string().regex(/^\d{1,12}(\.\d{1,2})?$/).transform(value=>new Decimal(value));
const adjustment=z.string().regex(/^-?\d{1,3}(\.\d{1,2})?$/)
  .transform(value=>new Decimal(value)).refine(value=>value.gte(-100)&&value.lte(999));
const optionalAdjustment=adjustment.or(z.literal("")).optional();
const optionalMoney=money.or(z.literal("")).optional();
export const planningSupplements=[
  ["conservative","Variación de volumen conservadora (%)","-10"],
  ["optimistic","Variación de volumen optimista (%)","10"],
  ["price","Cambio de precio (%)","0"],
  ["unitCost","Cambio de costo variable unitario (%)","0"],
  ["investment","Inversión inicial atribuible (MXN)",""],
  ["cashFlow","Flujo neto mensual atribuible (MXN)",""],
] as const;
const inputSchema=z.object({sales:money,variable:money,fixed:money,target:money,goalSales:money,
  conservative:optionalAdjustment,optimistic:optionalAdjustment,price:optionalAdjustment,
  unitCost:optionalAdjustment,investment:optionalMoney,cashFlow:optionalMoney,
});
export const scenarios=[["Conservador","0.90"],["Base","1.00"],["Optimista","1.10"]] as const;

export function financialPlan(input: unknown) {
  const parsed=inputSchema.safeParse(input);
  if (!parsed.success) return null;
  const {fixed,target,goalSales,investment,cashFlow}=parsed.data;
  const factor=(percent:Decimal|""|undefined,fallback:number)=>new Decimal(percent||fallback).div(100).plus(1);
  const sales=parsed.data.sales.mul(factor(parsed.data.price,0));
  const variable=parsed.data.variable.mul(factor(parsed.data.unitCost,0));
  const volumeFactors=[factor(parsed.data.conservative,-10),new Decimal(1),factor(parsed.data.optimistic,10)];
  if(sales.lte(0)||volumeFactors[0].gt(1)||volumeFactors[2].lt(1)) return null;
  const margin=sales.minus(variable).div(sales);
  return {
    marginPercent:margin.mul(100).toFixed(2),
    breakEven:margin.gt(0)?fixed.div(margin).toFixed(2,Decimal.ROUND_CEIL):null,
    salesNeeded:margin.gt(0)?fixed.plus(target).div(margin).toFixed(2,Decimal.ROUND_CEIL):null,
    recoveryMonths:investment&&cashFlow&&investment.gt(0)&&cashFlow.gt(0)
      ?investment.div(cashFlow).toFixed(2,Decimal.ROUND_CEIL):null,
    projected:scenarios.map(([label],index)=>{
      const factor=volumeFactors[index];
      const revenue=sales.mul(factor);
      const projectedCost=variable.mul(factor).plus(fixed);
      return {label,revenue:revenue.toFixed(2),cost:projectedCost.toFixed(2),
        profit:revenue.minus(projectedCost).toFixed(2),
        goalPercent:goalSales.gt(0)?revenue.div(goalSales).mul(100).toFixed(2):null};
    }),
  };
}
