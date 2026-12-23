import Link from "next/link";
import Decimal from "decimal.js";
import { z } from "zod";
import { formatMx } from "@/lib/finance/database-report";
import { commercialSchema,previousPeriod } from "@/lib/finance/commercial";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";

export const dynamic="force-dynamic";
const amount=z.string().nullable();
const historySchema=z.object({
  average_value:amount,
  days:z.array(z.object({day:z.string(),stock:amount,cost:amount,price:amount,value:amount})),
});
const movementSchema=z.object({
  has_next:z.boolean(),
  rows:z.array(z.object({id:z.string(),kind:z.string(),created_at:z.string(),quantity:z.string(),
    unit_cost:amount,loss_value:amount,note:amount,reference_id:amount,actor:amount})),
});
const labels:Record<string,string>={purchase:"Compra",sale:"Venta",return:"Devolución",adjustment:"Ajuste",waste:"Merma",damage:"Daño"};
export default async function History({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const identity=await requireDatabaseIdentity();
  if(identity.role==="seller")return <p role="alert">Consulta reservada a administración.</p>;
  const params=await searchParams;
  const input=z.object({product:z.string().uuid(),from:z.string(),to:z.string()}).safeParse(params);
  if(!input.success||!previousPeriod(input.data.from,input.data.to))return <p role="alert">Producto o periodo inválido.</p>;
  const {product,from,to}=input.data;
  const requested=typeof params.moves==="string"?Number(params.moves):1;
  const page=Number.isInteger(requested)&&requested>=1&&requested<=100000?requested:1;
  const [catalog,history,performance,movements]=await Promise.all([
    identity.supabase.from("products").select("sku,name").eq("id",product).maybeSingle(),
    identity.supabase.rpc("rpc_inventory_valuation",{p_product:product,p_from:from,p_to:to}),
    identity.supabase.rpc("rpc_commercial_analytics_v3",{p_from:from,p_to:to,p_product:product,p_kind:"merchandise"}),
    identity.supabase.rpc("rpc_inventory_movements",{p_product:product,p_from:from,p_to:to,p_page:page}),
  ]);
  const detail=movementSchema.safeParse(movements.data);
  const dateTime=new Intl.DateTimeFormat("es-MX",{dateStyle:"short",timeStyle:"short",timeZone:"America/Mexico_City"});
  const h=historySchema.safeParse(history.data);
  const commercial=commercialSchema.safeParse(performance.data);
  if(catalog.error||!catalog.data||history.error||!h.success)return <p role="alert">No se pudo consultar el historial.</p>;
  const average=h.data.average_value===null?null:new Decimal(h.data.average_value);
  const cost=performance.error||!commercial.success||commercial.data.cost===null?null:new Decimal(commercial.data.cost);
  const rotation=average?.gt(0)&&cost?.gte(0)?cost.div(average).toFixed(2):null;
  const money=(value:string|null)=>value===null?"—":formatMx(value);
  return <section className="space-y-4">
    <h1 className="text-3xl font-bold">Historial de inventario</h1>
    <p>{catalog.data.sku} · {catalog.data.name} · {from} a {to}</p>
    <p>Rotación financiera: {rotation===null?"Sin base histórica completa":rotation+" veces"}. Costo directo neto del periodo dividido entre la valuación promedio de cierres diarios completos.</p>
    <p>Inventario promedio: {average===null?"—":formatMx(average.toFixed(2))}. El día actual puede mostrar un saldo parcial.</p>
    <div className="overflow-x-auto">
      <table className="w-full text-left [&_th]:p-2 [&_td]:p-2">
        <thead><tr>{["Día","Existencias","Costo unitario","Precio unitario","Valor a costo"].map(label=><th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>{h.data.days.map(day=><tr key={day.day} className="border-t"><th scope="row">{day.day}</th>
          <td>{day.stock??"—"}</td><td>{day.cost??"—"}</td><td>{day.price??"—"}</td><td>{money(day.value)}</td></tr>)}</tbody>
      </table>
    </div>
    <div className="flex flex-wrap gap-3 print:hidden">
      <a className="underline" href={`/database/inventory-intelligence/export?${new URLSearchParams({kind:"history",product,from,to})}`}>Descargar historial de valuación CSV</a>
      <a className="underline" href={`/database/inventory-intelligence/export?${new URLSearchParams({kind:"movements",product,from,to})}`}>Descargar movimientos y pérdidas CSV</a>
    </div>
    <Link className="underline" href={{pathname:"/database/inventory-intelligence/supply",query:{product,from,to}}}>Parámetros y proyección de abastecimiento</Link>
    <h2 className="text-xl font-bold">Movimientos, mermas, daños y ajustes</h2>
    <p className="text-sm">El valor de merma o daño usa el costo registrado en el movimiento. Un guion indica que el valor no está disponible o no aplica.</p>
    {movements.error||!detail.success?<p role="alert">No se pudieron consultar los movimientos.</p>:<>
      {detail.data.rows.length===0?<p>Sin movimientos en esta página.</p>:
      <div className="overflow-x-auto"><table className="w-full text-left text-sm [&_td]:p-2 [&_th]:p-2">
        <thead><tr>{["Fecha","Tipo","Cantidad","Costo unitario","Pérdida (MXN)","Responsable","Referencia y notas"].map(label=><th scope="col" key={label}>{label}</th>)}</tr></thead>
        <tbody>{detail.data.rows.map(row=><tr key={row.id} className="border-t">
          <td>{dateTime.format(new Date(row.created_at))}</td><td>{labels[row.kind]??row.kind}</td><td>{row.quantity}</td>
          <td>{row.unit_cost??"—"}</td><td>{money(row.loss_value)}</td><td>{row.actor??"—"}</td><td>{row.reference_id??"—"} {row.note}</td>
        </tr>)}</tbody>
      </table></div>}
      <nav aria-label="Paginación de movimientos" className="flex gap-4">
        {page>1&&<Link href={{query:{product,from,to,moves:page-1}}}>Movimientos anteriores</Link>}
        {detail.data.has_next&&<Link href={{query:{product,from,to,moves:page+1}}}>Movimientos siguientes</Link>}
      </nav>
    </>}
  </section>;
}
