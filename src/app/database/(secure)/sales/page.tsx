import { requireDatabaseIdentity } from "@/lib/supabase/identity";
import { readDatabaseWorkspace } from "@/lib/supabase/repository";
import { SalePanel } from "../DatabaseOperations";
import { SalesHistory } from "./SalesHistory";

export const dynamic = "force-dynamic";

export default async function SalesPage() {
  const identity = await requireDatabaseIdentity();
  const workspace = await readDatabaseWorkspace(identity.supabase, identity.user.id, identity.role);
  const lineResults = await Promise.all(
    workspace.sales.map((sale) =>
      identity.supabase.rpc("rpc_sale_items_for_current_user", { p_sale_id: sale.id })
    )
  );
  const sales = workspace.sales.map((sale, index) => ({
    ...sale,
    lines: lineResults[index].error ? [] : lineResults[index].data || []
  }));
  return (
    <div className="space-y-5">
      <header>
        <p className="text-sm font-semibold text-[#247A57]">Supabase de pruebas · stock y cobro confirmados por servidor</p>
        <h1 className="mt-1 font-display text-3xl font-bold text-[#142B24]">Punto de venta</h1>
        <p className="mt-2 text-sm text-gray-600">Busca por artículo, filtra categoría, usa favoritos y confirma el pago en caja.</p>
      </header>
      {workspace.error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">No se pudo leer Supabase. No se registró ninguna venta en modo DEMO.</p>}
      <SalePanel products={workspace.products} categories={workspace.categories} hasOpenCash={Boolean(workspace.cashSession)} />
      <SalesHistory sales={sales} />
    </div>
  );
}
