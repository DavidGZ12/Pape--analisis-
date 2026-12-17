import { NextRequest } from "next/server";
import { z } from "zod";
import {exportRunSchema,reportExportStream} from "@/lib/finance/report-export-stream";
import { parseLedgerFilters } from "@/lib/supabase/ledger-filters";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";

const moduleSchema=z.enum(["inventory","purchases","sales","income","expenses","investments","capital","cash","purchase-lines","sale-lines","refund-lines","cancellations"]);
const numeric=["amount","original_amount","subtotal","total","stock","min_stock","sale_price","opening_amount","expected_amount","counted_amount","quantity","unit_price","unit_cost","discount","line_total","refund_amount","original_total","prior_refunds","cancellation_amount"];
export async function GET(request:NextRequest) {
  const identity=await requireDatabaseIdentity();
  if(identity.role==="seller")return new Response("Consulta reservada a administración.",{status:403});
  const active=await identity.supabase.rpc("is_active_business_account");
  if(active.error||active.data!==true)return new Response("Cuenta no habilitada.",{status:403});
  const params=request.nextUrl.searchParams;
  const parsed=moduleSchema.safeParse(params.get("module"));
  if(!parsed.success)return new Response("Módulo inválido.",{status:400});
  const moduleName=parsed.data;
  const raw=Object.fromEntries(params);
  const filters=parseLedgerFilters(raw);
  if((raw.from&&!filters.from)||(raw.to&&!filters.to)||(raw.method&&!filters.method))
    return new Response("Rango o método inválido.",{status:400});
  const result=await identity.supabase.rpc("rpc_create_report_export",{
    p_module:moduleName,p_from:filters.from||null,p_to:filters.to||null,
    p_method:filters.method||null,p_category:filters.category||null,p_query:filters.q||null,
  });
  const run=exportRunSchema.safeParse(result.data);
  if(result.error||!run.success)return new Response("Exportación no disponible.",{status:result.error?.code==="54000"?429:502});
  const release=async()=>{
    const response=await identity.supabase.rpc("rpc_release_report_export",{p_run:run.data.id});
    if(response.error)throw new Error("No se pudo liberar el corte.");
  };
  if(request.signal.aborted){await release().catch(()=>{});return new Response("Cancelada.",{status:499});}
  if(!run.data.count){await release().catch(()=>{});return new Response("Sin registros para los filtros elegidos.",{status:404});}
  return reportExportStream(run.data,{
    async read(after,signal) {
      const page=await identity.supabase.rpc("rpc_read_report_export",{p_run:run.data.id,p_after:after,p_limit:500}).abortSignal(signal);
      if(page.error)throw new Error("No se pudo recuperar el corte.");
      return page.data;
    },
    release
  },numeric,moduleName,request.signal);
}
