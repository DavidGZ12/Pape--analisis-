import {NextRequest} from "next/server";
import {z} from "zod";
import {analyticsCsv} from "@/lib/finance/analytics-csv";
import {previousPeriod} from "@/lib/finance/commercial";
import {inventoryInsights} from "@/lib/finance/inventory-insights";
import {requireDatabaseIdentity} from "@/lib/supabase/identity";

const value=z.union([z.string(),z.number(),z.boolean().transform(value=>value ? "Sí" : "No"),z.null()]);
const rowSchema=z.record(z.string(),value);
const inventorySchema=z.object({total:z.number(),rows:z.array(rowSchema)});
const historySchema=z.object({days:z.array(rowSchema)});
const movementsSchema=z.object({has_next:z.boolean(),rows:z.array(rowSchema)});
const signalSchema=z.object({
  sku:z.string(),profit:z.string(),margin_pct:z.string().nullable(),coverage_days:z.string().nullable(),
  immobilized:z.string().nullable(),replenishment:z.string(),
});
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
 "potential_sales","potential_profit","immobilized","replenishment"];
type Row=z.infer<typeof rowSchema>;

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
  async function loadPage(page:number):Promise<{rows:Row[];next:boolean}> {
    if(kind==="history"){
      const result=await identity.supabase.rpc("rpc_inventory_valuation",{...args,p_product:product});
      const data=historySchema.safeParse(result.data);
      if(result.error||!data.success)throw new Error("Valuación no disponible.");
      return {rows:data.data.days,next:false};
    }
    if(kind==="movements"){
      const result=await identity.supabase.rpc("rpc_inventory_movements",{...args,p_product:product,p_page:page});
      const data=movementsSchema.safeParse(result.data);
      if(result.error||!data.success)throw new Error("Movimientos no disponibles.");
      return {rows:data.data.rows,next:data.data.has_next};
    }
    const result=await identity.supabase.rpc("rpc_inventory_export_batch",{...args,p_a:a,p_b:b,p_metric:metric,p_page:page,p_size:500});
    const data=inventorySchema.safeParse(result.data);
    if(result.error||!data.success)throw new Error("Inventario no disponible.");
    const rows=kind==="abc"?data.data.rows:data.data.rows.flatMap(row=>{
      const signal=signalSchema.parse(row);
      return inventoryInsights(signal,margin).map(item=>({
        sku:signal.sku,titulo:item.title,evidencia:item.value,formula:item.formula,prioridad:item.priority,
        fuente:"Movimientos y ventas Supabase",accion:item.action,
      }));
    });
    return {rows,next:page*500<data.data.total};
  }
  let page=1;
  let batch: Awaited<ReturnType<typeof loadPage>>;
  try{batch=await loadPage(page);}catch{return new Response("No se pudo preparar la exportación.",{status:422});}
  let header=true;
  const encoder=new TextEncoder();
  const body=new ReadableStream<Uint8Array>({
    async pull(controller){
      try {
        while(!batch.rows.length&&batch.next)batch=await loadPage(++page);
        if(!batch.rows.length){controller.close();return;}
        const rows=batch.rows.map(row=>({...row,desde:from,hasta:to,criterio:kind==="abc"?metric:""}));
        const csv=analyticsCsv(rows,numeric);
        controller.enqueue(encoder.encode(header?"\uFEFF"+csv:csv.slice(csv.indexOf("\r\n"))));
        header=false;
        if(!batch.next){controller.close();return;}
        batch=await loadPage(++page);
      }catch(error){controller.error(error);}
    },
  });
  return new Response(body,{headers:{
    "Content-Type":"text/csv; charset=utf-8","Cache-Control":"private, no-store",
    "X-Content-Type-Options":"nosniff","Content-Disposition":'attachment; filename="inventario-'+kind+'.csv"',
  }});
}
