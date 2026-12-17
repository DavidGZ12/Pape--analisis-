import {MonthlyGoals} from "./MonthlyGoals";
import {financialPlan,planningSupplements} from "@/lib/finance/planning";
import {formatMx} from "@/lib/finance/database-report";
import {requireDatabaseIdentity} from "@/lib/supabase/identity";

export const dynamic="force-dynamic";
const inputs=[
  ["sales","Ventas mensuales base"],
  ["variable","Costos variables mensuales"],
  ["fixed","Costos fijos mensuales"],
  ["target","Meta mensual de utilidad"],
  ["goalSales","Objetivo mensual de ventas"],
] as const;

export default async function PlanningPage({searchParams}:{
  searchParams:Promise<Record<string,string|string[]|undefined>>;
}) {
  const identity=await requireDatabaseIdentity();
  if(identity.role==="seller") return <p role="alert">Consulta reservada a administración.</p>;
  const params=await searchParams;
  const plan=financialPlan(params);
  const month=typeof params.month==="string"&&/^(20\d{2}|2100)-(0[1-9]|1[0-2])$/.test(params.month)
    ?params.month:new Intl.DateTimeFormat("en-CA",{timeZone:"America/Mexico_City"}).format(new Date()).slice(0,7);
  const exportQuery=new URLSearchParams({kind:"projection",month});
  for(const [key] of [...inputs,...planningSupplements]){
    if(typeof params[key]==="string") exportQuery.set(key,params[key]);
  }
  const currency=(amount:string|null)=>amount===null?"Información insuficiente":formatMx(amount);
  return <div className="space-y-5">
    <h1 className="font-display text-3xl font-bold">Planeación financiera</h1>
    <MonthlyGoals identity={identity} month={month} status={typeof params.goal==="string"?params.goal:undefined}/>
    <p>Simulación mensual en MXN. Modifica volumen, precio o costo variable para comparar escenarios. Los costos fijos permanecen constantes. La recuperación usa el flujo neto atribuible que ingreses.</p>
    <form method="get" className="grid gap-4 rounded-xl border bg-white p-4 sm:grid-cols-2">
      <input type="hidden" name="month" value={month}/>
      {inputs.map(([name,label])=><label key={name}>{label}
        <input className="mt-1 block w-full rounded border p-2" name={name} type="number" min="0" step=".01" max="999999999999.99" required defaultValue={typeof params[name]==="string"?params[name]:undefined}/>
      </label>)}
      {planningSupplements.map(([name,label,fallback])=><label key={name}>{label}
        <input className="mt-1 block w-full rounded border p-2" name={name} type="number" step=".01"
          min={name==="investment"||name==="cashFlow"?0:-100} max={name==="investment"||name==="cashFlow"?999999999999.99:999}
          defaultValue={typeof params[name]==="string"?params[name]:fallback}/>
      </label>)}
      <button className="rounded bg-[#247A57] px-4 py-2 font-semibold text-white">Calcular escenarios</button>
    </form>
    {plan ? <section aria-label="Resultados estimados" className="space-y-3">
      <a className="underline" href={`/database/planning/export?${exportQuery}`}>Descargar proyecciones CSV</a>
      <p>Margen de contribución estimado <strong>{plan.marginPercent}%</strong></p>
      <p>Punto de equilibrio mensual <strong>{currency(plan.breakEven)}</strong></p>
      <p>Ventas para lograr la meta de utilidad <strong>{currency(plan.salesNeeded)}</strong></p>
      <p>Recuperación estimada <strong>{plan.recoveryMonths===null?"Información insuficiente":plan.recoveryMonths+" meses"}</strong></p>
      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full text-left [&_td]:p-3 [&_th]:p-3">
          <thead><tr>{["Escenario","Ventas","Costos y gastos","Utilidad","Avance de meta"].map(label=><th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{plan.projected.map(row=><tr key={row.label} className="border-t">
            <th scope="row">{row.label}</th><td>{currency(row.revenue)}</td><td>{currency(row.cost)}</td><td>{currency(row.profit)}</td><td>{row.goalPercent===null?"—":row.goalPercent+"%"}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </section> : <p role="status">Información insuficiente. Ingresa ventas positivas y los costos fijos y variables, así como tus metas.</p>}
  </div>;
}
