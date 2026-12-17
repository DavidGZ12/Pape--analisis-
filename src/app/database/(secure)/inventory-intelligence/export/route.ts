import {NextRequest} from "next/server";
import {z} from "zod";
import {exportRowsSchema,snapshotCsv} from "@/lib/finance/export-snapshot";
import {previousPeriod} from "@/lib/finance/commercial";
import {requireDatabaseIdentity} from "@/lib/supabase/identity";

const payload=z.object({rows:exportRowsSchema});
const history=z.object({days:exportRowsSchema});
const query=z.object({
  kind:z.enum(["abc","insights","history","movements"]),from:z.string(),to:z.string(),
  metric:z.enum(["units","revenue","profit"]).default("units"),
  a:z.string().regex(/^\d{1,3}(\.\d{1,2})?$/).default("80"),
  b:z.string().regex(/^\d{1,3}(\.\d{1,2})?$/).default("95"),
  margin:z.string().regex(/^\d{1,3}(\.\d{1,2})?$/).default("15"),
  product:z.string().uuid().optional(),
});
const numeric=["stock","units","net_units","unit_cost","cost","price","quantity","loss_value","value",
 "revenue","profit","contribution","margin_pct","pareto_pct","coverage_days","value_at_cost",
 "potential_sales","potential_profit","immobilized","replenishment","impact_mxn","priority"];

export async function GET(request:NextRequest) {
  const identity=await requireDatabaseIdentity();
  if(identity.role==="seller")return new Response("Consulta reservada a administración.",{status:403});
  const active=await identity.supabase.rpc("is_active_business_account");
  if(active.error||active.data!==true)return new Response("Cuenta no habilitada.",{status:403});
  const q=query.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if(!q.success||!previousPeriod(q.data.from,q.data.to)||Number(q.data.margin)>100)
    return new Response("Filtros inválidos.",{status:400});
  const {kind,from,to,metric,a,b,margin,product}=q.data;
  if((kind==="history"||kind==="movements")&&!product)return new Response("Producto obligatorio.",{status:400});
  const args={p_from:from,p_to:to};
  const result=kind==="history"?await identity.supabase.rpc("rpc_inventory_valuation",{...args,p_product:product})
    :kind==="movements"?await identity.supabase.rpc("rpc_inventory_movements",{...args,p_product:product,p_page:0})
    :kind==="insights"?await identity.supabase.rpc("rpc_inventory_findings",{...args,p_margin:margin,p_page:1,p_size:0})
    :await identity.supabase.rpc("rpc_inventory_export_batch",{...args,p_a:a,p_b:b,p_metric:metric,p_page:1,p_size:0});
  const rows=kind==="history"?history.transform(data=>data.days).safeParse(result.data)
    :payload.transform(data=>data.rows).safeParse(result.data);
  if(result.error||!rows.success)return new Response("No se pudo preparar la exportación.",{status:422});
  return snapshotCsv(rows.data.map(row=>({
    ...row,...(kind==="insights"?{fuente:"Supabase · catálogo, ventas, movimientos y abastecimiento"}:{}),
    desde:from,hasta:to,criterio:kind==="abc"?metric:"",
  })),numeric,"inventario-"+kind);
}
