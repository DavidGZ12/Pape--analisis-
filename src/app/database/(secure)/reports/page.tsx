import { requireDatabaseIdentity } from "@/lib/supabase/identity";
import Decimal from "decimal.js";
import Link from "next/link";
import { FinancialDimensions } from "./FinancialDimensions";
import {analyticsCsv} from "@/lib/finance/analytics-csv";
import { changePercent, previousPeriod } from "@/lib/finance/commercial";
import { parseIncomeBreakdown, formatMx,formatPercent,parseFinancialSummary } from "@/lib/finance/database-report";

export const dynamic="force-dynamic";
type SearchParams=Promise<{from?:string;to?:string;grain?:string}>;
function businessToday(){return new Intl.DateTimeFormat("en-CA",{timeZone:"America/Mexico_City"}).format(new Date())}
function validDate(value:string|undefined,fallback:string){if(!value||!/^\d{4}-\d{2}-\d{2}$/.test(value))return fallback;const d=new Date(value+"T00:00:00Z");return Number.isNaN(d.valueOf())||d.toISOString().slice(0,10)!==value?fallback:value}
export default async function ReportsPage({searchParams}:{searchParams:SearchParams}){
 const identity=await requireDatabaseIdentity();if(identity.role==="seller")return <div role="alert" className="rounded-xl border bg-white p-5">No tienes permiso para consultar reportes financieros.</div>;
 const params=await searchParams;const today=businessToday();const defaultFrom=today.slice(0,7)+"-01";
 const from=validDate(params.from,defaultFrom),to=validDate(params.to,today);
 const grain=params.grain==="day"||params.grain==="year"?params.grain:"month";
 const week=new Date(today+"T00:00:00Z");
 week.setUTCDate(week.getUTCDate()-((week.getUTCDay()+6)%7));
 const quarterMonth=String(1+3*Math.floor((Number(today.slice(5,7))-1)/3)).padStart(2,"0");
 const presets=[["Hoy",today],["Semana",week.toISOString().slice(0,10)],["Mes",defaultFrom],
   ["Trimestre",today.slice(0,4)+"-"+quarterMonth+"-01"],["Año",today.slice(0,4)+"-01"]];
 const range={p_from:from,p_to:to};
 const [{data,error},income,inventory]=await Promise.all([
   identity.supabase.rpc("rpc_financial_summary",range),
   identity.supabase.rpc("rpc_income_breakdown",range),
   identity.supabase.rpc("rpc_executive_inventory",range),
 ]);
 const breakdown=parseIncomeBreakdown(income.data);
 const incomeTotal=(kind:"merchandise"|"service")=>income.error||!breakdown.success?"No disponible":
   formatMx(breakdown.data.reduce((sum,row)=>row.income_type===kind?sum.plus(row.net_amount):sum,new Decimal(0)).toFixed(2));
 const inventoryCount=(key:"low_stock"|"without_movement")=>{
   const value=inventory.data?.[key];
   return !inventory.error&&typeof value==="number"&&Number.isSafeInteger(value)&&value>=0
     ?new Intl.NumberFormat("es-MX").format(value):"No disponible";
 };
 if(error)return <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-red-900">No fue posible calcular el reporte en Supabase. No se mostraron datos demo.</div>;
 const parsed=parseFinancialSummary(data);
 if(!parsed.success)return <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-red-900">La respuesta del reporte no cumple el formato financiero esperado.</div>;
 const r=parsed.data;
 const priorPeriod=previousPeriod(from,to);
 const priorResult=priorPeriod
   ? await identity.supabase.rpc("rpc_financial_summary",{p_from:priorPeriod.from,p_to:priorPeriod.to})
   : null;
 const prior=parseFinancialSummary(priorResult?.data);
 const salesChange=prior.success?changePercent(r.net_sales,prior.data.net_sales):null;
 const expenseChange=prior.success?changePercent(r.operating_expenses,prior.data.operating_expenses):null;
 const profitChange=prior.success&&prior.data.net_administrative_profit!==null&&r.net_administrative_profit!==null
   ?changePercent(r.net_administrative_profit,prior.data.net_administrative_profit):null;
 const insights=[
   ...(salesChange!==null&&new Decimal(salesChange).lte(-10)?[
     {title:"Disminución de ventas netas", evidence:salesChange+"% frente a "+priorPeriod?.from+" a "+priorPeriod?.to,
      rule:"(Ventas netas actuales − anteriores) ÷ anteriores. Umbral: caída de 10%.", action:"Revisa categorías y tickets del periodo."},
   ]:[]),
   ...(expenseChange!==null&&new Decimal(expenseChange).gte(10)?[
     {title:"Aumento de gastos operativos", evidence:expenseChange+"% frente a "+priorPeriod?.from+" a "+priorPeriod?.to,
      rule:"(Gasto actual − anterior) ÷ anterior. Umbral: aumento de 10%.", action:"Revisa el desglose de gastos por categoría."},
   ]:[]),
   ...(profitChange!==null&&new Decimal(profitChange).lte(-10)?[
     {title:"Disminución de utilidad administrativa", evidence:profitChange+"% frente a "+priorPeriod?.from+" a "+priorPeriod?.to,
      rule:"(Utilidad actual − anterior) ÷ anterior. Umbral: caída de 10%.", action:"Revisa el costo de ventas y los gastos que cambiaron."},
   ]:[]),
   ...(r.unknown_service_cost_lines>0?[
     {title:"Servicios con costo desconocido", evidence:r.unknown_service_cost_lines+" partidas afectadas",
      rule:"Conteo de partidas de servicios con costo desconocido. Umbral: al menos una.", action:"Configura los costos directos de ventas futuras."},
   ]:[]),
 ];
 const exportRows=[
   ["Ventas brutas",r.gross_sales],["Ventas netas",r.net_sales],
   ["Costo de ventas",r.cost_of_goods_sold],["Utilidad bruta",r.gross_profit],
   ["Otros ingresos",r.other_income],["Gastos operativos",r.operating_expenses],
   ["Utilidad administrativa",r.net_administrative_profit],["Flujo monetario neto",r.net_cash_flow],
   ["Compras de mercancía",r.inventory_purchases],["Inversión en equipo",r.equipment_investment],
   ["Aportaciones",r.capital_contributions],["Retiros",r.owner_withdrawals],
 ].map(([indicador,importe])=>({desde:r.from_date,hasta:r.to_date,moneda:"MXN",indicador,importe}));
 const downloadUrl="data:text/csv;charset=utf-8,"+encodeURIComponent("\uFEFF"+analyticsCsv(exportRows,["importe"]));
 const cards=[
  ["Ventas brutas",formatMx(r.gross_sales),"Importe registrado después de descuentos, antes de reversas"],
  ["Ingresos netos por mercancía",incomeTotal("merchandise"),"Ventas de mercancía menos devoluciones y cancelaciones efectivas"],
  ["Ingresos netos por servicios",incomeTotal("service"),"Ventas de servicios menos devoluciones y cancelaciones efectivas"],
  ["Otros ingresos",formatMx(r.other_income),"Suma de otros ingresos efectivos en el libro financiero"],
  ["Ventas registradas",new Intl.NumberFormat("es-MX").format(r.transactions),"Conteo de tickets POS registrados en el periodo"],
  ["Ticket promedio",r.transactions===0?"No disponible":formatMx(r.average_ticket),"Ventas netas divididas entre tickets registrados"],
  ["Stock bajo",inventoryCount("low_stock"),"Productos activos con existencia actual igual o menor al mínimo"],
  ["Productos sin movimiento",inventoryCount("without_movement"),"Productos activos con existencia actual positiva y sin movimientos de inventario en el periodo"],
  ["Ventas netas",formatMx(r.net_sales),"Ventas POS menos cancelaciones y devoluciones efectivas"],
  ["Costo de mercancía vendida",r.cost_of_goods_sold===null?"No disponible":formatMx(r.cost_of_goods_sold),"Costo histórico congelado al cobrar; retornos de mercancía ajustan en fecha efectiva"],
  ["Utilidad bruta",r.gross_profit===null?"No disponible":formatMx(r.gross_profit),r.gross_margin_percent===null?"Margen no calculable":`Margen bruto ${formatPercent(r.gross_margin_percent)}`],
  ["Gastos operativos",formatMx(r.operating_expenses),"Excluye compras de mercancía, activos, aportaciones y retiros"],
  ["Utilidad neta administrativa",r.net_administrative_profit===null?"No disponible":formatMx(r.net_administrative_profit),r.net_margin_percent===null?"Margen no calculable":`Margen neto ${formatPercent(r.net_margin_percent)} · antes de impuestos y depreciación`],
  ["Flujo neto del periodo",formatMx(r.net_cash_flow),"Entradas menos gastos, compras, activos y retiros; incluye aportaciones"],
  ["Compras de mercancía",formatMx(r.inventory_purchases),"Inversión en inventario; no se duplica como gasto"],
  ["Inversión en equipo",formatMx(r.equipment_investment),"Salida de efectivo; no se resta íntegramente de utilidad administrativa"],
  ["Aportaciones / retiros",formatMx(r.capital_contributions)+" / "+formatMx(r.owner_withdrawals),"Movimientos de capital; no son ventas ni gasto operativo"],
  ["Inventario actual a costo",formatMx(r.inventory_cost_current),"Existencia actual consultada; no es una valuación histórica"],
  ["Venta potencial actual",formatMx(r.inventory_sale_value_current),"Estimación al precio actual de catálogo"],
  ["Utilidad potencial actual",formatMx(r.inventory_potential_profit_current),"Estimación; no es utilidad realizada"]
 ];
 return <div className="space-y-6">
  <header><p className="text-sm font-semibold text-[#247A57]">Dashboard ejecutivo · Supabase de pruebas · MXN</p><h1 className="font-display text-3xl font-bold text-[#142B24]">Reportes financieros</h1><p className="mt-2 max-w-3xl text-sm text-gray-600">Resultados reales del periodo consultado. Inventario actual y venta potencial son una fotografía al momento de consulta; no representan datos históricos ni ventas realizadas.</p></header>
  <Link className="underline print:hidden" href={{pathname:"/database/analytics",query:{from,to}}}>Explorar ventas y rankings del periodo</Link>
  <div className="flex flex-wrap gap-4 print:hidden">
   <Link className="underline" href="/database/reports/downloads">Exportaciones administrativas</Link>
   <Link className="underline" href="/database/planning">Abrir planeación financiera</Link>
   <a className="underline" href={downloadUrl} download="resumen-financiero.csv">Descargar resumen financiero CSV</a>
  </div>
  <nav aria-label="Rangos de reporte" className="flex flex-wrap gap-3 print:hidden">
    {presets.map(([label,start])=><Link className="underline" key={label} href={{query:{from:start,to:today,grain}}}>{label}</Link>)}
  </nav>
  <form method="get" className="grid gap-3 rounded-2xl border bg-white p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end print:hidden">
   <label className="text-sm">Desde<input aria-label="Desde" type="date" name="from" defaultValue={from} max={today} required className="mt-1 block w-full rounded-lg border px-3 py-2"/></label>
   <label className="text-sm">Hasta<input aria-label="Hasta" type="date" name="to" defaultValue={to} max={today} required className="mt-1 block w-full rounded-lg border px-3 py-2"/></label>
   <label className="text-sm">Agrupación financiera<select name="grain" defaultValue={grain} className="block rounded border p-2"><option value="day">Día</option><option value="month">Mes</option><option value="year">Año</option></select></label>
   <button className="rounded-lg bg-[#247A57] px-5 py-2.5 font-semibold text-white">Aplicar periodo</button>
  </form>
  <p className="text-sm text-gray-600">Periodo: <strong>{r.from_date}</strong> a <strong>{r.to_date}</strong> · {r.transactions} ventas registradas · {r.returns} devoluciones.</p>
  <section aria-label="Indicadores del periodo" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{cards.map(([title,value,note])=><article key={title} className="rounded-2xl border bg-white p-5"><h2 className="text-sm font-medium text-gray-600">{title}</h2><p className="mt-2 text-2xl font-bold tabular-nums text-[#142B24]">{value}</p><p className="mt-2 text-xs leading-5 text-gray-500">{note}</p></article>)}</section>
  {r.unknown_service_cost_lines>0&&<p role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">Hay {r.unknown_service_cost_lines} partidas de servicios del periodo sin costo directo definido. Costo de ventas, utilidad bruta y utilidad neta se muestran como no disponibles para evitar una rentabilidad ficticia. Configura el costo para ventas futuras; las ventas históricas no se modifican.</p>}
  <FinancialDimensions identity={identity} from={from} to={to} grain={grain}/>
  <section aria-label="Leon Bauer Insights" className="space-y-3 rounded-2xl border bg-white p-5">
   <h2 className="font-display text-xl font-bold">Leon Bauer Insights</h2>
   <p className="text-sm">Periodo actual {from} a {to}. Las variaciones requieren una base anterior positiva.</p>
   {insights.length===0?<p>Sin alertas con la evidencia disponible para estas reglas.</p>:
    <ul className="space-y-3">{insights.map(insight=><li key={insight.title} className="rounded border p-3">
     <h3 className="font-semibold">{insight.title}</h3>
     <p>{insight.evidence} · Prioridad de revisión media</p>
     <p className="text-sm">{insight.rule} {insight.action}</p>
    </li>)}</ul>}
  </section>
  <section className="overflow-x-auto rounded-2xl border bg-white"><table className="w-full text-left text-sm"><caption className="p-4 text-left font-semibold">Definición y fuente de indicadores</caption><thead className="bg-[#F7F8F4]"><tr><th className="p-3">Indicador</th><th className="p-3">Fórmula resumida</th><th className="p-3">Fuente</th><th className="p-3">Periodo / unidad</th></tr></thead><tbody>
   <tr className="border-t"><td className="p-3">Utilidad bruta</td><td className="p-3">Ventas netas − costo de ventas</td><td className="p-3">Ventas y snapshots de partidas; cancelaciones/devoluciones por fecha efectiva</td><td className="p-3">MXN del periodo</td></tr>
   <tr className="border-t"><td className="p-3">Utilidad neta administrativa</td><td className="p-3">Utilidad bruta − gastos operativos + otros ingresos</td><td className="p-3">Libro financiero efectivo y ventas POS</td><td className="p-3">MXN del periodo, antes de impuestos y depreciación</td></tr>
   <tr className="border-t"><td className="p-3">Flujo neto</td><td className="p-3">Ventas netas + otros ingresos + aportaciones − gastos − compras − activos − retiros</td><td className="p-3">Ventas, compras recibidas y libro financiero efectivo</td><td className="p-3">MXN del periodo; incluye efectivo, tarjeta y transferencia</td></tr>
   <tr className="border-t"><td className="p-3">Utilidad potencial inventario</td><td className="p-3">Existencia actual × (precio actual − costo promedio)</td><td className="p-3">Inventario actual y costos administrativos actuales</td><td className="p-3">Estimación puntual a la fecha de consulta</td></tr>
  </tbody></table></section>
 </div>
}
