import {describe,expect,it} from "vitest";
import {financialAcceptance,serviceProfitability} from "./phase532";
describe("Fase 5.3.2 finance",()=>{
 it("separates contribution, inventory, service sales, expenses, withdrawals and equipment cash",()=>{
  expect(financialAcceptance({contribution:"2000",inventoryPurchase:"1000",sales:"150",cogs:"100",operatingExpense:"20",ownerWithdrawal:"100",equipment:"300"})).toEqual({grossProfit:"50.00",administrativeNet:"30.00",netCashFlow:"730.00"});
 });
 it("reports known service cost and margin",()=>expect(serviceProfitability("10","2.50")).toEqual({costKnown:true,unitProfit:"7.50",grossMarginPct:"75.00"}));
 it("does not claim profit when service cost is unknown",()=>expect(serviceProfitability("10",null)).toEqual({costKnown:false,unitProfit:null,grossMarginPct:null}));
 it("does not divide by zero for a free service",()=>expect(serviceProfitability("0","0")).toEqual({costKnown:true,unitProfit:"0.00",grossMarginPct:null}));
 it("rejects negative/oversized values",()=>expect(()=>serviceProfitability("10","-1")).toThrow());
});
