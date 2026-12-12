import Link from "next/link";
import {z} from "zod";
import {formatMx} from "@/lib/finance/database-report";
import {requireDatabaseIdentity} from "@/lib/supabase/identity";

const schema=z.object({total:z.number(),rows:z.array(z.object({
 id:z.string(),product_id:z.string(),sku:z.string(),supplier:z.string(),observed_at:z.string(),prior_at:z.string(),
 latest_cost:z.string(),prior_cost:z.string(),increase_pct:z.string(),impact:z.string(),
}))});
export const dynamic="force-dynamic";
export default async function SupplierInsights({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
 const identity=await requireDatabaseIdentity();
 if(identity.role==="seller")return <p role="alert">Consulta reservada a administración.</p>;
 const q=await searchParams;
 const today=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Mexico_City"}).format(new Date());
 const from=typeof q.from==="string"?q.from:today.slice(0,7)+"-01";
 const to=typeof q.to==="string"?q.to:today;
 const requested=Number(q.page??1);
 const page=Number.isInteger(requested)&&requested>=1&&requested<=100000?requested:1;
 const result=await identity.supabase.rpc("rpc_supplier_cost_insights",{p_from:from,p_to:to,p_page:page});
 const parsed=schema.safeParse(result.data);
 const localDay=new Intl.DateTimeFormat("es-MX",{dateStyle:"short",timeZone:"America/Mexico_City"});
 return <section className="space-y-4">
   <h1 className="text-3xl font-bold">Insights de costos de proveedores</h1>
   <form className="flex flex-wrap items-end gap-3">
     <label>Desde<input className="block rounded border p-2" name="from" type="date" defaultValue={from} max={today}/></label>
     <label>Hasta<input className="block rounded border p-2" name="to" type="date" defaultValue={to} max={today}/></label>
     <button className="rounded border px-4 py-2">Consultar</button>
   </form>
   <p>Periodo {from} a {to}. Fuente: partidas de compras recibidas. Costo unitario = importe de partidas dividido entre unidades de la compra.</p>
   <p>Impacto = diferencia de costos unitarios por unidades de la última compra. Prioridad media. Revisar el precio con el proveedor y comparar cotizaciones.</p>
   {result.error||!parsed.success?<p role="alert">No se pudo consultar el periodo.</p>:<>
     {parsed.data.rows.length===0?<p>Sin incrementos comprobados.</p>:<div className="overflow-x-auto"><table className="w-full text-left [&_td]:p-2 [&_th]:p-2">
       <thead><tr>{["SKU","Proveedor","Compra anterior","Última compra","Incremento","Impacto"].map(label=><th key={label} scope="col">{label}</th>)}</tr></thead>
       <tbody>{parsed.data.rows.map(row=><tr className="border-t" key={row.id+row.product_id}>
         <th scope="row">{row.sku}</th><td>{row.supplier}</td>
         <td>{localDay.format(new Date(row.prior_at))} · {row.prior_cost} MXN</td>
         <td>{localDay.format(new Date(row.observed_at))} · {row.latest_cost} MXN</td>
         <td>{row.increase_pct}%</td><td>{formatMx(row.impact)}</td>
       </tr>)}</tbody>
     </table></div>}
     <nav className="flex gap-3" aria-label="Paginación de costos de proveedor">
       {page>1&&<Link href={{query:{from,to,page:page-1}}}>Anterior</Link>}
       {page*50<parsed.data.total&&<Link href={{query:{from,to,page:page+1}}}>Siguiente</Link>}
     </nav>
   </>}
 </section>;
}
