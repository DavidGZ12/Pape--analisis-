import {exportRowsSchema,snapshotCsv} from "@/lib/finance/export-snapshot";
import { NextRequest } from "next/server";
import { z } from "zod";
import { analyticsCsv } from "@/lib/finance/analytics-csv";
import { changePercent, commercialSchema, previousPeriod } from "@/lib/finance/commercial";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";

const moduleSchema=z.enum(["indicators","series","rankings","services","categories","products"]);
const filenames={
  indicators:"indicadores-comerciales",series:"serie-comercial",rankings:"rankings-comerciales",
  services:"rentabilidad-servicios",categories:"rentabilidad-categorias",products:"rentabilidad-productos",
};
const numeric=["valor","ventas_brutas","ventas_netas","netas_acumuladas","posicion","unidades",
  "ingreso_neto","costo_directo","utilidad","margen_pct","eventos_sin_costo"];

export async function GET(request:NextRequest) {
  const identity=await requireDatabaseIdentity();
  if(identity.role==="seller")return new Response("Consulta reservada a administración.",{status:403});
  const active=await identity.supabase.rpc("is_active_business_account");
  if(active.error||active.data!==true)return new Response("Cuenta no habilitada.",{status:403});
  const params=request.nextUrl.searchParams;
  const kind=moduleSchema.safeParse(params.get("module"));
  const from=params.get("from")??"",to=params.get("to")??"";
  const previous=previousPeriod(from,to);
  if(!kind.success||!previous)return new Response("Filtros inválidos.",{status:400});
  const filters={
    p_grain:params.get("grain")||"day",p_sku:params.get("sku")||null,p_kind:params.get("kind")||null,
    p_payment:params.get("payment")||null,p_category:params.get("category")||null,p_supplier:params.get("supplier")||null,
    p_seller:params.get("seller")||null,p_product:params.get("product")||null,p_status:params.get("status")||null,
  };
  if(kind.data==="products"){
    const result=await identity.supabase.rpc("rpc_product_profit_export",{p_from:from,p_to:to,...filters});
    const parsed=exportRowsSchema.safeParse(result.data);
    if(result.error||!parsed.success)return new Response("Rentabilidad no disponible para los filtros.",{status:422});
    const metadata={
      desde:from,hasta:to,moneda:"MXN",zona:"America/Mexico_City",agrupacion:filters.p_grain,
      sku_filtrado:filters.p_sku,tipo_filtrado:filters.p_kind,pago_filtrado:filters.p_payment,
      categoria_filtrada:filters.p_category,proveedor_filtrado:filters.p_supplier,
      vendedor_filtrado:filters.p_seller,producto_filtrado:filters.p_product,estado_filtrado:filters.p_status,
    };
    return snapshotCsv(parsed.data.map(row=>({...metadata,
      producto_id:row.product_id,sku:row.sku,producto:row.label,categoria:row.category,unidades:row.units,
      ingreso_neto:row.revenue,costo_directo:row.cost,utilidad:row.profit,margen_pct:row.margin,
    })),numeric,filenames.products);
  }
  const isComparison=kind.data==="indicators";
  const result=await identity.supabase.rpc(isComparison?"rpc_commercial_export_comparison":"rpc_commercial_analytics_v5",
    {p_from:from,p_to:to,...filters});
  const comparison=z.object({current:z.unknown(),prior:z.unknown()}).safeParse(result.data);
  const parsed=commercialSchema.safeParse(isComparison&&comparison.success?comparison.data.current:result.data);
  if(result.error||!parsed.success)return new Response("Analítica no disponible para los filtros.",{status:422});
  const data=parsed.data;
  const metadata={
    desde:from,hasta:to,moneda:"MXN",zona:data.timezone,agrupacion:data.grain,
    sku_filtrado:filters.p_sku,tipo_filtrado:filters.p_kind,pago_filtrado:filters.p_payment,
    categoria_filtrada:filters.p_category,proveedor_filtrado:filters.p_supplier,
    vendedor_filtrado:filters.p_seller,producto_filtrado:filters.p_product,estado_filtrado:filters.p_status,
  };
  let rows:Record<string,string|number|null>[];
  switch(kind.data) {
    case "series":
      rows=data.series.map(x=>({...metadata,intervalo:x.bucket,ventas_brutas:x.gross,ventas_netas:x.net,netas_acumuladas:x.cumulative??null}));
      break;
    case "rankings": {
      const rankings=[["Top 20 por ingresos",data.top_revenue],["Top 20 por unidades",data.top_units],
        ["Top 20 por utilidad",data.top_profit],["Menores unidades netas con movimiento",data.least_units]] as const;
      rows=rankings.flatMap(([ranking,items])=>items.map((x,index)=>({...metadata,ranking,posicion:index+1,sku:x.sku,producto:x.label,
        unidades:x.units,ingreso_neto:x.revenue,utilidad:x.profit})));
      break;
    }
    case "services":
      rows=data.service_profitability.map(x=>({...metadata,servicio_id:x.service_id??null,descripcion:x.description,
        ingreso_neto:x.revenue,costo_directo:x.cost,utilidad:x.profit,eventos_sin_costo:x.unknown_events}));
      break;
    case "categories":
      rows=data.categories.map(x=>({...metadata,categoria:x.category,ingreso_neto:x.revenue,utilidad:x.profit??null,margen_pct:x.margin??null}));
      break;
    case "indicators": {
      const priorData=commercialSchema.safeParse(comparison.success?comparison.data.prior:null);
      const change=priorData.success?changePercent(data.net_sales,priorData.data.net_sales):null;
      const indicators=[
        ["Ventas brutas",data.gross_sales],["Ventas netas",data.net_sales],["Mercancía neta",data.merchandise],
        ["Servicios netos",data.services],["Cancelaciones",data.cancellations],["Devoluciones",data.refunds],
        ["Descuentos",data.discounts],["Ventas registradas",data.transactions],["Ticket promedio neto",data.average_ticket],
        ["Costo directo",data.cost],["Utilidad bruta",data.gross_profit],["Variación frente al periodo anterior",change],
      ] as const;
      rows=indicators.map(([indicador,valor])=>({...metadata,indicador,valor}));
      break;
    }
  }
  if(!rows.length)return new Response("Sin registros para los filtros elegidos.",{status:404});
  return new Response("\uFEFF"+analyticsCsv(rows,numeric),{headers:{
    "Content-Type":"text/csv; charset=utf-8","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff",
    "Content-Disposition":'attachment; filename="'+filenames[kind.data]+'.csv"',
  }});
}
