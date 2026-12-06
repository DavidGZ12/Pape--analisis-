import { describe,expect,it } from "vitest";
import { formatMx,marginPercent,parseFinancialSummary } from "./database-report";

const fixture={
 from_date:"2026-12-01",to_date:"2026-12-06",gross_sales:"150.00",cancellations:"0.00",refunds:"0.00",net_sales:"150.00",
 transactions:1,returns:0,average_ticket:"150.00",cost_of_goods_sold:"100.00",gross_profit:"50.00",gross_margin_percent:"33.33",
 operating_expenses:"20.00",other_income:"0.00",net_administrative_profit:"30.00",net_margin_percent:"20.00",
 inventory_purchases:"1000.00",equipment_investment:"300.00",capital_contributions:"2000.00",owner_withdrawals:"100.00",
 net_cash_flow:"730.00",inventory_cost_current:"900.00",inventory_sale_value_current:"1350.00",
 inventory_potential_profit_current:"450.00",unknown_service_cost_lines:0,timezone:"America/Mexico_City"
};
describe("financial summary transport and display",()=>{
 it("accepts database decimal values and preserves financial result strings",()=>{const r=parseFinancialSummary(fixture);expect(r.success).toBe(true);if(r.success)expect(r.data.net_administrative_profit).toBe("30.00")});
 it("marks profitability unavailable when service cost is unknown",()=>{const r=parseFinancialSummary({...fixture,unknown_service_cost_lines:1,cost_of_goods_sold:null,gross_profit:null,gross_margin_percent:null,net_administrative_profit:null,net_margin_percent:null});expect(r.success).toBe(true)});
 it("rejects invalid or incomplete report payloads",()=>{expect(parseFinancialSummary({...fixture,net_sales:"NaN"}).success).toBe(false);expect(parseFinancialSummary({...fixture,timezone:"UTC"}).success).toBe(false)});
 it("uses Decimal rounding and never divides by zero",()=>{expect(marginPercent("50.00","150.00")).toBe("33.33");expect(marginPercent("0","0")).toBe("0.00");expect(formatMx("730.00")).toContain("730")});
});
