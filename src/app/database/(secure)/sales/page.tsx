import { requireDatabaseIdentity } from "@/lib/supabase/identity";
import { readDatabaseWorkspace } from "@/lib/supabase/repository";
import { SalePanel } from "../DatabaseOperations";

export const dynamic = "force-dynamic";

export default async function SalesPage() {
  const identity = await requireDatabaseIdentity();
  const workspace = await readDatabaseWorkspace(identity.supabase, identity.user.id, identity.role);
  return (
    <div className="space-y-5">
      <header>
        <p className="text-sm font-semibold text-[#247A57]">Supabase de pruebas · stock y cobro confirmados por servidor</p>
        <h1 className="mt-1 font-display text-3xl font-bold text-[#142B24]">Punto de venta</h1>
        <p className="mt-2 text-sm text-gray-600">Busca por artículo, filtra categoría, usa favoritos y confirma el pago en caja.</p>
      </header>
      {workspace.error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">No se pudo leer Supabase. No se registró ninguna venta en modo DEMO.</p>}
      <SalePanel products={workspace.products} categories={workspace.categories} hasOpenCash={Boolean(workspace.cashSession)} />
      <section className="overflow-hidden rounded-2xl border border-[#dfe6df] bg-white shadow-sm">
        <h2 className="border-b p-5 font-display text-lg font-bold text-[#142B24]">Ventas recientes de la sesión</h2>
        <div className="divide-y">
          {workspace.sales.map((sale) => (
            <article key={sale.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
              <div><strong>{sale.receipt_number}</strong><span className="ml-2 text-gray-500">{sale.status}</span><small className="mt-1 block text-gray-500">{new Date(sale.created_at).toLocaleString("es-MX", { timeZone: "America/Mexico_City" })} · {sale.payment_method}</small></div>
              <strong>{Number(sale.total).toLocaleString("es-MX", { style: "currency", currency: "MXN" })}</strong>
            </article>
          ))}
          {!workspace.sales.length && <p className="p-5 text-sm text-gray-600">Aún no hay ventas de esta cuenta.</p>}
        </div>
      </section>
    </div>
  );
}
