import { requireDatabaseIdentity } from "@/lib/supabase/identity";
import { CatalogManager } from "./CatalogManager";

export const dynamic="force-dynamic";

export default async function CatalogPage() {
  const identity=await requireDatabaseIdentity();
  const canManage=identity.role!=="seller";
  const [products,categories,suppliers,costs,movements]=await Promise.all([
    identity.supabase.from("products").select("id,sku,name,stock,sale_price,min_stock,unit,is_active,is_favorite,image_url,category_id,supplier_id").order("name"),
    identity.supabase.from("categories").select("id,name").order("name"),
    identity.supabase.from("suppliers").select("id,name").order("name"),
    canManage?identity.supabase.from("product_costs").select("product_id,average_cost"):Promise.resolve({data:[],error:null}),
    canManage?identity.supabase.from("stock_movements").select("id,product_id,kind,quantity,note,created_at").order("created_at",{ascending:false}).limit(50):Promise.resolve({data:[],error:null})
  ]);
  const error=products.error||categories.error||suppliers.error||costs.error||movements.error;
  return error?<section role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-900">No se pudo consultar el catálogo en Supabase. No se guardó ningún cambio local. Verifica la conexión y vuelve a cargar.</section>:<CatalogManager
    role={identity.role}
    products={(products.data||[]).map(p=>({...p,average_cost:(costs.data||[]).find(c=>c.product_id===p.id)?.average_cost??null}))}
    categories={categories.data||[]}
    suppliers={suppliers.data||[]}
    movements={movements.data||[]}
  />;
}
