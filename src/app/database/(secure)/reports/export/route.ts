import { NextRequest } from "next/server";
import { z } from "zod";
import {exportRowsSchema,snapshotCsv} from "@/lib/finance/export-snapshot";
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
  const result=await identity.supabase.rpc("rpc_report_export",{
    p_module:moduleName,p_from:filters.from||null,p_to:filters.to||null,
    p_method:filters.method||null,p_category:filters.category||null,p_query:filters.q||null,
  }).abortSignal(request.signal);
  const rows=exportRowsSchema.safeParse(result.data);
  if(result.error||!rows.success)return new Response("Exportación no disponible.",{status:502});
  return snapshotCsv(rows.data,numeric,moduleName);
}
