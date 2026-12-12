import Decimal from "decimal.js";
import { changePercent } from "./commercial";
import type { FinancialSummary } from "./database-report";

export function financialSummaryRows(r:FinancialSummary) {
 return [
   ["Ventas brutas",r.gross_sales],["Ventas netas",r.net_sales],
   ["Costo de ventas",r.cost_of_goods_sold],["Utilidad bruta",r.gross_profit],
   ["Otros ingresos",r.other_income],["Gastos operativos",r.operating_expenses],
   ["Utilidad administrativa",r.net_administrative_profit],["Flujo monetario neto",r.net_cash_flow],
   ["Compras de mercancía",r.inventory_purchases],["Inversión en equipo",r.equipment_investment],
   ["Aportaciones",r.capital_contributions],["Retiros",r.owner_withdrawals],
 ].map(([indicador,importe])=>({desde:r.from_date,hasta:r.to_date,moneda:"MXN",indicador,importe}));
}

export function financialVariationFindings(r:FinancialSummary,prior:FinancialSummary|null) {
  const findings=[];
  if(prior){
    {
      const current=r.net_sales,baseline=prior.net_sales;
      const change=current===null||baseline===null?null:changePercent(current,baseline);
      if(change!==null&&current!==null&&baseline!==null&&new Decimal(change).lte(-10))findings.push({
        title:"Disminución de ventas netas",evidence:change+"% frente a "+prior.from_date+" a "+prior.to_date,
        rule:"(Ventas netas actuales − anteriores) ÷ anteriores × 100. Umbral: 10%.",action:"Revisa categorías y tickets del periodo.",
        impact:new Decimal(current).minus(baseline).toFixed(2),
      });
    }
    {
      const current=r.operating_expenses,baseline=prior.operating_expenses;
      const change=current===null||baseline===null?null:changePercent(current,baseline);
      if(change!==null&&current!==null&&baseline!==null&&new Decimal(change).gte(10))findings.push({
        title:"Aumento de gastos operativos",evidence:change+"% frente a "+prior.from_date+" a "+prior.to_date,
        rule:"(Gasto actual − anterior) ÷ anterior × 100. Umbral: 10%.",action:"Revisa el desglose de gastos por categoría.",
        impact:new Decimal(current).minus(baseline).toFixed(2),
      });
    }
    {
      const current=r.net_administrative_profit,baseline=prior.net_administrative_profit;
      const change=current===null||baseline===null?null:changePercent(current,baseline);
      if(change!==null&&current!==null&&baseline!==null&&new Decimal(change).lte(-10))findings.push({
        title:"Disminución de utilidad administrativa",evidence:change+"% frente a "+prior.from_date+" a "+prior.to_date,
        rule:"(Utilidad actual − anterior) ÷ anterior × 100. Umbral: 10%.",action:"Revisa el costo de ventas y los gastos que cambiaron.",
        impact:new Decimal(current).minus(baseline).toFixed(2),
      });
    }
  }
  if(r.unknown_service_cost_lines>0)findings.push({
    title:"Servicios con costo desconocido",evidence:r.unknown_service_cost_lines+" partidas afectadas",
    rule:"Conteo de partidas de servicios con costo desconocido.",action:"Configura los costos directos de ventas futuras.",impact:null,
  });
  return findings;
}
