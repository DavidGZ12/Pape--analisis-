import Decimal from "decimal.js";
import { z } from "zod";

const decimalText = z.union([z.string(), z.number()]).transform((value) => String(value)).refine((value) => {
  try { return new Decimal(value).isFinite(); } catch { return false; }
});
const summarySchema = z.object({
  from_date:z.string(),to_date:z.string(),
  gross_sales:decimalText,cancellations:decimalText,refunds:decimalText,net_sales:decimalText,
  transactions:z.number().int().nonnegative(),returns:z.number().int().nonnegative(),average_ticket:decimalText,
  cost_of_goods_sold:decimalText.nullable(),gross_profit:decimalText.nullable(),gross_margin_percent:decimalText.nullable(),
  operating_expenses:decimalText,other_income:decimalText,net_administrative_profit:decimalText.nullable(),net_margin_percent:decimalText.nullable(),
  inventory_purchases:decimalText,equipment_investment:decimalText,capital_contributions:decimalText,owner_withdrawals:decimalText,
  net_cash_flow:decimalText,inventory_cost_current:decimalText,inventory_sale_value_current:decimalText,
  inventory_potential_profit_current:decimalText,unknown_service_cost_lines:z.number().int().nonnegative(),
  timezone:z.literal("America/Mexico_City")
});
export type FinancialSummary=z.infer<typeof summarySchema>;
export function parseFinancialSummary(value:unknown){return summarySchema.safeParse(value);}
const incomeBreakdownSchema=z.array(z.object({
 income_type:z.enum(["merchandise","service","other_income"]),category:z.string().min(1).max(120),
 gross_amount:decimalText,cancellation_amount:decimalText,refund_amount:decimalText,net_amount:decimalText
}));
export type IncomeBreakdown=z.infer<typeof incomeBreakdownSchema>;
export function parseIncomeBreakdown(value:unknown){return incomeBreakdownSchema.safeParse(value);}
export function marginPercent(profit:string,revenue:string):string{
 const base=new Decimal(revenue);
 if(base.isZero())return "0.00";
 return new Decimal(profit).div(base).mul(100).toDecimalPlaces(2,Decimal.ROUND_HALF_UP).toFixed(2);
}
export function formatMx(value:string|number):string{
 return new Decimal(String(value)).toDecimalPlaces(2,Decimal.ROUND_HALF_UP).toNumber().toLocaleString("es-MX",{style:"currency",currency:"MXN"});
}
export function formatPercent(value:string|number):string{
 return new Decimal(String(value)).toDecimalPlaces(2,Decimal.ROUND_HALF_UP).toFixed(2)+"%";
}
