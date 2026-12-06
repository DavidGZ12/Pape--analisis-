import { redirect } from "next/navigation";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";
import { PurchaseManager } from "./PurchaseManager";

export const dynamic="force-dynamic";

export default async function PurchasesPage(){
 const identity=await requireDatabaseIdentity();
 if(identity.role==="seller")redirect("/database?reason=forbidden");
 const [products,suppliers]=await Promise.all([
  identity.supabase.from("products").select("id,sku,name,unit").eq("is_active",true).order("name"),
  identity.supabase.from("suppliers").select("id,name").order("name")
 ]);
 if(products.error||suppliers.error)return <section role="alert" className="rounded-xl bg-red-50 p-5 text-sm text-red-900">No se pudieron consultar productos o proveedores en Supabase. No se guardaron cambios localmente.</section>;
 return <PurchaseManager products={products.data||[]} suppliers={suppliers.data||[]}/>;
}
