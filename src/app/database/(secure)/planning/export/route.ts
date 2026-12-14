import {parseFinancialSummary} from "@/lib/finance/database-report";
import {missedMonthlyGoals} from "@/lib/finance/goal-findings";
import { z } from "zod";
import {exportRowsSchema,snapshotCsv} from "@/lib/finance/export-snapshot";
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
    const result=await identity.supabase.rpc("rpc_goal_export",{p_month:from,p_findings:true});
    const amount=z.union([z.string(),z.number()]);
    const report=z.object({goals:z.object({sales_goal:amount,profit_goal:amount,margin_goal:amount}).nullable(),actual:z.unknown()}).safeParse(result.data);
    if(result.error||!report.success)return new Response("Seguimiento no disponible.",{status:422});
    const real=parseFinancialSummary(report.data.actual);
    if(!real.success)return new Response("Seguimiento no disponible.",{status:422});
    const goal=report.data.goals;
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
  const result=await identity.supabase.rpc("rpc_goal_export",{p_month:month+"-01",p_findings:false});
  const revisions=exportRowsSchema.safeParse(result.data);
  if(result.error||!revisions.success)return new Response("No se pudo consultar el historial.",{status:502});
  return snapshotCsv(revisions.data.map(row=>({
    mes:month,revision:row.id,ventas_mxn:row.sales_goal,utilidad_mxn:row.profit_goal,
    margen_pct:row.margin_goal,motivo:row.reason,responsable:row.recorded_by,fecha:row.recorded_at,
  })),["revision","ventas_mxn","utilidad_mxn","margen_pct"],"metas-"+month);
}
