import Decimal from "decimal.js";
import { z } from "zod";
import type { Product, Sale, Purchase, Entry, CashCloseSnapshot } from "@/lib/demo/types";
import { MAX_MONEY, MAX_UNIT_COST, MAX_QUANTITY, multiplyToMoney, roundMoneyResult, validateQuantity, validateUnitCost } from "./pricing";

Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });
const amountSchema = z.string().trim().regex(/^\\d{1,12}(?:\\.\\d{1,2})?$/).refine(v=>new Decimal(v).lte(MAX_MONEY),"Importe fuera del límite permitido");
const unitCostSchema=z.string().trim().regex(/^\\d{1,10}(?:\\.\\d{1,4})?$/).refine(v=>new Decimal(v).lte(MAX_UNIT_COST),"Costo unitario fuera del límite");
const quantitySchema=z.string().trim().regex(/^\\d{1,11}(?:\\.\\d{1,3})?$/).refine(v=>new Decimal(v).lte(MAX_QUANTITY),"Cantidad fuera del límite");
export function validatedAmount(value: string): Decimal {
  const parsed=amountSchema.safeParse(value);
  if(!parsed.success) throw new Error("Importe inválido o fuera del límite permitido");
  return new Decimal(parsed.data).toDecimalPlaces(2);
}
export function validatedUnitCost(value:string):Decimal{const parsed=unitCostSchema.safeParse(value);if(!parsed.success)throw new Error("Costo unitario inválido");return validateUnitCost(parsed.data)}
export function validatedQuantity(value:string|number):Decimal{const parsed=quantitySchema.safeParse(String(value));if(!parsed.success)throw new Error("Cantidad inválida");return validateQuantity(parsed.data)}
export function mexicoDateKey(iso:string):string {
  const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Mexico_City",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(iso));
  const get=(type:Intl.DateTimeFormatPartTypes)=>parts.find(p=>p.type===type)?.value??"";
  return get("year")+"-"+get("month")+"-"+get("day");
}
export function inPeriod(iso:string,start:string,end:string):boolean { const key=mexicoDateKey(iso); return key>=start&&key<=end; }
export type CashSession={id:string;openedAt:string;openingFloat:string;closedAt?:string;countedCash?:string;closeSnapshot?:CashCloseSnapshot;};
export type CashLedgerEntry={id:string;sessionId:string;date:string;kind:"sale"|"expense"|"purchase"|"income"|"capital"|"withdrawal"|"refund";payment:"Efectivo"|"Tarjeta"|"Transferencia";amount:string;reference:string;};
export function expectedCash(session:CashSession,ledger:CashLedgerEntry[]):Decimal {
  return ledger.filter(x=>x.sessionId===session.id&&x.payment==="Efectivo").reduce((sum,x)=>{
    const amount=validatedAmount(x.amount);
    return sum.plus(["expense","purchase","withdrawal","refund"].includes(x.kind)?amount.negated():amount);
  },validatedAmount(session.openingFloat)).toDecimalPlaces(2);
}
export function financeSummary(input:{products:Product[];sales:Sale[];purchases:Purchase[];entries:Entry[]},start:string,end:string){
 const sales=input.sales.filter(s=>s.status==="paid"&&inPeriod(s.date,start,end));
 const revenue=sales.reduce((a,s)=>a.plus(validatedAmount(s.total)),new Decimal(0));
 const cogs=roundMoneyResult(sales.reduce((a,s)=>a.plus(s.items.reduce((b,i)=>b.plus(multiplyToMoney(i.cost,i.quantity)),new Decimal(0))),new Decimal(0)));
 const expenses=input.entries.filter(x=>x.kind==="expense"&&inPeriod(x.date,start,end)).reduce((a,x)=>a.plus(validatedAmount(x.amount)),new Decimal(0));
 const otherIncome=input.entries.filter(x=>x.kind==="income"&&inPeriod(x.date,start,end)).reduce((a,x)=>a.plus(validatedAmount(x.amount)),new Decimal(0));
 const inventoryCost=roundMoneyResult(input.products.reduce((a,p)=>a.plus(validatedUnitCost(p.cost).mul(validatedQuantity(p.stock))),new Decimal(0)));
 const potentialSales=roundMoneyResult(input.products.reduce((a,p)=>a.plus(validateUnitCost(p.price).mul(validatedQuantity(p.stock))),new Decimal(0)));
 const gross=revenue.minus(cogs),net=gross.minus(expenses).plus(otherIncome);
 const expenseTotal=input.entries.filter(x=>x.kind==="expense"&&inPeriod(x.date,start,end)).reduce((a,x)=>a.plus(validatedAmount(x.amount)),new Decimal(0));
 const margin=gross.isZero()?new Decimal(0):gross.div(revenue).mul(100);
 return {sales,revenue,cogs,expenses:expenseTotal,otherIncome,gross,net,inventoryCost,potentialSales,margin,transactions:sales.length,ticketAverage:sales.length?revenue.div(sales.length):new Decimal(0)};
}
export function breakEvenRevenue(fixedExpenses:string,grossMarginPercent:string):Decimal|null {
 const fixed=validatedAmount(fixedExpenses),margin=new Decimal(grossMarginPercent);
 if(!margin.isFinite()||margin.lte(0)||margin.gt(100)) return null;
 return roundMoneyResult(fixed.div(margin.div(100)));
}
export function buildInsights(input:{products:Product[];sales:Sale[];entries:Entry[]},start:string,end:string,previousStart:string,previousEnd:string){
 const now=input.sales.filter(s=>s.status==="paid"&&inPeriod(s.date,start,end));
 const prior=input.sales.filter(s=>s.status==="paid"&&inPeriod(s.date,previousStart,previousEnd));
 const total=(xs:Sale[])=>xs.reduce((a,s)=>a.plus(validatedAmount(s.total)),new Decimal(0));
 const current=total(now),previous=total(prior);
 const items:Array<{title:string;detail:string;period:string;criterion:string;action:string}>=[];
 if(now.length&&prior.length&&previous.gt(0)){const change=current.minus(previous).div(previous).mul(100);items.push({title:change.gte(0)?"Ventas en crecimiento":"Ventas a la baja",detail:`Ventas ${current.toFixed(2)} MXN frente a ${previous.toFixed(2)} MXN.`,period:`${start} a ${end} vs. ${previousStart} a ${previousEnd}`,criterion:`Variación ${change.toFixed(1)}% respecto del periodo previo.`,action:change.lt(0)?"Revisar productos y días con menor venta.":"Identificar productos que explican el crecimiento."});}
 else items.push({title:"Datos insuficientes para comparar ventas",detail:`Periodo actual: ${now.length} ventas; periodo previo: ${prior.length} ventas.`,period:`${start} a ${end} vs. ${previousStart} a ${previousEnd}`,criterion:"Se requiere al menos una venta pagada en ambos periodos.",action:"Registra ventas en ambos periodos para habilitar la comparación."});
 const low=input.products.filter(p=>p.stock<=p.minimum);
 if(low.length) items.push({title:"Riesgo de agotamiento",detail:`${low.length} producto(s) están en o debajo del mínimo: ${low.slice(0,5).map(p=>p.name).join(", ")}.`,period:`Existencia actual al ${end}`,criterion:"Stock actual menor o igual al mínimo configurado.",action:"Revisar existencias y preparar resurtido."});
 const currentExpenses=input.entries.filter(e=>e.kind==="expense"&&inPeriod(e.date,start,end)).reduce((a,e)=>a.plus(validatedAmount(e.amount)),new Decimal(0));
 const priorExpenses=input.entries.filter(e=>e.kind==="expense"&&inPeriod(e.date,previousStart,previousEnd)).reduce((a,e)=>a.plus(validatedAmount(e.amount)),new Decimal(0));
 if(priorExpenses.gt(0)){const delta=currentExpenses.minus(priorExpenses).div(priorExpenses).mul(100);if(delta.gte(20))items.push({title:"Incremento relevante de gastos",detail:`Gastos por ${currentExpenses.toFixed(2)} MXN frente a ${priorExpenses.toFixed(2)} MXN.`,period:`${start} a ${end} vs. ${previousStart} a ${previousEnd}`,criterion:`Aumento igual o superior a 20% (observado: ${delta.toFixed(1)}%).`,action:"Revisar los movimientos por categoría y validar comprobantes."});}
 const periodSales=now;
 const byProduct=new Map<string,{name:string;revenue:Decimal;cost:Decimal;units:number}>();
 for(const sale of periodSales)for(const line of sale.items){const old=byProduct.get(line.productId)??{name:line.name,revenue:new Decimal(0),cost:new Decimal(0),units:0};old.revenue=old.revenue.plus(multiplyToMoney(line.price,line.quantity));old.cost=old.cost.plus(multiplyToMoney(line.cost,line.quantity));old.units+=line.quantity;byProduct.set(line.productId,old);}
 for(const row of byProduct.values()){if(row.revenue.gt(0)){const pct=row.revenue.minus(row.cost).div(row.revenue).mul(100);if(pct.lt(15))items.push({title:"Margen bajo por producto",detail:`${row.name}: margen ${pct.toFixed(1)}% sobre ${row.units} unidades vendidas.`,period:`${start} a ${end}`,criterion:"Margen bruto menor a 15%, calculado con precio y costo históricos de la venta.",action:"Revisar el precio de venta y el costo de compra antes del siguiente resurtido."});}}
 const activeIds=new Set(periodSales.flatMap(s=>s.items.map(item=>item.productId)));
 const dormant=input.products.filter(p=>p.stock>0&&!activeIds.has(p.id));
 if(dormant.length)items.push({title:"Existencias sin venta en el periodo",detail:`${dormant.length} producto(s) con stock no aparecen en ventas del periodo: ${dormant.slice(0,5).map(p=>p.name).join(", ")}.`,period:`${start} a ${end}`,criterion:"Existencia positiva y cero unidades vendidas durante el periodo seleccionado.",action:"Revisar exhibición, demanda y compras futuras antes de resurtir."});
 return items;
}
