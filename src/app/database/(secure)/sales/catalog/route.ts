import {requireDatabaseIdentity} from "@/lib/supabase/identity";
import {posCatalogFilters,posCatalogPage} from "@/lib/supabase/pos-catalog";

export const dynamic="force-dynamic";

export async function GET(request:Request){
  const headers={"Cache-Control":"private, no-store"};
  const filters=posCatalogFilters.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if(!filters.success)return Response.json({error:"Filtros inválidos."},{status:400,headers});
  const {supabase}=await requireDatabaseIdentity();
  const {query,category,favorites,page}=filters.data;
  try{
    const result=await supabase.rpc("rpc_pos_catalog",{
      p_query:query,p_category:category??null,p_favorites:favorites==="1",p_page:page,
    }).abortSignal(request.signal);
    if(result.error)return Response.json({error:"Catálogo no disponible."},{
      status:result.error.code==="42501"?403:503,headers,
    });
    const parsed=posCatalogPage.safeParse(result.data);
    if(!parsed.success)return Response.json({error:"Catálogo no disponible."},{status:503,headers});
    return Response.json(parsed.data,{headers});
  }catch{
    return Response.json({error:"Catálogo no disponible."},{status:503,headers});
  }
}
