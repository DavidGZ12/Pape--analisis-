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
export default async function History({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const identity=await requireDatabaseIdentity();
  if(identity.role==="seller")return <p role="alert">Consulta reservada a administración.</p>;
  const params=await searchParams;
  const input=z.object({product:z.string().uuid(),from:z.string(),to:z.string()}).safeParse(params);
  if(!input.success||!previousPeriod(input.data.from,input.data.to))return <p role="alert">Producto o periodo inválido.</p>;
  const {product,from,to}=input.data;
  const [catalog,history,performance]=await Promise.all([
    identity.supabase.from("products").select("sku,name").eq("id",product).maybeSingle(),
    identity.supabase.rpc("rpc_inventory_valuation",{p_product:product,p_from:from,p_to:to}),
    identity.supabase.rpc("rpc_commercial_analytics_v3",{p_from:from,p_to:to,p_product:product,p_kind:"merchandise"}),
  ]);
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
  </section>;
}
