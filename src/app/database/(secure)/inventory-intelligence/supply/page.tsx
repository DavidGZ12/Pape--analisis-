import {randomUUID} from "node:crypto";
import Decimal from "decimal.js";
import {z} from "zod";
import {previousPeriod} from "@/lib/finance/commercial";
import {reorderByDemand} from "@/lib/finance/inventory-reorder";
import {requireDatabaseIdentity} from "@/lib/supabase/identity";
import {saveSupply} from "./actions";

export const dynamic="force-dynamic";
export default async function Supply({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const identity=await requireDatabaseIdentity();
  if(identity.role==="seller")return <p role="alert">Consulta reservada a administración.</p>;
  const params=await searchParams;
  const parsed=z.object({product:z.string().uuid(),supplier:z.string().uuid().optional(),from:z.string(),to:z.string()}).safeParse(params);
  if(!parsed.success||!previousPeriod(parsed.data.from,parsed.data.to))return <p role="alert">Producto o periodo inválido.</p>;
  const {product,from,to}=parsed.data;
  const db=identity.supabase;
  const [catalog,suppliers,report]=await Promise.all([
    db.from("products").select("name,sku,stock,supplier_id").eq("id",product).maybeSingle(),
    db.from("suppliers").select("id,name").order("name").order("id"),
    db.rpc("rpc_commercial_analytics_v5",{p_from:from,p_to:to,p_product:product,p_kind:"merchandise"}),
  ]);
  if(catalog.error||!catalog.data||suppliers.error)return <p role="alert">No se pudieron consultar los datos de abastecimiento.</p>;
  const supplier=parsed.data.supplier??catalog.data.supplier_id??suppliers.data?.[0]?.id;
  const history=supplier?await db.from("supply_parameter_history").select("id,lead_days,safety_units,reason,recorded_by,recorded_at")
    .eq("product_id",product).eq("supplier_id",supplier).order("recorded_at",{ascending:false}).order("id",{ascending:false}).limit(20):null;
  const settings=history?.data?.[0];
  const result=z.object({top_units:z.array(z.object({units:z.string()}))}).safeParse(report.data);
  const days=(Date.parse(to+"T00:00:00Z")-Date.parse(from+"T00:00:00Z"))/86400000+1;
  const demand=result.success&&!report.error&&result.data.top_units.length
    ?new Decimal(result.data.top_units[0].units):null;
  const daily=demand?.gt(0)&&days>0&&days<=367?demand.div(days):null;
  const target=settings&&daily?daily.mul(settings.lead_days).plus(settings.safety_units):null;
  const stock=String(catalog.data.stock);
  const suggestion=settings&&demand?reorderByDemand(demand.toString(),days,stock,String(settings.lead_days),String(settings.safety_units)):null;
  const dateTime=new Intl.DateTimeFormat("es-MX",{dateStyle:"short",timeStyle:"short",timeZone:"America/Mexico_City"});
  return <section className="space-y-5">
    <h1 className="text-3xl font-bold">Abastecimiento por proveedor</h1>
    <p>{catalog.data.sku} · {catalog.data.name} · {from} a {to}</p>
    <form className="flex flex-wrap gap-3" method="get">
      <input type="hidden" name="product" value={product}/><input type="hidden" name="from" value={from}/><input type="hidden" name="to" value={to}/>
      <label>Proveedor <select name="supplier" defaultValue={supplier} className="rounded border p-2">
        {suppliers.data?.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}
      </select></label><button className="rounded border px-3">Consultar proveedor</button>
    </form>
    {history?.error?<p role="alert">Historial de parámetros no disponible.</p>:supplier&&<>
    <form action={saveSupply} className="grid gap-3 rounded-xl border bg-white p-4 sm:grid-cols-2">
      {Object.entries({product,supplier,from,to,key:randomUUID()}).map(([name,value])=><input key={name} type="hidden" name={name} value={value}/>)}
      <label>Plazo de suministro (días)<input className="block rounded border p-2" name="lead" type="number" min="1" max="365" required defaultValue={settings?.lead_days}/></label>
      <label>Stock de seguridad<input className="block rounded border p-2" name="safety" type="number" min="0" max="99999999999.999" step=".001" required defaultValue={settings?.safety_units}/></label>
      <label>Motivo del cambio<input className="block rounded border p-2" name="reason" maxLength={200} required/></label>
      <button className="rounded bg-[#247A57] px-4 py-2 font-semibold text-white">Guardar parámetros</button>
    </form>
    {params.result==="saved"&&<p role="status">Parámetros guardados.</p>}
    {params.result==="error"&&<p role="alert">No se guardaron los parámetros.</p>}
    <section className="rounded-xl border bg-white p-4">
      <h2 className="font-bold">Proyección de reposición</h2>
      <p>Demanda neta promedio: {daily?.toFixed(3)??"—"} unidades/día. Existencia actual: {stock}.</p>
      <p>Punto de reposición: {target?.toFixed(3)??"—"}. Compra sugerida: {suggestion??"—"} unidades.</p>
      <p>Excedente sobre punto de reposición: {target?Decimal.max(0,new Decimal(stock).minus(target)).toFixed(3):"—"} unidades.</p>
      <p>Riesgo de agotamiento durante el plazo: {daily&&settings?(daily.mul(settings.lead_days).gt(stock)?"Sí":"No"):"—"}.</p>
      <p className="text-sm">Estimación con ventas netas del periodo, plazo registrado y stock de seguridad. No se descuentan pedidos en tránsito.</p>
    </section>
    <h2 className="font-bold">Últimos cambios del proveedor</h2>
    <ol>{history?.data?.map(row=><li key={row.id} className="border-t py-2">
      {dateTime.format(new Date(row.recorded_at))} · {row.lead_days} días · {row.safety_units} unidades · {row.reason} · {row.recorded_by}
    </li>)}</ol>
    </>}
  </section>;
}
