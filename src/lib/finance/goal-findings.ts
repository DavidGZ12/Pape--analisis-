import Decimal from "decimal.js";
import type {FinancialSummary} from "./database-report";

type Goal={sales_goal:string|number;profit_goal:string|number;margin_goal:string|number};

export function missedMonthlyGoals(current:Goal,real:FinancialSummary) {
  const checks=[
    {label:"Ventas netas",target:current.sales_goal,actual:real.net_sales,unit:"MXN"},
    {label:"Utilidad administrativa",target:current?.profit_goal,actual:real?.net_administrative_profit,unit:"MXN"},
    {label:"Margen neto",target:current?.margin_goal,actual:real?.net_margin_percent,unit:"puntos porcentuales"},
  ];
  return checks.flatMap(item=>{
    if(item.target==null||item.actual==null)return [];
    const difference=new Decimal(item.target).minus(item.actual);
    return difference.gt(0)?[{...item,difference:difference.toFixed(2)}]:[];
  });
}
