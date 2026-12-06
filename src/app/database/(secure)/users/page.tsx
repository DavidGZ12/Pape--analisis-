import {redirect} from "next/navigation";
import {requireDatabaseIdentity} from "@/lib/supabase/identity";
import {createSupabaseTestAdmin} from "@/lib/supabase/admin-test";
import {UserManager} from "./UserManager";
export const dynamic="force-dynamic";
export default async function UsersPage(){
 const identity=await requireDatabaseIdentity();if(identity.role!=="owner")redirect("/database");
 const result=await (async()=>{
  try{
   const [{data:profiles,error:pError},{data:authData,error:aError},{data:activities,error:activityError}]=await Promise.all([
    identity.supabase.from("profiles").select("id,display_name,role,created_at").order("created_at"),
    createSupabaseTestAdmin().auth.admin.listUsers({page:1,perPage:100}),
    identity.supabase.from("audit_log").select("id,actor_id,action,row_id,created_at").eq("table_name","profiles").order("created_at",{ascending:false}).limit(100)
   ]);
   if(pError||aError||activityError)return{ok:false as const,reason:"query" as const};
   return{ok:true as const,profiles:profiles||[],users:authData.users||[],activities:activities||[]};
  }catch{return{ok:false as const,reason:"configuration" as const};}
 })();
 if(!result.ok)return <p role="alert" className="rounded-xl bg-amber-50 p-4 text-amber-950">{result.reason==="query"?"No se pudo consultar la administración de cuentas.":"Requiere SUPABASE_TEST_SERVICE_ROLE_KEY en el servidor local aislado. No se usará DEMO ni producción."}</p>;
 const rows=result.profiles.map(p=>{const u=result.users.find(x=>x.id===p.id);return{id:p.id,display_name:p.display_name,role:p.role,email:u?.email||"",active:!u?.banned_until}});
 return <div className="space-y-5"><header><p className="text-sm font-semibold text-[#247A57]">Solo propietario · Supabase local de pruebas</p><h1 className="font-display text-3xl font-bold text-[#142B24]">Usuarios y cuentas</h1><p className="mt-2 text-sm text-gray-600">Roles conforme a la matriz vigente. La clave administrativa existe solo en servidor y el alta pública sigue deshabilitada.</p></header><UserManager users={rows}/><section className="rounded-2xl border bg-white p-5"><h2 className="font-display text-lg font-bold">Actividad de cuentas</h2><div className="mt-3 divide-y">{result.activities.map(x=><p key={x.id} className="py-2 text-sm">{new Date(x.created_at).toLocaleString("es-MX",{timeZone:"America/Mexico_City"})} · {x.action} · actor {x.actor_id||"sistema"} · cuenta {x.row_id||"—"}</p>)}{!result.activities.length&&<p className="py-3 text-sm text-gray-500">Sin actividad administrativa registrada.</p>}</div></section></div>
}
