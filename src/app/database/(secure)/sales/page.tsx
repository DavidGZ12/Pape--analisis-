import {posCatalogPage} from "@/lib/supabase/pos-catalog";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";
import { readDatabaseWorkspace } from "@/lib/supabase/repository";
import { SalePanel, ServiceSalePanel } from "../DatabaseOperations";
import { SalesHistory } from "./SalesHistory";

export const dynamic = "force-dynamic";

export default async function SalesPage() {
  const identity = await requireDatabaseIdentity();
  const [workspace,catalogResult,serviceResult]=await Promise.all([
    readDatabaseWorkspace(identity.supabase,identity.user.id,identity.role,{includeSuppliers:false}),
    identity.supabase.rpc("rpc_pos_catalog"),
    identity.supabase.from("services").select("id,sku,name,sale_price,is_active").eq("is_active",true).order("name"),
  ]);
  const catalog=posCatalogPage.safeParse(catalogResult.data);
  const details=workspace.sales.length
    ?await identity.supabase.rpc("rpc_recent_sale_details",{p_sale_ids:workspace.sales.map(sale=>sale.id)})
    :null;
  const sales=workspace.sales.map(sale=>({...sale,lines:details?.data?.[sale.id]??[]}));
  return (
    <div className="space-y-5">
      <header>
        <p className="text-sm font-semibold text-[#247A57]">Supabase de pruebas · stock y cobro confirmados por servidor</p>
        <h1 className="mt-1 font-display text-3xl font-bold text-[#142B24]">Punto de venta</h1>
        <p className="mt-2 text-sm text-gray-600">Busca por artículo, filtra categoría, usa favoritos y confirma el pago en caja.</p>
      </header>
      {workspace.error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">No se pudo leer Supabase. No se registró ninguna venta en modo DEMO.</p>}
      <SalePanel key={identity.user.id} actorId={identity.user.id} initialCatalog={!catalogResult.error&&catalog.success?catalog.data:null} categories={workspace.categories} hasOpenCash={Boolean(workspace.cashSession)} />
      <ServiceSalePanel actorId={identity.user.id} services={serviceResult.data || []} hasOpenCash={Boolean(workspace.cashSession)} />
      {serviceResult.error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-900">No se pudieron cargar servicios desde Supabase. No se usarán datos demo.</p>}
      {details?.error&&<p role="alert">No se pudo cargar el detalle de los tickets. Actualiza la página antes de registrar devoluciones.</p>}
      <SalesHistory actorId={identity.user.id} sales={sales} />
    </div>
  );
}
