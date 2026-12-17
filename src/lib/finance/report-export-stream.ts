import Decimal from "decimal.js";
import {z} from "zod";
import {analyticsCsv} from "./analytics-csv";
import {exportRowsSchema} from "./export-snapshot";

export const exportRunSchema=z.object({
  id:z.string().uuid(),count:z.number().int().nonnegative().max(150000),
  amount_column:z.string().nullable(),amount_total:z.string().nullable()
});
type Run=z.infer<typeof exportRunSchema>;
type Row=z.infer<typeof exportRowsSchema>[number];
type Transport={
  read:(after:number,signal:AbortSignal)=>Promise<unknown>;
  release:()=>Promise<void>;
};

export function reportExportStream(run:Run, transport:Transport, numeric:readonly string[],
  filename:string, requestSignal:AbortSignal) {
  const abort=new AbortController();
  let offset=0,previous="",total=new Decimal(0),released:Promise<void>|undefined;
  const release=()=>released??=(async()=>{
    requestSignal.removeEventListener("abort",onAbort);
    await transport.release().catch(()=>{ /* expiry handles failed cleanup */ });
  })();
  const onAbort=()=>{abort.abort();void release();};
  if(requestSignal.aborted)onAbort();
  else requestSignal.addEventListener("abort",onAbort,{once:true});
  const encoder=new TextEncoder();
  const body=new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        if(abort.signal.aborted)throw new Error("Exportación cancelada");
        const rows=exportRowsSchema.parse(await transport.read(offset,abort.signal));
        if(!rows.length&&offset<run.count)throw new Error("Exportación incompleta");
        if(offset+rows.length>run.count)throw new Error("Exportación excede el corte");
        for(const row of rows) {
          const id=String(row.id??"");
          if(!id||id<=previous)throw new Error("Identificadores fuera de orden");
          previous=id;
          if(run.amount_column)total=total.plus(String(row[run.amount_column]??"0"));
        }
        const csv=analyticsCsv(rows as Row[],numeric);
        if(rows.length)controller.enqueue(encoder.encode(offset===0?"\uFEFF"+csv:"\r\n"+csv.slice(csv.indexOf("\r\n")+2)));
        offset+=rows.length;
        if(offset===run.count) {
          if(run.amount_total!==null&&!total.eq(run.amount_total))throw new Error("Importe no conciliado");
          await release();
          controller.close();
        }
      } catch(error) {
        abort.abort();
        await release();
        controller.error(error);
      }
    },
    async cancel() {
      abort.abort();
      await release();
    }
  });
  return new Response(body,{headers:{
    "Content-Type":"text/csv; charset=utf-8","Cache-Control":"private, no-store",
    "X-Content-Type-Options":"nosniff","Content-Disposition":'attachment; filename="'+filename+'.csv"'
  }});
}
