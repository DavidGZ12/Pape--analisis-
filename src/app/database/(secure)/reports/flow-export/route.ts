import {NextRequest} from "next/server";
import {analyticsCsv} from "@/lib/finance/analytics-csv";
import {flowSeriesSchema} from "@/lib/finance/flow-series";
import {previousPeriod} from "@/lib/finance/commercial";
import {requireDatabaseIdentity} from "@/lib/supabase/identity";

export async function GET(request:NextRequest) {
  const identity=await requireDatabaseIdentity();
  if(identity.role==="seller")return new Response("Consulta reservada a administración.",{status:403});
  const active=await identity.supabase.rpc("is_active_business_account");
  if(active.error||active.data!==true)return new Response("Cuenta no habilitada.",{status:403});
  const params=request.nextUrl.searchParams;
  const from=params.get("from")??"",to=params.get("to")??"",grain=params.get("grain")??"month";
  if(!previousPeriod(from,to)||!["day","month","year"].includes(grain))
    return new Response("Periodo inválido.",{status:400});
  const result=await identity.supabase.rpc("rpc_financial_flow_series",{p_from:from,p_to:to,p_grain:grain});
  const parsed=flowSeriesSchema.safeParse(result.data);
  if(result.error||!parsed.success)return new Response("Reporte no disponible.",{status:422});
  const rows=[
    ...parsed.data.methods.map(row=>({grupo:"Método",clave:row.method,entrada:row.inflow,salida:row.outflow,neto:row.net,aportaciones:null,retiros:null,desde:from,hasta:to})),
    ...parsed.data.series.map(row=>({grupo:"Periodo",clave:row.bucket,entrada:row.inflow,salida:row.outflow,neto:row.net,aportaciones:row.capital_in,retiros:row.capital_out,desde:from,hasta:to})),
  ];
  if(!rows.length)return new Response("Sin movimientos.",{status:404});
  return new Response("\uFEFF"+analyticsCsv(rows,["entrada","salida","neto","aportaciones","retiros"]),{headers:{
    "Content-Type":"text/csv; charset=utf-8","Cache-Control":"private, no-store",
    "Content-Disposition":'attachment; filename="flujo-financiero.csv"',
  }});
}
