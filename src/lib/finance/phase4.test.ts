import { describe, expect, it } from "vitest";
import Decimal from "decimal.js";
import { buildInsights, breakEvenRevenue, expectedCash, financeSummary, type CashLedgerEntry, type CashSession } from "./phase4";
import { exportBackup, parseBackup, toCsv } from "../demo/backup";
import { multiplyToMoney, roundMoneyResult } from "./pricing";
import type { Entry, Product, Sale, StockMovement, Purchase } from "../demo/types";

const product:Product={id:"p1",sku:"LB-1",name:"Lápiz",category:"Papelería",barcode:"",image:"",stock:90,cost:"10",price:"15",minimum:5,favorite:false};
const sales:Sale[]=[{id:"s1",date:"2026-12-03T12:00:00.000Z",items:[{productId:"p1",name:"Lápiz",quantity:10,price:"15",cost:"10"}],total:"150.00",payment:"Efectivo",status:"paid"}];
const purchases:Purchase[]=[{id:"buy1",date:"2026-12-03T11:00:00.000Z",productId:"p1",qty:100,unitCost:"10",total:"1000.00"}];
const movements:StockMovement[]=[
 {id:"m1",date:"2026-12-03T11:00:00.000Z",productId:"p1",productName:"Lápiz",kind:"purchase",quantity:100,reference:"buy1"},
 {id:"m2",date:"2026-12-03T12:00:00.000Z",productId:"p1",productName:"Lápiz",kind:"sale",quantity:-10,reference:"s1"},
];
const entries:Entry[]=[
 {id:"e1",date:"2026-12-03T13:00:00.000Z",kind:"expense",category:"Comida",description:"Operativo",amount:"20.00"},
 {id:"e2",date:"2026-12-03T13:00:00.000Z",kind:"capital",category:"Capital",description:"Aportación",amount:"500.00"},
 {id:"e3",date:"2026-12-03T13:00:00.000Z",kind:"withdrawal",category:"Retiro",description:"Personal",amount:"30.00"},
 {id:"e4",date:"2026-12-03T13:00:00.000Z",kind:"investment",category:"Equipo",description:"Impresora",amount:"100.00"},
 {id:"e5",date:"2026-12-03T13:00:00.000Z",kind:"income",category:"Otro",description:"Servicio",amount:"5.00"},
];
describe("Phase 4 financial rules",()=>{
 it("calculates expected cash including opening float and cash inflows/outflows",()=>{
  const session:CashSession={id:"c1",openedAt:"2026-12-03T10:00:00.000Z",openingFloat:"2000.00"};
  const ledger:CashLedgerEntry[]=[
   {id:"1",sessionId:"c1",date:session.openedAt,kind:"purchase",payment:"Efectivo",amount:"1000.00",reference:"buy"},
   {id:"2",sessionId:"c1",date:session.openedAt,kind:"sale",payment:"Efectivo",amount:"150.00",reference:"sale"},
   {id:"3",sessionId:"c1",date:session.openedAt,kind:"expense",payment:"Efectivo",amount:"20.00",reference:"expense"},
   {id:"4",sessionId:"other",date:session.openedAt,kind:"sale",payment:"Efectivo",amount:"999.00",reference:"other"},
  ];
  expect(expectedCash(session,ledger).toFixed(2)).toBe("1130.00");
 });
 it("filters by Mexico City day and excludes capital, withdrawals and equipment investments from profit",()=>{
  const report=financeSummary({products:[product],sales,purchases:[],entries},"2026-12-03","2026-12-03");
  expect(report.revenue.toFixed(2)).toBe("150.00");
  expect(report.cogs.toFixed(2)).toBe("100.00");
  expect(report.gross.toFixed(2)).toBe("50.00");
  expect(report.net.toFixed(2)).toBe("35.00");
  expect(report.inventoryCost.toFixed(2)).toBe("900.00");
 });
 it("keeps four-decimal unit costs until quantity multiplication, then rounds half-up to cents",()=>{
  expect(multiplyToMoney("0.3333","3").toFixed(2)).toBe("1.00");
  const sale:Sale={id:"precision",date:"2026-12-03T12:00:00.000Z",items:[{productId:"p1",name:"Lápiz",quantity:3,price:"1.0000",cost:"0.3333"}],total:"3.00",payment:"Efectivo",status:"paid"};
  const precise={...product,stock:3,cost:"0.3333"};
  const report=financeSummary({products:[precise],sales:[sale],purchases:[],entries:[]},"2026-12-03","2026-12-03");
  expect(report.cogs.toFixed(2)).toBe("1.00");
  expect(report.inventoryCost.toFixed(2)).toBe("1.00");
 });
 it("rejects monetary calculation results outside numeric(14,2)",()=>{
  expect(()=>roundMoneyResult(new Decimal("1000000000000"))).toThrow();
 });
 it("returns a zero margin without dividing by zero",()=>{
  const report=financeSummary({products:[],sales:[],purchases:[],entries:[]},"2026-12-03","2026-12-03");
  expect(report.margin.toFixed(2)).toBe("0.00");
 });
 it("calculates break-even revenue from fixed cost and gross margin",()=>{
  expect(breakEvenRevenue("100","50")?.toFixed(2)).toBe("200.00");
  expect(breakEvenRevenue("100","0")).toBeNull();
 });
 it("reports insufficient comparison data instead of inventing a trend",()=>{
  const result=buildInsights({products:[product],sales,entries},"2026-12-03","2026-12-03","2026-12-02","2026-12-02");
  expect(result[0].title).toContain("insuficientes");
 });
 it("rejects invalid restore data and protects CSV cells from formulas",()=>{
  const json=exportBackup({products:[product],sales,purchases,movements,entries,cashSessions:[],cashLedger:[]});
  expect(parseBackup(json).version).toBe(1);
  expect(()=>parseBackup(JSON.stringify({app:"papeleria-leon-bauer-demo",version:1,exportedAt:new Date().toISOString(),data:{products:[{...product,stock:-1}],sales:[],purchases:[],movements:[],entries:[],cashSessions:[],cashLedger:[]}}))).toThrow();
  expect(toCsv([{name:"=HYPERLINK(\"https://example.com\")"}])).toContain("'=HYPERLINK");
 });
});
