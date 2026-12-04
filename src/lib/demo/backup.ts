import { z } from "zod";
const backupSchema=z.object({app:z.literal("papeleria-leon-bauer-demo"),version:z.literal(1),exportedAt:z.string().datetime(),data:z.record(z.string(),z.unknown())});
export type DemoBackup=z.infer<typeof backupSchema>;
export function exportBackup(data:Record<string,unknown>):string{return JSON.stringify({app:"papeleria-leon-bauer-demo",version:1,exportedAt:new Date().toISOString(),data},null,2);}
export function parseBackup(text:string):DemoBackup {let value:unknown;try{value=JSON.parse(text)}catch{throw new Error("El archivo no contiene JSON válido.")}const parsed=backupSchema.safeParse(value);if(!parsed.success)throw new Error("El respaldo no corresponde a una versión compatible de Papelería Leon Bauer.");return parsed.data;}
export function csvCell(value:unknown):string {let text=String(value??"");if(/^[\\s]*[=+@\\-\\t\\r]/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"';}
export function toCsv(rows:Record<string,unknown>[]):string {if(!rows.length)return "";const keys=Object.keys(rows[0]);return [keys.map(csvCell).join(","),...rows.map(row=>keys.map(k=>csvCell(row[k])).join(","))].join("\\r\\n");}
