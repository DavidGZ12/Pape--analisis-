import {describe,expect,it} from "vitest";
import {financialVariationFindings} from "./report-exports";
import {reportPeriods} from "./report-periods";
import type {FinancialSummary} from "./database-report";

const base:FinancialSummary={
  from_date:"2026-11-01",to_date:"2026-11-30",gross_sales:"100",cancellations:"0",refunds:"0",
  net_sales:"100",transactions:1,returns:0,average_ticket:"100",cost_of_goods_sold:"20",gross_profit:"80",
  gross_margin_percent:"80",operating_expenses:"10",other_income:"0",net_administrative_profit:"70",
  net_margin_percent:"70",inventory_purchases:"0",equipment_investment:"0",capital_contributions:"0",
  owner_withdrawals:"0",net_cash_flow:"90",inventory_cost_current:"0",inventory_sale_value_current:"0",
  inventory_potential_profit_current:"0",unknown_service_cost_lines:0,timezone:"America/Mexico_City",
};

describe("administrative report periods and financial findings",()=>{
  it("starts the week on Monday and computes calendar quarter boundaries",()=>{
    expect(reportPeriods("2026-12-13")).toEqual([
      ["Hoy","2026-12-13"],["Semana","2026-12-07"],["Mes","2026-12-01"],
      ["Trimestre","2026-10-01"],["Año","2026-01-01"],
    ]);
    expect(reportPeriods("2026-01-01")[1]).toEqual(["Semana","2025-12-29"]);
  });

  it("records the signed monetary change at the ten percent thresholds",()=>{
    const current={...base,net_sales:"90",operating_expenses:"11",net_administrative_profit:"63"};
    expect(financialVariationFindings(current,base).map(x=>[x.title,x.impact])).toEqual([
      ["Disminución de ventas netas","-10.00"],
      ["Aumento de gastos operativos","1.00"],
      ["Disminución de utilidad administrativa","-7.00"],
    ]);
  });

  it("omits uncomputable impacts and comparisons with a zero baseline",()=>{
    const current={...base,net_sales:"0",net_administrative_profit:null,unknown_service_cost_lines:2};
    const prior={...base,net_sales:"0"};
    expect(financialVariationFindings(current,prior)).toEqual([
      expect.objectContaining({title:"Servicios con costo desconocido",evidence:"2 partidas afectadas",impact:null}),
    ]);
  });
});
