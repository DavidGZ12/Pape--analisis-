import { redirect } from "next/navigation";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";
import { ServiceManager } from "./ServiceManager";

export const dynamic = "force-dynamic";

export default async function ServicesPage() {
  const identity = await requireDatabaseIdentity();
  if (identity.role === "seller") redirect("/database/sales");
  const { data, error } = await identity.supabase.from("services")
    .select("id,sku,name,sale_price,is_active").order("name");
  if (error) return <section role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-900">No se pudo consultar la lista de servicios de Supabase. No se guardaron cambios localmente.</section>;
  return <div className="space-y-5">
    <header>
      <p className="text-sm font-semibold text-[#247A57]">Supabase de pruebas · servicios sin inventario</p>
      <h1 className="mt-1 font-display text-3xl font-bold text-[#142B24]">Servicios</h1>
      <p className="mt-2 text-sm text-gray-600">Administra impresiones, copias, enmicados y otros servicios que no descuentan existencias.</p>
    </header>
    <ServiceManager services={data || []} />
  </div>;
}
