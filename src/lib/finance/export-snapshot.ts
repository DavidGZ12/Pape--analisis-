import { z } from "zod";
import { analyticsCsv } from "./analytics-csv";

const cell = z.union([z.string(),z.number(),z.boolean().transform(value=>value?"Sí":"No"),z.null()]);
export const exportRowsSchema = z.array(z.record(z.string(),cell));
type Row = z.infer<typeof exportRowsSchema>[number];

export function snapshotCsv(rows: Row[], numeric: readonly string[], filename: string) {
  if (!rows.length) return new Response("Sin registros para los filtros elegidos.",{status:404});
  let snapshot=rows;
  const encoder = new TextEncoder();
  let offset = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      const csv = analyticsCsv(snapshot.slice(offset,offset+500),numeric);
      controller.enqueue(encoder.encode(offset===0?"\uFEFF"+csv:csv.slice(csv.indexOf("\r\n"))));
      offset += 500;
      if (offset>=snapshot.length) {
        snapshot=[];
        controller.close();
      }
    },
    cancel() {
      snapshot=[];
    }
  });
  return new Response(body,{headers:{
    "Content-Type":"text/csv; charset=utf-8","Cache-Control":"private, no-store",
    "X-Content-Type-Options":"nosniff","Content-Disposition":'attachment; filename="'+filename+'.csv"',
  }});
}
