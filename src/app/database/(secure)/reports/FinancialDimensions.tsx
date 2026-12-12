import Decimal from "decimal.js";
import {previousPeriod} from "@/lib/finance/commercial";
import { flowSeriesSchema } from "@/lib/finance/flow-series";
import { CommercialChart } from "../analytics/CommercialChart";
import Link from "next/link";
import { z } from "zod";
import { formatMx } from "@/lib/finance/database-report";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";

const shape=z.object({
  methods:z.array(z.object({method:z.string(),net:z.string()})),
  expenses:z.array(z.object({category:z.string(),amount:z.string()})),
});
const paymentLabels:Record<string,string>={cash:"Efectivo",card:"Tarjeta",transfer:"Transferencia"};
export async function FinancialDimensions({identity,from,to,grain}:{
  identity:Awaited<ReturnType<typeof requireDatabaseIdentity>>;from:string;to:string;grain:"day"|"month"|"year";
}) {
  const prior=previousPeriod(from,to);
  const [result,flow,priorFlow]=await Promise.all([
    identity.supabase.rpc("rpc_financial_dimensions",{p_from:from,p_to:to}),
    identity.supabase.rpc("rpc_financial_flow_series",{p_from:from,p_to:to,p_grain:grain}),
    prior?identity.supabase.rpc("rpc_financial_flow_series",{p_from:prior.from,p_to:prior.to,p_grain:grain}):null,
  ]);
  const detailed=flowSeriesSchema.safeParse(flow.data);
  const timeline=!flow.error&&detailed.success?detailed.data:null;
  const priorParsed=flowSeriesSchema.safeParse(priorFlow?.data);
  const comparison=prior&&priorParsed.success&&timeline?[
    {bucket:prior.from+" a "+prior.to,series:priorParsed.data.series},
    {bucket:from+" a "+to,series:timeline.series},
  ].map(({bucket,series})=>{
    const sum=(key:"inflow"|"outflow"|"net")=>series.reduce((total,row)=>total.plus(row[key]),new Decimal(0)).toFixed(2);
    return {bucket,gross:sum("inflow"),net:sum("outflow"),balance:sum("net")};
  }):[];
  const parsed=shape.safeParse(result.data);
  if(result.error||!parsed.success)return <p role="alert">Desglose financiero no disponible.</p>;
  const sections=[
    {title:"Flujo neto por método de pago",rows:parsed.data.methods.map(row=>[paymentLabels[row.method]??row.method,row.net])},
    {title:"Gastos operativos por categoría",rows:parsed.data.expenses.map(row=>[row.category,row.amount])},
  ];
  return <div className="space-y-4">
  <Link className="underline" href={{pathname:"/database/reports/supplier-insights",query:{from,to}}}>Ver Insights de costos de proveedores</Link>
  {timeline?<section className="overflow-x-auto rounded-xl border bg-white p-4">
    <h2 className="font-bold">Entradas, salidas y saldo por método</h2>
    <a className="underline print:hidden" href={`/database/reports/flow-export?from=${from}&to=${to}&grain=${grain}`}>Descargar flujo financiero CSV</a>
    <table className="w-full text-left"><thead><tr>{["Método","Entradas","Salidas","Neto"].map(label=><th key={label} scope="col">{label}</th>)}</tr></thead>
    <tbody>{timeline.methods.map(row=><tr key={row.method}><th scope="row">{paymentLabels[row.method]??row.method}</th><td>{formatMx(row.inflow)}</td><td>{formatMx(row.outflow)}</td><td>{formatMx(row.net)}</td></tr>)}</tbody></table>
    <h3 className="mt-4 font-semibold">Evolución financiera ({grain==="day"?"día":grain==="month"?"mes":"año"})</h3>
    {timeline.series.length>0&&<CommercialChart series={timeline.series.map(row=>({bucket:row.bucket,net:row.net,gross:row.inflow}))} labels={["Flujo neto","Entradas"]}/>}
    <table className="w-full text-left"><thead><tr>{["Periodo","Entradas","Salidas","Neto","Capital aportado","Capital retirado"].map(label=><th key={label} scope="col">{label}</th>)}</tr></thead>
    <tbody>{timeline.series.map(row=><tr key={row.bucket}><th scope="row">{row.bucket}</th>{[row.inflow,row.outflow,row.net,row.capital_in,row.capital_out].map((value,i)=><td key={i}>{formatMx(value)}</td>)}</tr>)}</tbody></table>
    <h3 className="mt-4 font-semibold">Comparación con el periodo anterior equivalente</h3>
    {comparison.length>0?<><CommercialChart series={comparison} labels={["Salidas","Entradas"]}/>
      <ul>{comparison.map(period=><li key={period.bucket}>{period.bucket}: saldo {formatMx(period.balance)}</li>)}</ul>
    </>:<p>Comparación no disponible para este rango.</p>}
    {timeline.cash_checks.deviations>=2&&<p className="mt-4 rounded border p-3"><strong>Insight · diferencias recurrentes de caja.</strong> {timeline.cash_checks.deviations} cierres con diferencia, del {from} al {to}. Impacto absoluto {formatMx(timeline.cash_checks.absolute_gap)} (suma de |conteo − esperado| de cortes cerrados). Prioridad alta. Revisar conciliaciones y comprobantes de los cierres. <a className="underline print:hidden" href={"/database/reports/summary-export?"+new URLSearchParams({kind:"cash-insights",from,to})}>Descargar alerta de caja CSV</a></p>}
  </section>:<p role="alert">Serie financiera no disponible para este rango y agrupación.</p>}
  <div className="grid gap-4 md:grid-cols-2">{sections.map(section=><section key={section.title} className="rounded-xl border bg-white p-4">
    <h2 className="font-bold">{section.title}</h2>
    <p className="text-sm">{from} a {to} · MXN</p>
    {section.rows.length?<table className="w-full text-left text-sm"><thead><tr><th scope="col">Concepto</th><th scope="col">Importe</th></tr></thead>
    <tbody>{section.rows.map(([label,value])=><tr key={label} className="border-t"><th scope="row" className="py-2">{label}</th><td>{formatMx(value)}</td></tr>)}</tbody></table>:<p>Sin movimientos en el periodo.</p>}
  </section>)}</div></div>;
}
