import { z } from "zod";
const text=z.string().max(10000);
const decimal=z.string().regex(/^\\d{1,12}(?:\\.\\d{1,4})?$/);
const product=z.object({id:text,sku:text,name:text,category:text,barcode:text,image:z.string().max(1000000),stock:z.number().int().nonnegative().max(100000000),cost:decimal,price:decimal,minimum:z.number().int().nonnegative(),favorite:z.boolean()});
const sale=z.object({id:text,date:z.string().datetime(),items:z.array(z.object({productId:text,name:text,quantity:z.number().int().positive(),price:decimal,cost:decimal})).max(1000),total:decimal,payment:z.enum(["Efectivo","Tarjeta","Transferencia"]),status:z.enum(["paid","cancelled"]),sessionId:text.optional()});
const purchase=z.object({id:text,date:z.string().datetime(),productId:text,qty:z.number().int().positive(),unitCost:decimal,total:decimal});
const entry=z.object({id:text,date:z.string().datetime(),kind:z.enum(["income","expense","capital","withdrawal","investment"]),category:text,description:text,amount:decimal,payment:z.string().optional()});
const movement=z.object({id:text,date:z.string().datetime(),productId:text,productName:text,kind:z.enum(["purchase","sale","cancellation","adjustment"]),quantity:z.number().int(),reference:text});
const session=z.object({id:text,openedAt:z.string().datetime(),openingFloat:decimal,closedAt:z.string().datetime().optional(),countedCash:decimal.optional()});
const cashEntry=z.object({id:text,sessionId:text,date:z.string().datetime(),kind:z.enum(["sale","expense","purchase","income","capital","withdrawal","refund"]),payment:z.enum(["Efectivo","Tarjeta","Transferencia"]),amount:decimal,reference:text});
const dataSchema=z.object({products:z.array(product).max(100000),sales:z.array(sale).max(100000),purchases:z.array(purchase).max(100000),entries:z.array(entry).max(100000),movements:z.array(movement).max(500000).optional(),cashSessions:z.array(session).max(100000).optional(),cashLedger:z.array(cashEntry).max(500000).optional()});
const backupSchema=z.object({app:z.literal("papeleria-leon-bauer-demo"),version:z.literal(1),exportedAt:z.string().datetime(),data:dataSchema});
export type DemoBackup=z.infer<typeof backupSchema>;
export function parseDemoData(value:unknown){const result=dataSchema.safeParse(value);if(!result.success)throw new Error("Los datos demo están dañados o tienen un formato no compatible.");return result.data;}
export function exportBackup(data:Record<string,unknown>):string{return JSON.stringify({app:"papeleria-leon-bauer-demo",version:1,exportedAt:new Date().toISOString(),data},null,2);}
export function parseBackup(text:string):DemoBackup {let value:unknown;try{value=JSON.parse(text)}catch{throw new Error("El archivo no contiene JSON válido.")}const parsed=backupSchema.safeParse(value);if(!parsed.success)throw new Error("El respaldo tiene datos incompletos o no corresponde a una versión compatible.");return parsed.data;}
export function csvCell(value:unknown):string {let text=String(value??"");if(/^[\\s]*[=+@\\-\\t\\r]/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"';}
export function toCsv(rows:Record<string,unknown>[]):string {if(!rows.length)return "";const keys=Object.keys(rows[0]);return [keys.map(csvCell).join(","),...rows.map(row=>keys.map(k=>csvCell(row[k])).join(","))].join("\\r\\n");}
