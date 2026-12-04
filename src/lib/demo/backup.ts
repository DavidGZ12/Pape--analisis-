import Decimal from "decimal.js";
import { z } from "zod";

const id=z.string().min(1).max(100);
const label=z.string().max(10000);
const money=z.string().regex(/^\\d{1,12}(?:\\.\\d{1,2})?$/).refine(v=>new Decimal(v).lte("999999999999.99"));
const unitValue=z.string().regex(/^\\d{1,10}(?:\\.\\d{1,4})?$/).refine(v=>new Decimal(v).lte("9999999999.9999"));
const quantity=z.number().finite().positive().max(99999999999.999);
const product=z.object({id,sku:label,name:label,category:label,barcode:label,image:z.string().max(1000000),stock:z.number().finite().nonnegative().max(99999999999.999),cost:unitValue,price:unitValue,minimum:z.number().finite().nonnegative().max(99999999999.999),favorite:z.boolean()});
const sale=z.object({id,date:z.string().datetime(),items:z.array(z.object({productId:id,name:label,quantity,price:unitValue,cost:unitValue})).min(1).max(1000),total:money,payment:z.enum(["Efectivo","Tarjeta","Transferencia"]),status:z.enum(["paid","cancelled"]),sessionId:id.optional()});
const purchase=z.object({id,date:z.string().datetime(),productId:id,qty:quantity,unitCost:unitValue,total:money});
const entry=z.object({id,date:z.string().datetime(),kind:z.enum(["income","expense","capital","withdrawal","investment"]),category:label,description:label,amount:money,payment:z.string().optional()});
const movement=z.object({id,date:z.string().datetime(),productId:id,productName:label,kind:z.enum(["purchase","sale","cancellation","adjustment"]),quantity:z.number().finite().refine(v=>v!==0),reference:label});
const closeSnapshot=z.object({openingFloat:money,cashInflows:money,cashOutflows:money,expectedCash:money,countedCash:money,difference:z.string().regex(/^-?\\d{1,12}(?:\\.\\d{1,2})?$/),closedAt:z.string().datetime(),closedBy:label});
const session=z.object({id,openedAt:z.string().datetime(),openingFloat:money,closedAt:z.string().datetime().optional(),countedCash:money.optional(),closeSnapshot:closeSnapshot.optional()});
const cashEntry=z.object({id,sessionId:id,date:z.string().datetime(),kind:z.enum(["sale","expense","purchase","income","capital","withdrawal","refund"]),payment:z.enum(["Efectivo","Tarjeta","Transferencia"]),amount:money,reference:label});
const dataSchema=z.object({products:z.array(product).max(100000),sales:z.array(sale).max(100000),purchases:z.array(purchase).max(100000),entries:z.array(entry).max(100000),movements:z.array(movement).max(500000),cashSessions:z.array(session).max(100000).optional(),cashLedger:z.array(cashEntry).max(500000).optional()});
const backupSchema=z.object({app:z.literal("papeleria-leon-bauer-demo"),version:z.literal(1),exportedAt:z.string().datetime(),data:dataSchema});
export type DemoBackup=z.infer<typeof backupSchema>;
type DemoData=z.infer<typeof dataSchema>&{cashSessions: z.infer<typeof session>[];cashLedger:z.infer<typeof cashEntry>[]};
function rounded(value:Decimal){return value.toDecimalPlaces(2,Decimal.ROUND_HALF_UP);}
function unique(values:string[],name:string){if(new Set(values).size!==values.length)throw new Error(`Identificadores duplicados en ${name}.`);}
function normalizeAndValidate(value:unknown):DemoData{
 const parsed=dataSchema.safeParse(value);
 if(!parsed.success)throw new Error("Los datos demo tienen campos inválidos o exceden los límites permitidos.");
 const data={...parsed.data,cashSessions:parsed.data.cashSessions??[],cashLedger:parsed.data.cashLedger??[]};
 unique(data.products.map(x=>x.id),"productos");unique(data.products.map(x=>x.sku),"SKU");
 unique(data.sales.map(x=>x.id),"ventas");unique(data.purchases.map(x=>x.id),"compras");unique(data.entries.map(x=>x.id),"movimientos financieros");
 unique(data.movements.map(x=>x.id),"movimientos de inventario");unique(data.cashSessions.map(x=>x.id),"sesiones de caja");unique(data.cashLedger.map(x=>x.id),"libro de caja");
 const products=new Map(data.products.map(x=>[x.id,x]));
 const sales=new Map(data.sales.map(x=>[x.id,x]));
 const purchases=new Map(data.purchases.map(x=>[x.id,x]));
 const sessions=new Map(data.cashSessions.map(x=>[x.id,x]));
 const movementTotals=new Map<string,Decimal>();
 for(const m of data.movements){if(!products.has(m.productId))throw new Error("Un movimiento de inventario referencia un producto inexistente.");movementTotals.set(m.productId,(movementTotals.get(m.productId)??new Decimal(0)).plus(m.quantity));}
 for(const p of data.products){const moved=movementTotals.get(p.id)??new Decimal(0);if(!moved.eq(p.stock))throw new Error(`El stock de ${p.sku} no coincide con sus movimientos.`);}
 for(const s of data.sales){
  let total=new Decimal(0);
  for(const item of s.items){if(!products.has(item.productId))throw new Error("Una venta referencia un producto inexistente.");total=total.plus(rounded(new Decimal(item.price).mul(item.quantity)));}
  if(!total.eq(s.total))throw new Error("El total de una venta no coincide con sus partidas.");
  if(s.sessionId&&!sessions.has(s.sessionId))throw new Error("Una venta referencia una caja inexistente.");
 }
 for(const p of data.purchases){if(!products.has(p.productId))throw new Error("Una compra referencia un producto inexistente.");if(!rounded(new Decimal(p.unitCost).mul(p.qty)).eq(p.total))throw new Error("El total de una compra no coincide con su cantidad y costo unitario.");}
 for(const m of data.cashLedger){const sessionValue=sessions.get(m.sessionId);if(!sessionValue)throw new Error("Un movimiento de caja referencia una sesión inexistente.");if(sessionValue.closedAt&&new Date(m.date)>new Date(sessionValue.closedAt))throw new Error("Un movimiento posterior al cierre modifica la sesión cerrada.");if(m.kind==="sale"&&!sales.has(m.reference))throw new Error("Una entrada de caja referencia una venta inexistente.");if(m.kind==="purchase"&&!purchases.has(m.reference)&&!data.entries.some(e=>e.description===m.reference&&e.kind==="investment"))throw new Error("Una salida de caja referencia una compra inexistente.");}
 for(const sessionValue of data.cashSessions){
  const isClosed=Boolean(sessionValue.closedAt);
  if(isClosed!==(sessionValue.countedCash!==undefined))throw new Error("El estado y conteo de una sesión de caja son inconsistentes.");
  if(isClosed&&!sessionValue.closeSnapshot){
   const rows=data.cashLedger.filter(x=>x.sessionId===sessionValue.id&&x.payment==="Efectivo");
   const inflows=rows.filter(x=>["sale","income","capital"].includes(x.kind)).reduce((a,x)=>a.plus(x.amount),new Decimal(0));
   const outflows=rows.filter(x=>["expense","purchase","withdrawal","refund"].includes(x.kind)).reduce((a,x)=>a.plus(x.amount),new Decimal(0));
   const expected=new Decimal(sessionValue.openingFloat).plus(inflows).minus(outflows);
   sessionValue.closeSnapshot={openingFloat:sessionValue.openingFloat,cashInflows:inflows.toFixed(2),cashOutflows:outflows.toFixed(2),expectedCash:expected.toFixed(2),countedCash:sessionValue.countedCash!,difference:new Decimal(sessionValue.countedCash!).minus(expected).toFixed(2),closedAt:sessionValue.closedAt!,closedBy:"legacy-demo"};
  }
  if(sessionValue.closeSnapshot){
   const snap=sessionValue.closeSnapshot;
   const expected=new Decimal(snap.openingFloat).plus(snap.cashInflows).minus(snap.cashOutflows);
   if(!sessionValue.closedAt||snap.closedAt!==sessionValue.closedAt||!snap.openingFloat||!expected.eq(snap.expectedCash)||!new Decimal(snap.countedCash).eq(sessionValue.countedCash)||!new Decimal(snap.difference).eq(new Decimal(snap.countedCash).minus(snap.expectedCash)))throw new Error("La fotografía del corte de caja no coincide con la sesión.");
   const rows=data.cashLedger.filter(x=>x.sessionId===sessionValue.id&&x.payment==="Efectivo"&&new Date(x.date)<=new Date(snap.closedAt));
   const actualIn=rows.filter(x=>["sale","income","capital"].includes(x.kind)).reduce((a,x)=>a.plus(x.amount),new Decimal(0));
   const actualOut=rows.filter(x=>["expense","purchase","withdrawal","refund"].includes(x.kind)).reduce((a,x)=>a.plus(x.amount),new Decimal(0));
   if(!actualIn.eq(snap.cashInflows)||!actualOut.eq(snap.cashOutflows))throw new Error("Los movimientos de caja no coinciden con la fotografía del corte.");
  }
 }
 return data as DemoData;
}
export function parseDemoData(value:unknown):DemoData{return normalizeAndValidate(value);}
export function exportBackup(data:Record<string,unknown>):string{return JSON.stringify({app:"papeleria-leon-bauer-demo",version:1,exportedAt:new Date().toISOString(),data},null,2);}
export function parseBackup(text:string):DemoBackup {let value:unknown;try{value=JSON.parse(text)}catch{throw new Error("El archivo no contiene JSON válido.")}const parsed=backupSchema.safeParse(value);if(!parsed.success)throw new Error("El respaldo no corresponde a una versión compatible.");const data=normalizeAndValidate(parsed.data.data);return {...parsed.data,data};}
export function csvCell(value:unknown):string {let text=String(value??"");if(/^[\\s]*[=+@\\-\\t\\r]/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"';}
export function toCsv(rows:Record<string,unknown>[]):string {if(!rows.length)return "";const keys=Object.keys(rows[0]);return [keys.map(csvCell).join(","),...rows.map(row=>keys.map(k=>csvCell(row[k])).join(","))].join("\\r\\n");}
