import { redirect } from "next/navigation";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";
import { readWorkspaceCatalog } from "@/lib/supabase/read-workspace-catalog";
import { SupplierManager } from "./SupplierManager";

export const dynamic="force-dynamic";

export default async function SuppliersPage(){
 const identity=await requireDatabaseIdentity();
 if(identity.role==="seller")redirect("/database?reason=forbidden");
 const [suppliers,products,prices]=await Promise.all([
  identity.supabase.from("suppliers").select("id,name,phone,email,notes").order("name"),
  readWorkspaceCatalog(identity),
  identity.supabase.from("supplier_product_prices").select("id,supplier_id,product_id,purchase_unit,units_per_purchase,package_cost,base_unit_cost,created_at,products(name)").order("created_at",{ascending:false}).limit(100)
 ]);
 if(suppliers.error||prices.error)return <section role="alert" className="rounded-xl bg-red-50 p-5 text-sm text-red-900">No se pudieron consultar proveedores en Supabase. No se guardaron cambios localmente.</section>;
 return <SupplierManager suppliers={suppliers.data||[]} initialCatalog={products} prices={(prices.data??[]).map(({products,...row})=>({
   ...row,product_name:(products as unknown as {name:string}|null)?.name??"Producto",
 }))}/>;
}
