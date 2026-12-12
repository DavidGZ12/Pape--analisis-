import Decimal from "decimal.js";
import { randomUUID } from "node:crypto";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";
import { formatMx,parseFinancialSummary } from "@/lib/finance/database-report";
import { saveGoal } from "./goal-actions";

export async function MonthlyGoals({identity,month,status}:{
  identity:Awaited<ReturnType<typeof requireDatabaseIdentity>>;
  month:string;status:string|undefined;
}) {
  const today = new Intl.DateTimeFormat("en-CA",{timeZone:"America/Mexico_City"}).format(new Date());
  const first = month+"-01";
  const last = new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),0)).toISOString().slice(0,10);
  const [history,actual]=await Promise.all([
    identity.supabase.from("monthly_goal_history")
      .select("id,sales_goal,profit_goal,margin_goal,reason,recorded_by,recorded_at")
      .eq("month",first).order("id",{ascending:false}).limit(20),
    first<=today?identity.supabase.rpc("rpc_financial_summary",{p_from:first,p_to:last<today?last:today}):null,
  ]);
  const current=history.data?.[0];
  const parsed=parseFinancialSummary(actual?.data);
  const real=parsed.success&&!actual?.error?parsed.data:null;
  const monetary=(value:string|number|null|undefined)=>value==null?"—":formatMx(value);
  const percent=(value:string|number|null|undefined)=>value==null?"—":value+"%";
  const advance=(actual:string|number|null|undefined,target:string|number|null|undefined)=>{
    if(actual==null||target==null||new Decimal(target).lte(0))return "—";
    return new Decimal(actual).div(target).mul(100).toFixed(2)+"%";
  };
  const delta=(actual:string|number|null|undefined,target:string|number|null|undefined,margin=false)=>{
    if(actual==null||target==null)return "—";
    const amount=new Decimal(actual).minus(target).toFixed(2);
    return margin?amount+" pp":formatMx(amount);
  };
  const checks=[
    {label:"Ventas netas",target:current?.sales_goal,actual:real?.net_sales,unit:"MXN"},
    {label:"Utilidad administrativa",target:current?.profit_goal,actual:real?.net_administrative_profit,unit:"MXN"},
    {label:"Margen neto",target:current?.margin_goal,actual:real?.net_margin_percent,unit:"puntos porcentuales"},
  ];
  const missed=last<today?checks.flatMap(item=>{
    if(item.target==null||item.actual==null)return [];
    const difference=new Decimal(item.target).minus(item.actual);
    return difference.gt(0)?[{...item,difference:difference.toFixed(2)}]:[];
  }):[];
  return <section className="space-y-4 rounded-xl border bg-white p-5">
    <h2 className="text-xl font-bold">Metas mensuales</h2>
    <form method="get" className="flex flex-wrap items-end gap-3">
      <label>Mes de seguimiento<input className="block rounded border p-2" name="month" type="month" defaultValue={month} required/></label>
      <button className="rounded border px-4 py-2">Consultar mes</button>
    </form>
    {history.error?<p role="alert">No se pudo consultar el historial de metas.</p>:<>
      <p>Resultados de Supabase para {month}{real?" hasta "+real.to_date:" · sin resultados disponibles"}.</p>
      <table className="w-full text-left text-sm">
        <thead><tr><th scope="col">Indicador</th><th scope="col">Meta vigente</th><th scope="col">Resultado real</th><th scope="col">Avance</th><th scope="col">Resultado − meta</th></tr></thead>
        <tbody>
          <tr><th scope="row">Ventas netas</th><td>{monetary(current?.sales_goal)}</td><td>{monetary(real?.net_sales)}</td><td>{advance(real?.net_sales,current?.sales_goal)}</td><td>{delta(real?.net_sales,current?.sales_goal)}</td></tr>
          <tr><th scope="row">Utilidad administrativa</th><td>{monetary(current?.profit_goal)}</td><td>{monetary(real?.net_administrative_profit)}</td><td>{advance(real?.net_administrative_profit,current?.profit_goal)}</td><td>{delta(real?.net_administrative_profit,current?.profit_goal)}</td></tr>
          <tr><th scope="row">Margen neto</th><td>{percent(current?.margin_goal)}</td><td>{percent(real?.net_margin_percent)}</td><td>{advance(real?.net_margin_percent,current?.margin_goal)}</td><td>{delta(real?.net_margin_percent,current?.margin_goal,true)}</td></tr>
        </tbody>
      </table>
      {missed.length>0&&<section className="rounded border p-3">
        <h3 className="font-semibold">Leon Bauer Insights · metas del mes cerrado</h3>
        <p className="text-sm">Periodo {month}. Fuente: resumen financiero de Supabase y última revisión de metas.</p>
        <ul>{missed.map(item=><li key={item.label}>
          {item.label}: brecha de {item.difference} {item.unit} (meta menos resultado real). Prioridad media. Revisar las causas antes de ajustar la meta.
        </li>)}</ul>
      </section>}
      <form action={saveGoal} className="grid gap-3 sm:grid-cols-2">
        <input type="hidden" name="month" value={month}/>
        <input type="hidden" name="requestKey" value={randomUUID()}/>
        {([["sales","Meta de ventas MXN",current?.sales_goal],["profit","Meta de utilidad MXN",current?.profit_goal],["margin","Meta de margen %",current?.margin_goal]] as const).map(([name,label,value])=><label key={name}>{label}<input className="block w-full rounded border p-2" name={name} type="number" min="0" max={name==="margin"?100:999999999999.99} step=".01" required defaultValue={value}/></label>)}
        <label>Motivo del cambio<input className="block w-full rounded border p-2" name="reason" maxLength={200} required/></label>
        <button className="rounded bg-[#247A57] px-4 py-2 font-semibold text-white">Guardar metas del mes</button>
      </form>
      {status==="saved"&&<p role="status">Metas guardadas.</p>}
      {(status==="error"||status==="invalid")&&<p role="alert">No se guardaron las metas. Revisa los valores e inténtalo de nuevo.</p>}
      {Boolean(history.data?.length)&&<a className="underline" href={`/database/planning/export?kind=goals&month=${month}`}>Descargar historial de metas CSV</a>}
      <h3 className="font-semibold">Últimos 20 cambios del mes</h3>
      <ol className="space-y-2">{history.data?.map(entry=><li key={entry.id} className="border-t py-2">
        {new Intl.DateTimeFormat("es-MX",{timeZone:"America/Mexico_City",dateStyle:"short",timeStyle:"short"}).format(new Date(entry.recorded_at))}
        {" · "}{entry.reason}{" · "}{monetary(entry.sales_goal)}{" ventas · "}{monetary(entry.profit_goal)}{" utilidad · "}{percent(entry.margin_goal)}
        <p className="text-xs">Responsable {entry.recorded_by}</p>
      </li>)}</ol>
    </>}
  </section>;
}
