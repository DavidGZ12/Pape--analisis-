import {reportPeriods} from "@/lib/finance/report-periods";
import Link from "next/link";
import { reorderByDemand } from "@/lib/finance/inventory-reorder";
import { ParetoChart } from "./ParetoChart";
import { z } from "zod";
import { formatMx } from "@/lib/finance/database-report";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";

export const dynamic = "force-dynamic";
const value = z.string().nullable();
const resultSchema = z.object({
  total: z.number().int().nonnegative(),
  rows: z.array(z.object({
    id:z.string(),sku:z.string(),name:z.string(),stock:z.string(),units:z.string(),
    contribution:z.string(),net_units:z.string(),revenue:z.string(),profit:z.string(),margin_pct:value,pareto_pct:value,abc:z.string(),coverage_days:value,value_at_cost:value,
    potential_sales:value,potential_profit:value,immobilized:value,
    low_stock:z.boolean(),replenishment:z.string(),
  })),
});

export default async function InventoryIntelligence({searchParams}:{
  searchParams: Promise<Record<string,string|string[]|undefined>>;
}) {
  const identity = await requireDatabaseIdentity();
  if (identity.role === "seller") return <p role="alert">Consulta reservada a administración.</p>;
  const query = await searchParams;
  const get = (key:string,fallback:string) => typeof query[key]==="string" ? query[key] : fallback;
  const today = new Intl.DateTimeFormat("en-CA",{timeZone:"America/Mexico_City"}).format(new Date());
  const from = get("from",today.slice(0,8)+"01"), to = get("to",today);
  const lead=get("lead",""), safety=get("safety","");
  const days=(Date.parse(to+"T00:00:00Z")-Date.parse(from+"T00:00:00Z"))/86400000+1;
  const marginInput=get("margin","15");
  const margin=/^\d{1,3}(\.\d{1,2})?$/.test(marginInput)&&Number(marginInput)<=100?marginInput:"15";
  const metric = get("metric","units");
  const a = get("a","80"), b = get("b","95");
  const requestedPage = Number(get("page","1"));
  const currentPage = Number.isInteger(requestedPage)&&requestedPage>=1&&requestedPage<=100000 ? requestedPage : 1;
  const result = await identity.supabase.rpc("rpc_inventory_intelligence_v2",{
    p_from:from,p_to:to,p_a:a,p_b:b,p_page:currentPage,p_metric:metric,
  });
  const findingPage=Number(get("findings","1"));
  const findings=await identity.supabase.rpc("rpc_inventory_findings",{
    p_from:from,p_to:to,p_margin:margin,
    p_page:Number.isInteger(findingPage)&&findingPage>0&&findingPage<=100000?findingPage:1,
  });
  const findingSchema=z.object({total:z.number(),rows:z.array(z.object({
    id:z.string(),sku:z.string(),supplier_id:z.string(),supplier:z.string(),rule:z.string(),
    title:z.string(),priority:z.number(),evidence:z.string(),formula:z.string(),
    impact_mxn:z.number().nullable(),action:z.string(),estimated:z.boolean(),
  }))});
  const signals=findingSchema.safeParse(findings.data);
  const parsed = resultSchema.safeParse(result.data);
  const money = (amount:string|null) => amount===null ? "—" : formatMx(amount);
  return <div className="space-y-5">
    <h1 className="font-display text-3xl font-bold">Inteligencia de inventario</h1>
    <nav aria-label="Rangos de inventario" className="flex flex-wrap gap-3 print:hidden">
      {reportPeriods(today).map(([label,start])=><Link className="underline" key={label} href={{query:{...query,from:start,to:today,page:"1"}}}>{label}</Link>)}
    </nav>
    <form className="flex flex-wrap items-end gap-4 rounded-xl border bg-white p-4" method="get">
      <label>Desde<input className="block rounded border p-2" type="date" name="from" defaultValue={from} max={today} required/></label>
      <label>Hasta<input className="block rounded border p-2" type="date" name="to" defaultValue={to} max={today} required/></label>
      <label>Umbral A (%)<input className="block w-24 rounded border p-2" type="number" name="a" defaultValue={a} min="0.01" max="99.99" step=".01" required/></label>
      <label>Umbral B (%)<input className="block w-24 rounded border p-2" type="number" name="b" defaultValue={b} min="0.01" max="100" step=".01" required/></label>
      <label>Criterio ABC<select className="block rounded border p-2" name="metric" defaultValue={metric}>
        <option value="units">Unidades netas</option><option value="revenue">Ingresos netos</option><option value="profit">Utilidad bruta</option>
      </select></label>
      <label>Margen bruto objetivo (%)<input className="block w-24 rounded border p-2" name="margin" type="number" min="0" max="100" step=".01" defaultValue={margin}/></label>
      <label>Plazo supuesto (días)<input className="block w-24 rounded border p-2" name="lead" type="number" min="1" max="365" step="1" defaultValue={lead}/></label>
      <label>Stock de seguridad supuesto<input className="block w-24 rounded border p-2" name="safety" type="number" min="0" max="99999999999.999" step=".001" defaultValue={safety}/></label>
      <button className="rounded bg-[#247A57] px-4 py-2 font-semibold text-white">Aplicar</button>
    </form>
    <p className="text-sm">ABC por contribución neta de cada producto activo, antes de paginar. Las devoluciones y cancelaciones se aplican en su fecha efectiva. Los aportes negativos y cero se muestran fuera del acumulado. Cobertura estimada = stock actual ÷ salidas promedio diarias. Reposición al mínimo = máximo entre cero y stock mínimo menos stock actual. Capital sin movimiento usa costo promedio actual cuando existe. Reposición proyectada usa las salidas brutas promedio, el plazo y el stock de seguridad ingresados.</p>
    {result.error||!parsed.success ? <p role="alert">No se pudo consultar el inventario. Verifica el intervalo de hasta 367 días y que A sea menor que B.</p> : <>
      <div className="flex flex-wrap gap-3 print:hidden">
        <a className="underline" href={`/database/inventory-intelligence/export?${new URLSearchParams({kind:"abc",from,to,metric,a,b})}`}>Descargar ABC, Pareto y valuación CSV</a>
        <a className="underline" href={`/database/inventory-intelligence/export?${new URLSearchParams({kind:"insights",from,to,metric,a,b,margin})}`}>Descargar Insights de inventario CSV</a>
      </div>
      <ParetoChart rows={parsed.data.rows} metric={metric}/>
      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full min-w-[92rem] text-left text-sm print:min-w-0 [&_td]:p-3 [&_th]:p-3 [&_td]:whitespace-nowrap [&_td]:print:whitespace-normal">
          <caption className="p-3 text-left">{parsed.data.total} productos activos · MXN · {from} a {to}</caption>
          <thead><tr>{["Producto","Stock actual","Salidas brutas","Unidades netas","Ingreso neto","Utilidad bruta","Margen %","ABC","Pareto %","Cobertura (días)","Valor a costo","Venta potencial","Utilidad potencial","Capital sin movimiento","Riesgo por mínimo","Reposición al mínimo","Reposición proyectada"].map(label=><th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{parsed.data.rows.map(row=><tr key={row.id} className="border-t">
            <th scope="row"><Link className="underline" href={{pathname:"/database/inventory-intelligence/history",query:{product:row.id,from,to}}}>{row.sku} · {row.name}</Link></th><td>{row.stock}</td><td>{row.units}</td><td>{row.net_units}</td><td>{money(row.revenue)}</td><td>{money(row.profit)}</td><td>{row.margin_pct??"—"}</td><td>{row.abc}</td>
            <td>{row.pareto_pct??"—"}</td><td>{row.coverage_days??"—"}</td><td>{money(row.value_at_cost)}</td>
            <td>{money(row.potential_sales)}</td><td>{money(row.potential_profit)}</td><td>{money(row.immobilized)}</td>
            <td>{row.low_stock?"Stock bajo":"—"}</td><td>{row.replenishment}</td><td>{reorderByDemand(row.units,days,row.stock,lead,safety)??"—"}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {parsed.data.rows.length===0&&<p>Sin productos en esta página.</p>}
      <section className="space-y-3 rounded-xl border bg-white p-4">
        <h2 className="text-lg font-bold">Leon Bauer Insights de inventario</h2>
        <p className="text-sm">{from} a {to} · Fuente: catálogo, ventas, movimientos y abastecimiento en Supabase.</p>
        {findings.error||!signals.success?<p role="alert">No se pudieron consultar las alertas.</p>:<>
          <p>{signals.data.total} alertas en el universo de productos activos.</p>
          <ul className="space-y-2">{signals.data.rows.map(item=>
            <li key={item.id+":"+item.rule+":"+item.supplier_id} className="border-t py-2">
              <h3 className="font-semibold">{item.sku} · {item.title}{item.supplier?" · "+item.supplier:""}</h3>
              <p>{item.evidence} · Prioridad {item.priority===1?"alta":"media"} · {item.estimated?"Estimación":"Observado"}{item.impact_mxn===null?"":" · "+formatMx(item.impact_mxn)}</p>
              <p className="text-sm">{item.formula}. {item.action}</p>
            </li>
          )}</ul>
          <nav aria-label="Paginación de alertas" className="flex gap-4">
            {findingPage>1&&<Link className="print:hidden" href={{query:{from,to,a,b,metric,margin,lead,safety,page:currentPage,findings:findingPage-1}}}>Alertas anteriores</Link>}
            {findingPage*50<signals.data.total&&<Link className="print:hidden" href={{query:{from,to,a,b,metric,margin,lead,safety,page:currentPage,findings:findingPage+1}}}>Siguientes alertas</Link>}
          </nav>
        </>}
      </section>
      <nav aria-label="Paginación de inventario" className="flex gap-4">
        {currentPage>1&&<Link className="print:hidden" href={{query:{from,to,a,b,metric,margin,lead,safety,page:currentPage-1}}}>Anterior</Link>}
        {currentPage*50<parsed.data.total&&<Link className="print:hidden" href={{query:{from,to,a,b,metric,margin,lead,safety,page:currentPage+1}}}>Siguiente</Link>}
      </nav>
    </>}
  </div>;
}
