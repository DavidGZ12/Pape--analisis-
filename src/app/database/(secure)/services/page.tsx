import { redirect } from "next/navigation";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";
import { ServiceManager } from "./ServiceManager";
export const dynamic="force-dynamic";
export default async function ServicesPage(){
 const identity=await requireDatabaseIdentity();if(identity.role==="seller")redirect("/database/sales");
 const [services,costs]=await Promise.all([
  identity.supabase.from("services").select("id,sku,name,sale_price,is_active").order("name"),
  identity.supabase.from("service_cost_settings").select("service_id,unit_cost,notes")
 ]);
 if(services.error||costs.error)return <section role="alert" className="rounded-xl bg-red-50 p-5 text-sm text-red-900">No se pudo consultar el catálogo/costos directos de servicios en Supabase.</section>;
 const rows=(services.data||[]).map(s=>{const cost=(costs.data||[]).find(c=>c.service_id===s.id);return{...s,unit_cost:cost?.unit_cost??null,cost_notes:cost?.notes??null}});
 return <div className="space-y-5"><header><p className="text-sm font-semibold text-[#247A57]">Supabase de pruebas · servicios sin afectación de stock</p><h1 className="mt-1 font-display text-3xl font-bold text-[#142B24]">Servicios</h1><p className="mt-2 text-sm text-gray-600">Define costos directos opcionales. Si quedan vacíos, el sistema marca la rentabilidad como no definida; los consumibles no se descuentan de inventario.</p></header><ServiceManager services={rows}/></div>
}
