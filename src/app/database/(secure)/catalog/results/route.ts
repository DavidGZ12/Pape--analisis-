import { requireDatabaseIdentity } from "@/lib/supabase/identity";
import { readWorkspaceCatalog } from "@/lib/supabase/read-workspace-catalog";
import { workspaceFilters } from "@/lib/supabase/workspace-catalog";

export async function GET(request: Request) {
  const headers={"Cache-Control":"private, no-store"};
  const filters=workspaceFilters.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if(!filters.success)return Response.json({error:"Filtros inválidos."},{status:400,headers});
  const identity=await requireDatabaseIdentity();
  try {
    const catalog=await readWorkspaceCatalog(identity,filters.data,request.signal);
    if(catalog)return Response.json(catalog,{headers});
  } catch {
    // The caller may recover after a cancelled or disconnected request.
  }
  return Response.json({error:"Catálogo no disponible."},{status:503,headers});
}
