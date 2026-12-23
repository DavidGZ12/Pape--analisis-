import {NextRequest} from "next/server";
import {snapshotCsv} from "@/lib/finance/export-snapshot";
import {previousPeriod} from "@/lib/finance/commercial";
import {supplierFindingsSchema} from "@/lib/finance/supplier-findings";
import {requireDatabaseIdentity} from "@/lib/supabase/identity";

export async function GET(request:NextRequest){
  const identity=await requireDatabaseIdentity();
  if(identity.role==="seller")return new Response("Consulta reservada a administración.",{status:403});
  const params=request.nextUrl.searchParams;
  const from=params.get("from")??"",to=params.get("to")??"";
  if(!previousPeriod(from,to))return new Response("Rango inválido.",{status:400});
  const result=await identity.supabase.rpc("rpc_supplier_cost_insights",{p_from:from,p_to:to,p_page:0});
  const parsed=supplierFindingsSchema.safeParse(result.data);
  if(result.error||!parsed.success)return new Response("Costos no disponibles.",{status:422});
  return snapshotCsv(parsed.data.rows.map(row=>({
    desde:from,hasta:to,sku:row.sku,proveedor:row.supplier,compra_anterior:row.prior_at,ultima_compra:row.observed_at,
    costo_anterior:row.prior_cost,costo_actual:row.latest_cost,incremento_pct:row.increase_pct,impacto_mxn:row.impact,
    fuente:"Partidas de compras recibidas",formula:"Diferencia de costo unitario por unidades recibidas",
    prioridad:"Media",accion:"Consultar precio vigente con el proveedor y comparar cotizaciones.",
  })),["costo_anterior","costo_actual","incremento_pct","impacto_mxn"],"insights-proveedores");
}
