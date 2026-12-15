import { appendFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
const url=process.env.SUPABASE_TEST_URL,anon=process.env.SUPABASE_TEST_ANON_KEY,key=process.env.SUPABASE_TEST_SERVICE_ROLE_KEY;
const ownerEmail=process.env.PLB_E2E_OWNER_EMAIL,ownerPassword=process.env.PLB_E2E_OWNER_PASSWORD,file=process.env.GITHUB_ENV;
if(!url||!anon||!key||!ownerEmail||!ownerPassword||!file)throw new Error("Faltan variables de Supabase local/E2E; no se crean usuarios.");
const admin=createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false}});
const owner=createClient(url,anon,{auth:{autoRefreshToken:false,persistSession:false}});
const signed=await owner.auth.signInWithPassword({email:ownerEmail,password:ownerPassword});
if(signed.error||!signed.data.user)throw new Error("No inició sesión el propietario efímero.");
const rows=[];
for(const role of ["admin","seller","inactive","stress","recovery","benchref","benchcand","recoverchromium","recoverfirefox","recoverwebkit","catalog","chromium","firefox","webkit",...Array.from({length:20},(_,index)=>"vu"+(index+1))]){
 const email="plb-e2e-"+role+"-"+randomUUID()+"@example.test";
 const password="PLB-E2E-"+randomUUID()+"!";
 const created=await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{name:"Prueba "+role}});
 if(created.error||!created.data.user)throw new Error("No se creó el usuario efímero "+role);
 if(role!=="seller"){
  const changed=await owner.rpc("rpc_set_profile_role",{p_profile_id:created.data.user.id,p_role:"admin",p_idempotency_key:randomUUID()});
  if(changed.error)throw new Error("No se asignó rol administrativo de prueba.");
 }
 rows.push({role,email,password});
}
for(const item of rows){appendFileSync(file,"PLB_E2E_"+item.role.toUpperCase()+"_EMAIL="+item.email+"\nPLB_E2E_"+item.role.toUpperCase()+"_PASSWORD="+item.password+"\n");}
for(const item of rows)process.stdout.write("::add-mask::"+item.password+"\n");
process.stdout.write("Usuarios de navegador efímeros preparados para roles admin y seller.\n");
