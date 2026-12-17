import { requireDatabaseIdentity } from "@/lib/supabase/identity";
import { readWorkspaceCatalog } from "@/lib/supabase/read-workspace-catalog";
import { CatalogManager } from "./CatalogManager";

export const dynamic="force-dynamic";

export default async function CatalogPage() {
  const identity=await requireDatabaseIdentity();
  const canManage=identity.role!=="seller";
  const [catalog,categories,suppliers,movements]=await Promise.all([
    readWorkspaceCatalog(identity,{mode:"catalog",query:"",page:0}),
    identity.supabase.from("categories").select("id,name").order("name"),
    canManage?identity.supabase.from("suppliers").select("id,name").order("name"):Promise.resolve({data:[],error:null}),
    canManage?identity.supabase.from("stock_movements")
      .select("id,product_id,kind,quantity,note,created_at,products(name)")
      .order("created_at",{ascending:false}).order("id",{ascending:false}).limit(50):Promise.resolve({data:[],error:null}),
  ]);
  const error=categories.error||suppliers.error||movements.error;
  if(error)return <section role="alert">No se pudo consultar el catálogo en Supabase. Vuelve a cargar.</section>;
  return <CatalogManager role={identity.role} initialCatalog={catalog}
    categories={categories.data??[]} suppliers={suppliers.data??[]}
    movements={(movements.data??[]).map(({products,...movement})=>({
      ...movement,product_name:(products as unknown as {name:string}|null)?.name??"Artículo",
    }))} />;
}
