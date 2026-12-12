import {parseFinancialSummary} from "@/lib/finance/database-report";
import {missedMonthlyGoals} from "@/lib/finance/goal-findings";
import { NextRequest } from "next/server";
import { analyticsCsv } from "@/lib/finance/analytics-csv";
import { financialPlan } from "@/lib/finance/planning";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";

const monthPattern=/^(20\d{2}|2100)-(0[1-9]|1[0-2])$/;
const headers={
  "Content-Type":"text/csv; charset=utf-8",
  "Cache-Control":"private, no-store",
  "X-Content-Type-Options":"nosniff",
};
export async function GET(request:NextRequest) {
  const identity=await requireDatabaseIdentity();
  if(identity.role==="seller")return new Response("Consulta reservada a administración.",{status:403});
  const active=await identity.supabase.rpc("is_active_business_account");
  if(active.error||active.data!==true)return new Response("Cuenta no habilitada.",{status:403});
  const params=request.nextUrl.searchParams;
  const month=params.get("month")??"";
  if(!monthPattern.test(month))return new Response("Mes inválido.",{status:400});
  if(params.get("kind")==="projection"){
    const plan=financialPlan(Object.fromEntries(params));
    if(!plan)return new Response("Supuestos inválidos.",{status:400});
    const rows=plan.projected.map(row=>({
      mes:month,tipo:"Estimación",escenario:row.label,ventas_mxn:row.revenue,costos_mxn:row.cost,
      utilidad_mxn:row.profit,avance_ventas_pct:row.goalPercent,punto_equilibrio_mxn:plan.breakEven,recuperacion_meses:plan.recoveryMonths,
    }));
    return new Response("\uFEFF"+analyticsCsv(rows,["ventas_mxn","costos_mxn","utilidad_mxn","avance_ventas_pct","punto_equilibrio_mxn","recuperacion_meses"]),{
      headers:{...headers,"Content-Disposition":'attachment; filename="proyecciones-'+month+'.csv"'},
    });
  }
  if(params.get("kind")==="goal-insights"){
    const from=month+"-01";
    const to=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),0)).toISOString().slice(0,10);
    const today=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Mexico_City"}).format(new Date());
    if(to>=today)return new Response("El mes debe estar cerrado.",{status:400});
    const [history,actual]=await Promise.all([
      identity.supabase.from("monthly_goal_history").select("sales_goal,profit_goal,margin_goal")
        .eq("month",from).order("id",{ascending:false}).limit(1),
      identity.supabase.rpc("rpc_financial_summary",{p_from:from,p_to:to}),
    ]);
    const real=parseFinancialSummary(actual.data);
    if(history.error||actual.error||!real.success)return new Response("Seguimiento no disponible.",{status:422});
    const goal=history.data?.[0];
    const rows=goal?missedMonthlyGoals(goal,real.data).map(item=>({
      desde:from,hasta:to,indicador:item.label,meta:item.target,resultado:item.actual??null,
      brecha:item.difference,unidad:item.unit,prioridad:"Media",formula:"Meta menos resultado real",
      fuente:"Resumen financiero y última revisión de metas",accion:"Revisar las causas antes de ajustar la meta.",
    })):[];
    if(!rows.length)return new Response("Sin desviaciones de metas.",{status:404});
    return new Response("\uFEFF"+analyticsCsv(rows,["meta","resultado","brecha"]),{
      headers:{...headers,"Content-Disposition":'attachment; filename="insights-metas-'+month+'.csv"'},
    });
  }
  if(params.get("kind")!=="goals")return new Response("Exportación inválida.",{status:400});
  const {data,error}=await identity.supabase.from("monthly_goal_history")
    .select("id,sales_goal,profit_goal,margin_goal,reason,recorded_by,recorded_at")
    .eq("month",month+"-01").order("id",{ascending:false}).limit(500);
  if(error)return new Response("No se pudo consultar el historial.",{status:502});
  if(!data?.length)return new Response("Sin metas para este mes.",{status:404});
  const encoder=new TextEncoder();
  let batch=data;
  let first=true;
  const body=new ReadableStream<Uint8Array>({
    async pull(controller){
      try {
        if(!first) {
          const cursor=batch[batch.length-1].id;
          const next=await identity.supabase.from("monthly_goal_history")
            .select("id,sales_goal,profit_goal,margin_goal,reason,recorded_by,recorded_at")
            .eq("month",month+"-01").lt("id",cursor).order("id",{ascending:false}).limit(500);
          if(next.error)throw new Error("No se pudo completar la exportación.");
          batch=next.data??[];
          if(!batch.length){controller.close();return}
        }
        const csv=analyticsCsv(batch.map(row=>({
          mes:month,revision:row.id,ventas_mxn:row.sales_goal,utilidad_mxn:row.profit_goal,
          margen_pct:row.margin_goal,motivo:row.reason,responsable:row.recorded_by,fecha:row.recorded_at,
        })),["revision","ventas_mxn","utilidad_mxn","margen_pct"]);
        controller.enqueue(encoder.encode(first?"\uFEFF"+csv:csv.slice(csv.indexOf("\r\n"))));
        first=false;
        if(batch.length<500)controller.close();
      } catch(error){controller.error(error)}
    },
  });
  return new Response(body,{headers:{...headers,"Content-Disposition":'attachment; filename="metas-'+month+'.csv"'}});
}
