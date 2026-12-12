import { requireDatabaseIdentity } from "@/lib/supabase/identity";

export const dynamic="force-dynamic";
export default async function Downloads() {
  const identity=await requireDatabaseIdentity();
  if(identity.role==="seller")return <p role="alert">Consulta reservada a administración.</p>;
  return <section className="space-y-4">
    <h1 className="text-3xl font-bold">Exportaciones administrativas</h1>
    <form method="get" action="/database/reports/export" className="grid gap-4 rounded-xl border bg-white p-4 sm:grid-cols-2">
      <label>Módulo<select name="module" className="block w-full rounded border p-2">
        {([["inventory","Inventario activo"],["purchases","Compras"],["sales","Ventas originales"],["income","Otros ingresos"],["expenses","Gastos"],["investments","Inversión en equipo"],["capital","Capital"],["cash","Sesiones de caja"],["purchase-lines","Partidas de compras"],["sale-lines","Partidas de ventas"],["refund-lines","Partidas de devoluciones"],["cancellations","Cancelaciones efectivas"]] as const).map(([value,label])=><option key={value} value={value}>{label}</option>)}
      </select></label>
      <label>Desde<input className="block rounded border p-2" name="from" type="date"/></label>
      <label>Hasta<input className="block rounded border p-2" name="to" type="date"/></label>
      <label>Método<select name="method" className="block rounded border p-2"><option value="">Todos</option><option value="cash">Efectivo</option><option value="card">Tarjeta</option><option value="transfer">Transferencia</option></select></label>
      <label>Categoría exacta<input className="block rounded border p-2" name="category" maxLength={80}/></label>
      <label>Búsqueda<input className="block rounded border p-2" name="q" maxLength={80}/></label>
      <button className="rounded bg-[#247A57] px-4 py-2 font-semibold text-white">Descargar CSV</button>
    </form>
    <p className="text-sm">Inventario usa la existencia vigente y busca por SKU. Caja usa fecha de apertura. Compras y ventas usan fecha y medio. El libro administrativo también admite categoría y búsqueda. Ventas originales incluye el estado del ticket; para importes efectivos con reversas usa Analítica comercial.</p>
  </section>;
}
