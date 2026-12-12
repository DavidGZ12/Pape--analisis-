import {NextRequest} from "next/server";
import {analyticsCsv} from "@/lib/finance/analytics-csv";
import {previousPeriod} from "@/lib/finance/commercial";
import {supplierFindingsSchema} from "@/lib/finance/supplier-findings";
import {requireDatabaseIdentity} from "@/lib/supabase/identity";

const fileHeaders={
  "Content-Type":"text/csv; charset=utf-8","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff",
  "Content-Disposition":'attachment; filename="insights-proveedores.csv"',
};
export async function GET(request:NextRequest){
  const identity=await requireDatabaseIdentity();
  if(identity.role==="seller")return new Response("Consulta reservada a administración.",{status:403});
  const params=request.nextUrl.searchParams;
  const from=params.get("from")??"",to=params.get("to")??"";
  if(!previousPeriod(from,to))return new Response("Rango inválido.",{status:400});
  async function fetchPage(page:number) {
    const result=await identity.supabase.rpc("rpc_supplier_cost_insights",{p_from:from,p_to:to,p_page:page});
    const parsed=supplierFindingsSchema.safeParse(result.data);
    if(result.error||!parsed.success)return null;
    return parsed.data;
  }
  const initial=await fetchPage(1);
  if(!initial)return new Response("Costos no disponibles.",{status:422});
  if(!initial.rows.length)return new Response("Sin registros para los filtros elegidos.",{status:404});
  let batch=initial;
  let page=1;
  const encode=new TextEncoder();
  return new Response(new ReadableStream<Uint8Array>({
    async pull(controller){
      try{
        if(page>1){
          const next=await fetchPage(page);
          if(!next)throw new Error("No se pudo completar la exportación.");
          batch=next;
        }
        if(batch.rows.length===0){controller.close();return;}
        const csv=analyticsCsv(batch.rows.map(row=>({
          desde:from,hasta:to,sku:row.sku,proveedor:row.supplier,compra_anterior:row.prior_at,ultima_compra:row.observed_at,
          costo_anterior:row.prior_cost,costo_actual:row.latest_cost,incremento_pct:row.increase_pct,impacto_mxn:row.impact,
          fuente:"Partidas de compras recibidas",formula:"Diferencia de costo unitario por unidades recibidas",
          prioridad:"Media",accion:"Consultar precio vigente con el proveedor y comparar cotizaciones.",
        })),["costo_anterior","costo_actual","incremento_pct","impacto_mxn"]);
        controller.enqueue(encode.encode(page===1?"\uFEFF"+csv:csv.slice(csv.indexOf("\r\n"))));
        if(page*50>=batch.total)controller.close();
        page++;
      }catch(error){controller.error(error);}
    },
  }),{headers:fileHeaders});
}
