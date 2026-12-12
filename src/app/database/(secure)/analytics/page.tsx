import {requireDatabaseIdentity} from "@/lib/supabase/identity";
import {commercialSchema,previousPeriod,changePercent} from "@/lib/finance/commercial";
import {formatMx} from "@/lib/finance/database-report";
import {CommercialChart} from "./CommercialChart";
import Link from "next/link";
import {analyticsCsv} from "@/lib/finance/analytics-csv";
export const dynamic="force-dynamic";
type Params=Promise<Record<string,string|string[]|undefined>>;
export default async function CommercialPage({searchParams}:{searchParams:Params}){
 const identity=await requireDatabaseIdentity();
 if(identity.role==="seller")return <p role="alert">No tienes permiso para consultar analítica comercial.</p>;
 const params=await searchParams;
 const today=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Mexico_City"}).format(new Date());
 const param=(key:string)=>typeof params[key]==="string"?params[key] as string:"";
 const from=param("from")||today.slice(0,7)+"-01",to=param("to")||today,grain=param("grain")||"day";
 const previous=previousPeriod(from,to);
 const filters={p_grain:grain,p_sku:param("sku")||null,p_kind:param("kind")||null,p_payment:param("payment")||null,
 p_category:param("category")||null,p_supplier:param("supplier")||null,
 p_seller:param("seller")||null,p_product:param("product")||null,p_status:param("status")||null};
 const valid=previous!==null&&to<=today;
 const result=valid?await identity.supabase.rpc("rpc_commercial_analytics_v5",{p_from:from,p_to:to,...filters}):null;
 const parsed=commercialSchema.safeParse(result?.data);
 const prior=valid&&previous&&parsed.success?await identity.supabase.rpc("rpc_commercial_analytics_v5",{p_from:previous.from,p_to:previous.to,...filters}):null;
 const priorParsed=commercialSchema.safeParse(prior?.data);
 const options=await Promise.all([
   identity.supabase.from("products").select("id,sku,name").order("name").order("id"),
   identity.supabase.from("suppliers").select("id,name").order("name").order("id"),
   identity.supabase.from("categories").select("name").order("name"),
 ]);
 const products=options[0].data??[];
 const suppliers=options[1].data??[];
 const categories=options[2].data??[];
 const inputClass="mt-1 block w-full rounded-lg border bg-white p-2";
 const choices=[["grain","Agrupación",[["hour","Hora"],["day","Día"],["week","Semana"],["month","Mes"],["year","Año"]]],["kind","Tipo",[["","Todos"],["merchandise","Mercancía"],["service","Servicios"]]],["payment","Pago",[["","Todos"],["cash","Efectivo"],["card","Tarjeta"],["transfer","Transferencia"]]]] as const;
 const money=(value:string|null)=>value===null?"No disponible":formatMx(value);
 return <div className="space-y-6">
 <header><p className="text-sm font-semibold text-[#247A57]">Supabase de pruebas · MXN · America/Mexico_City</p><h1 className="font-display text-3xl font-bold text-[#142B24]">Analítica comercial</h1><p className="mt-2 text-sm">Ventas y reversas por fecha efectiva. Nombre y categoría del producto corresponden al catálogo actual, no a snapshots históricos.</p><Link className="underline" href="/database/reports">Ver estado de resultados administrativo</Link></header>
 <form method="get" className="grid gap-3 rounded-xl border bg-white p-4 sm:grid-cols-3 print:hidden">
 <label>Desde<input type="date" name="from" defaultValue={from} max={today} required className={inputClass}/></label>
 <label>Hasta<input type="date" name="to" defaultValue={to} max={today} required className={inputClass}/></label>
 {choices.map(([key,label,options])=><label key={key}>{label}<select name={key} defaultValue={key==="grain"?grain:param(key)} className={inputClass}>{options.map(([value,title])=><option key={value} value={value}>{title}</option>)}</select></label>)}
 <label>SKU exacto<input name="sku" defaultValue={param("sku")} maxLength={160} className={inputClass}/></label>
 <label>Categoría exacta<input name="category" list="analytics-categories" defaultValue={param("category")} maxLength={160} className={inputClass}/><datalist id="analytics-categories">{categories.map(row=><option key={row.name} value={row.name}/>)}</datalist></label>
 <label>Producto<input name="product" list="analytics-products" defaultValue={param("product")} placeholder="UUID o elige un producto" className={inputClass}/><datalist id="analytics-products">{products.map(row=><option key={row.id} value={row.id} label={row.sku+" · "+row.name}/>)}</datalist></label>
 <label>Proveedor<input name="supplier" list="analytics-suppliers" defaultValue={param("supplier")} placeholder="UUID o elige un proveedor" className={inputClass}/><datalist id="analytics-suppliers">{suppliers.map(row=><option key={row.id} value={row.id} label={row.name}/>)}</datalist></label>
 <label>ID del vendedor<input name="seller" defaultValue={param("seller")} placeholder="UUID del responsable de la venta" className={inputClass}/></label>
 <label>Estado actual del ticket<select name="status" defaultValue={param("status")} className={inputClass}><option value="">Todos</option><option value="completed">Completado</option><option value="cancelled">Cancelado</option><option value="refunded">Devuelto</option></select></label>
 <button className="rounded-lg bg-[#247A57] px-5 py-2 font-semibold text-white">Aplicar filtros</button><Link href="/database/analytics" className="self-center underline">Limpiar filtros</Link>
 <p className="text-xs sm:col-span-3">Hora: hasta 31 días. Día: hasta 367 días. Semana, mes y año: hasta 10 años. Comparación con el intervalo anterior de igual duración.</p>
 </form>
 {!parsed.success||result?.error?<p role="alert" className="rounded-xl border p-4">No fue posible consultar la analítica. Verifica fechas y filtros. No se utilizaron datos DEMO.</p>:(()=>{
 const r=parsed.data;
 const change=priorParsed.success?changePercent(r.net_sales,priorParsed.data.net_sales):null;
 const cards=[["Ventas brutas",money(r.gross_sales)],["Ventas netas",money(r.net_sales)],["Mercancía neta",money(r.merchandise)],["Servicios netos",money(r.services)],["Cancelaciones",money(r.cancellations)],["Devoluciones",money(r.refunds)],["Descuentos",money(r.discounts)],["Ventas registradas",String(r.transactions)],["Ticket promedio neto",money(r.average_ticket)],["Costo directo",money(r.cost)],["Utilidad bruta",money(r.gross_profit)],["Variación frente al periodo anterior",change===null?"No disponible":change+"%"]];
 const rankings=[["Top 20 por ingresos",r.top_revenue],["Top 20 por unidades",r.top_units],["Top 20 por utilidad",r.top_profit],["Menores unidades netas con movimiento",r.least_units]] as const;
 const metadata={
   desde:r.from_date,
   hasta:r.to_date,
   moneda:"MXN",
   zona:"America/Mexico_City",
   agrupacion:grain,
   sku_filtrado:filters.p_sku??"",
   tipo_filtrado:filters.p_kind??"",
   pago_filtrado:filters.p_payment??"",
   categoria_filtrada:filters.p_category??"",proveedor_filtrado:filters.p_supplier??"",
   vendedor_filtrado:filters.p_seller??"",producto_filtrado:filters.p_product??"",estado_filtrado:filters.p_status??"",
 };
 const csvLink=(rows:Record<string,string|number|null>[],numericColumns:readonly string[]=[])=>"data:text/csv;charset=utf-8,"+encodeURIComponent("\uFEFF"+analyticsCsv(rows,numericColumns));
 const seriesRows=r.series.map(row=>({...metadata,intervalo:row.bucket,ventas_brutas:row.gross,ventas_netas:row.net,netas_acumuladas:row.cumulative??null}));
 const rankingRows=rankings.flatMap(([ranking,rows])=>rows.map((row,index)=>({
   ...metadata,ranking,posicion:index+1,sku:row.sku,producto:row.label,
   unidades:row.units,ingreso_neto:row.revenue,utilidad:row.profit,
 })));
 return <>
 <div className="flex flex-wrap gap-4 print:hidden">
 <a className="underline" href={csvLink(cards.map(([indicador,valor])=>({...metadata,indicador,valor})))} download="indicadores-comerciales.csv">Descargar indicadores CSV</a>
 {seriesRows.length>0&&<a className="underline" href={csvLink(seriesRows,["ventas_brutas","ventas_netas","netas_acumuladas"])} download="serie-comercial.csv">Descargar serie CSV</a>}
 {rankingRows.length>0&&<a className="underline" href={csvLink(rankingRows,["posicion","unidades","ingreso_neto","utilidad"])} download="rankings-comerciales.csv">Descargar rankings CSV</a>}
 </div>
 <p className="text-sm">Periodo: {r.from_date} a {r.to_date}{priorParsed.success?" · Comparación: "+priorParsed.data.from_date+" a "+priorParsed.data.to_date:" · Comparación no disponible"}</p>
 <section aria-label="Indicadores comerciales" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{cards.map(([label,value])=><article key={label} className="rounded-xl border bg-white p-4"><h2 className="text-sm">{label}</h2><p className="text-2xl font-bold tabular-nums">{value}</p></article>)}</section>
 {r.unknown_cost_events>0&&<p role="status">Hay eventos de servicios con costo desconocido. Costo y utilidad global no disponibles.</p>}
 <section className="rounded-xl border bg-white p-4"><h2 className="font-bold">Evolución de ventas</h2>{r.series.length?<CommercialChart series={r.series}/>:<p>Sin operaciones en el periodo.</p>}
 <details><summary>Tabla de la serie temporal</summary><table className="w-full text-sm"><thead><tr><th scope="col">Intervalo</th><th scope="col">Brutas</th><th scope="col">Netas</th><th scope="col">Netas acumuladas</th></tr></thead><tbody>{r.series.map(s=><tr key={s.bucket}><td>{s.bucket}</td><td>{money(s.gross)}</td><td>{money(s.net)}</td><td>{money(s.cumulative??null)}</td></tr>)}</tbody></table></details></section>
 <div className="grid gap-4 lg:grid-cols-2">{rankings.map(([label,rows])=><section key={label} className="overflow-x-auto rounded-xl border bg-white p-4"><h2 className="font-bold">{label}</h2><table className="mt-2 w-full text-left text-sm"><thead><tr><th scope="col">SKU / Producto</th><th scope="col">Unidades</th><th scope="col">Ingreso</th><th scope="col">Utilidad</th></tr></thead><tbody>{rows.map(row=><tr key={row.product_id} className="border-t"><td className="py-2">{row.sku} · {row.label}</td><td>{row.units}</td><td>{money(row.revenue)}</td><td>{money(row.profit)}</td></tr>)}</tbody></table>{!rows.length&&<p>Sin mercancía con movimiento.</p>}</section>)}</div>
 <div className="grid gap-4 lg:grid-cols-2">{[["Categoría",r.categories.map(x=>({name:x.category,revenue:x.revenue}))],["Pago",r.payments.map(x=>({name:x.payment_method,revenue:x.revenue}))]].map(([label,rows])=><section key={String(label)} className="rounded-xl border bg-white p-4"><h2 className="font-bold">{String(label)}</h2><table className="w-full text-sm"><tbody>{(rows as {name:string;revenue:string}[]).map(x=><tr key={x.name} className="border-t"><th scope="row" className="py-2 text-left font-normal">{x.name}</th><td className="text-right">{money(x.revenue)}</td></tr>)}</tbody></table></section>)}</div>
 <section className="overflow-x-auto rounded-xl border bg-white p-4">
 <h2 className="font-bold">Rentabilidad bruta por categoría</h2>
 <table className="w-full text-left text-sm"><thead><tr>{["Categoría","Ingreso neto","Utilidad bruta","Margen"].map(label=><th key={label} scope="col">{label}</th>)}</tr></thead>
 <tbody>{r.categories.map(row=><tr key={row.category} className="border-t"><th scope="row">{row.category}</th><td>{money(row.revenue)}</td><td>{money(row.profit??null)}</td><td>{row.margin==null?"No disponible":row.margin+"%"}</td></tr>)}</tbody></table>
 </section>
 <section className="overflow-x-auto rounded-xl border bg-white p-4">
 <h2 className="font-bold">Top 20 vendedores por ingresos netos</h2><p className="text-sm">Reversas atribuidas a quien registró el ticket original.</p>
 <table className="w-full text-left text-sm"><thead><tr><th scope="col">Vendedor</th><th scope="col">Tickets registrados</th><th scope="col">Ingresos netos</th></tr></thead>
 <tbody>{r.sellers.map(row=><tr key={row.id} className="border-t"><th scope="row">{row.label}</th><td>{row.transactions}</td><td>{money(row.revenue)}</td></tr>)}</tbody></table>
 </section>
 <section className="overflow-x-auto rounded-xl border bg-white p-4">
 <h2 className="font-bold">Rentabilidad por servicio</h2>
 <p className="text-sm">Ventas nuevas agrupadas por identificador de servicio. Registros anteriores aparecen por descripción histórica. Los reembolsos reducen el ingreso. La ganancia queda vacía si hubo costos desconocidos.</p>
 <table className="w-full text-left text-sm"><thead><tr>{["Servicio","Ingreso neto","Costo directo","Utilidad bruta","Eventos sin costo"].map(label=><th key={label} scope="col">{label}</th>)}</tr></thead>
 <tbody>{r.service_profitability.map(row=><tr key={row.service_id??'legacy:'+row.description} className="border-t"><th scope="row">{row.description} {row.service_id===null&&<span className="text-xs">(histórico sin identificador)</span>}</th><td>{money(row.revenue)}</td><td>{money(row.cost)}</td><td>{money(row.profit)}</td><td>{row.unknown_events}</td></tr>)}</tbody></table>
 </section>
 <section className="rounded-xl border bg-white p-4">
 <h2 className="font-bold">Insights de servicios</h2>
 <p className="text-sm">Fuente: partidas y reversas con fecha efectiva, {r.from_date} a {r.to_date}.</p>
 {r.service_profitability.filter(row=>row.unknown_events>0||Number(row.profit)<0).length===0?<p>Sin pérdidas ni costos faltantes detectados.</p>:
 <ul>{r.service_profitability.filter(row=>row.unknown_events>0||Number(row.profit)<0).map(row=><li key={row.service_id??"legacy:"+row.description}>
 <strong>{row.description}</strong> · Prioridad alta · {row.unknown_events>0?`${row.unknown_events} eventos con costo desconocido. Completar el costo para futuras ventas.`:`Pérdida de ${money(row.profit)}. Utilidad = ingreso neto menos costo directo; revisar precio y costo.`}
 </li>)}</ul>}
 </section>
 <p className="text-sm">Rankings de mercancía con eventos; no incluyen productos sin movimiento. El costo de servicios prestados no se revierte en reembolsos. La gráfica omite intervalos sin eventos. Los filtros de SKU, producto, categoría y proveedor aplican al catálogo actual de mercancías. El estado es el actual del ticket y las reversas conservan su fecha efectiva.</p>
 </>;
 })()}
 </div>;
}
