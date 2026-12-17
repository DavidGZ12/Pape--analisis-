import {z} from "zod";
import {flowSeriesSchema} from "@/lib/finance/flow-series";
import { NextRequest } from "next/server";
import { analyticsCsv } from "@/lib/finance/analytics-csv";
import { previousPeriod } from "@/lib/finance/commercial";
import { parseFinancialSummary,parseIncomeBreakdown } from "@/lib/finance/database-report";
import { financialSummaryRows,financialVariationFindings } from "@/lib/finance/report-exports";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";

export async function GET(request:NextRequest) {
  const identity=await requireDatabaseIdentity();
  if(identity.role==="seller")return new Response("Consulta reservada a administración.",{status:403});
  const active=await identity.supabase.rpc("is_active_business_account");
  if(active.error||active.data!==true)return new Response("Cuenta no habilitada.",{status:403});
  const params=request.nextUrl.searchParams;
  const from=params.get("from")??"",to=params.get("to")??"",kind=params.get("kind");
  const previous=previousPeriod(from,to);
  if(!previous||!(kind==="income"||kind==="summary"||kind==="insights"||kind==="cash-insights"))return new Response("Filtros inválidos.",{status:400});
  const range={p_from:from,p_to:to};
  let csv:string;
  let filename:string;
  if(kind==="cash-insights"){
    const result=await identity.supabase.rpc("rpc_financial_flow_series",{...range,p_grain:"month"});
    const parsed=flowSeriesSchema.safeParse(result.data);
    if(result.error||!parsed.success)return new Response("Cierres no disponibles.",{status:422});
    const cash=parsed.data.cash_checks;
    csv=cash.deviations>=2?analyticsCsv([{
      desde:from,hasta:to,titulo:"Diferencias recurrentes de caja",cierres_con_diferencia:cash.deviations,
      impacto_mxn:cash.absolute_gap,formula:"Suma de |conteo menos efectivo esperado| de cortes cerrados",
      prioridad:"Alta",fuente:"Cortes de caja",accion:"Revisar conciliaciones y comprobantes de los cierres.",
    }],["cierres_con_diferencia","impacto_mxn"]):"";
    filename="insights-caja";
  }else if(kind==="income"){
    const result=await identity.supabase.rpc("rpc_income_breakdown",range);
    const breakdown=parseIncomeBreakdown(result.data);
    if(result.error||!breakdown.success)return new Response("Ingresos no disponibles.",{status:422});
    csv=analyticsCsv(breakdown.data.map(x=>({desde:from,hasta:to,origen:x.income_type,categoria:x.category,
      bruto:x.gross_amount,cancelaciones:x.cancellation_amount,devoluciones:x.refund_amount,neto:x.net_amount})),
      ["bruto","cancelaciones","devoluciones","neto"]);
    filename="ingresos-por-origen";
  }else{
    const isComparison=kind==="insights";
    const result=await identity.supabase.rpc(isComparison?"rpc_financial_export_comparison":"rpc_financial_summary",range);
    const comparison=z.object({current:z.unknown(),prior:z.unknown()}).safeParse(result.data);
    const summary=parseFinancialSummary(isComparison&&comparison.success?comparison.data.current:result.data);
    if(result.error||!summary.success)return new Response("Resumen no disponible.",{status:422});
    if(kind==="summary"){
      csv=analyticsCsv(financialSummaryRows(summary.data),["importe"]);
      filename="resumen-financiero";
    }else{
      const baseline=parseFinancialSummary(comparison.success?comparison.data.prior:null);
      csv=analyticsCsv(financialVariationFindings(summary.data,baseline.success?baseline.data:null).map(x=>({
        desde:from,hasta:to,titulo:x.title,evidencia:x.evidence,formula:x.rule,
        fuente:"Resumen financiero Supabase",prioridad:"Media",impacto_mxn:x.impact,accion:x.action,
      })),["impacto_mxn"]);
      filename="insights-financieros";
    }
  }
  if(!csv)return new Response("Sin registros para los filtros elegidos.",{status:404});
  return new Response("\uFEFF"+csv,{headers:{
    "Content-Type":"text/csv; charset=utf-8","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff",
    "Content-Disposition":'attachment; filename="'+filename+'.csv"',
  }});
}
