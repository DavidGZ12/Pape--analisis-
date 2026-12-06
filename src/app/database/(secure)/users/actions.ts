"use server";
import {revalidatePath} from "next/cache";
import {z} from "zod";
import type {ActionState} from "@/lib/supabase/contracts";
import {requireDatabaseIdentity} from "@/lib/supabase/identity";
import {createSupabaseTestAdmin} from "@/lib/supabase/admin-test";
import {invokeDatabaseRpc} from "@/lib/supabase/repository";
import {retryAuthOperation} from "@/lib/supabase/auth-retry";
const get=(f:FormData,n:string)=>typeof f.get(n)==="string"?String(f.get(n)):"";const idSchema=z.string().uuid();
async function owner(){const i=await requireDatabaseIdentity();if(i.role!=="owner")throw new Error("Solo propietario.");return i}
async function compensate(identity:Awaited<ReturnType<typeof owner>>,admin:ReturnType<typeof createSupabaseTestAdmin>,operationId:string,userId:string){
 await identity.supabase.rpc("rpc_update_user_creation",{p_operation_id:operationId,p_auth_user_id:userId,p_state:"compensation_pending",p_last_error:"Auth/PostgreSQL operation is being compensated"});
 await retryAuthOperation(()=>admin.auth.admin.deleteUser(userId));
 const remaining=await retryAuthOperation(()=>admin.auth.admin.getUserById(userId));
 const profile=await identity.supabase.from("profiles").select("id").eq("id",userId).maybeSingle();
 if(!profile.error&&!profile.data&&(!remaining.data?.user||remaining.error?.status===404)){
  await identity.supabase.rpc("rpc_update_user_creation",{p_operation_id:operationId,p_auth_user_id:userId,p_state:"compensated",p_last_error:null});
  return true;
 }
 return false;
}
async function findRecentlyCreated(admin:ReturnType<typeof createSupabaseTestAdmin>,email:string,startedAt:string){
 for(let page=1;page<=10;page++){
  const result=await retryAuthOperation(()=>admin.auth.admin.listUsers({page,perPage:100}));
  if(result.error||!result.data) return null;
  const found=result.data.users.find(user=>user.email?.toLowerCase()===email&&user.created_at>=startedAt);
  if(found)return found;
  if(result.data.users.length<100)break;
 }
 return null;
}
export async function createUserAction(_s:ActionState,f:FormData):Promise<ActionState>{
 const parsed=z.object({name:z.string().trim().min(1).max(120),email:z.string().trim().email().max(254).transform(x=>x.toLowerCase()),role:z.enum(["seller","admin"]),idempotency_key:idSchema}).safeParse({name:get(f,"name"),email:get(f,"email"),role:get(f,"role"),idempotency_key:get(f,"idempotency_key")});
 if(!parsed.success)return{status:"error",message:"Revisa nombre, correo y rol."};
 const i=await owner(),admin=createSupabaseTestAdmin(),p=parsed.data;
 const begun=await i.supabase.rpc("rpc_begin_user_creation",{p_email:p.email,p_display_name:p.name,p_role:p.role,p_idempotency_key:p.idempotency_key});
 if(begun.error||!begun.data)return{status:"error",message:"No se pudo registrar de forma segura la solicitud de alta."};
 const {data:operation,error:operationError}=await i.supabase.from("user_admin_operations").select("id,state,auth_user_id,created_at").eq("id",begun.data).single();
 if(operationError||!operation)return{status:"error",message:"La solicitud quedó registrada; recarga usuarios para recuperar su estado."};
 if(operation.state==="completed")return{status:"success",message:"Esta misma solicitud ya fue completada; no se creó otra cuenta."};
 if(operation.state==="compensated"||operation.state==="failed")return{status:"error",message:"La solicitud anterior terminó sin alta. Inicia una nueva solicitud."};
 let userId=operation.auth_user_id as string|null;
 if(operation.state==="compensation_pending"&&userId){
  const restored=await compensate(i,admin,operation.id,userId);
  return{status:"error",message:restored?"Alta fallida; Auth y PostgreSQL quedaron compensados. Puedes iniciar una nueva solicitud.":"La compensación sigue pendiente. Reintenta esta solicitud con la misma clave; el perfil permanece bloqueado."};
 }
 let inviteLink="";
 if(operation.state==="started"){
  const invite=await admin.auth.admin.generateLink({type:"invite",email:p.email,options:{data:{name:p.name}}});
  let user=invite.data?.user;
  if(invite.error||!user){user=await findRecentlyCreated(admin,p.email,operation.created_at);}
  if(!user){await i.supabase.rpc("rpc_update_user_creation",{p_operation_id:operation.id,p_auth_user_id:null,p_state:"failed",p_last_error:"Auth did not create or confirm account"});return{status:"error",message:"Supabase Auth no confirmó el alta; no se asignó un perfil."};}
  userId=user.id;inviteLink=invite.data?.properties?.action_link||"";
  const authCreated=await i.supabase.rpc("rpc_update_user_creation",{p_operation_id:operation.id,p_auth_user_id:userId,p_state:"auth_created",p_last_error:null});
  if(authCreated.error){const restored=await compensate(i,admin,operation.id,userId);return{status:"error",message:restored?"No se pudo confirmar la etapa Auth y la cuenta fue compensada.":"La compensación Auth/PostgreSQL quedó pendiente; reintenta con la misma clave."};}
 }else userId??=null;
 if(!userId)return{status:"error",message:"La operación requiere revisión; no se intentó una segunda alta."};
 let state=operation.state;
 if(state==="auth_created"){
  if(p.role==="admin"){
   const roleResult=await i.supabase.rpc("rpc_set_profile_role",{p_profile_id:userId,p_role:"admin",p_idempotency_key:p.idempotency_key});
   if(roleResult.error){const restored=await compensate(i,admin,operation.id,userId);return{status:"error",message:restored?"No se asignó el rol y la cuenta se compensó.":"La compensación está pendiente; reintenta con la misma clave."};}
  }
  const roleSaved=await i.supabase.rpc("rpc_update_user_creation",{p_operation_id:operation.id,p_auth_user_id:userId,p_state:"role_applied",p_last_error:null});
  if(roleSaved.error){const restored=await compensate(i,admin,operation.id,userId);return{status:"error",message:restored?"No se confirmó el rol solicitado y la cuenta se compensó.":"La compensación está pendiente; reintenta con la misma clave."};}
  state="role_applied";
 }
 if(state==="role_applied"){
  const audited=await i.supabase.rpc("rpc_audit_user_admin",{p_action:"user_created",p_target:userId,p_metadata:{email:p.email,role:p.role},p_idempotency_key:p.idempotency_key});
  if(audited.error){const restored=await compensate(i,admin,operation.id,userId);return{status:"error",message:restored?"Falló la auditoría y la cuenta se compensó.":"La compensación quedó pendiente; reintenta con la misma clave."};}
  const done=await i.supabase.rpc("rpc_update_user_creation",{p_operation_id:operation.id,p_auth_user_id:userId,p_state:"completed",p_last_error:null});
  if(done.error){const restored=await compensate(i,admin,operation.id,userId);return{status:"error",message:restored?"No se confirmó el alta y se compensó la cuenta.":"El alta está pendiente de reconciliación; reintenta con la misma clave."};}
 }
 if(!inviteLink){const recovery=await admin.auth.admin.generateLink({type:"recovery",email:p.email});inviteLink=recovery.data?.properties?.action_link||"";}
 revalidatePath("/database/users");return{status:"success",message:inviteLink?"Cuenta creada y auditada. Enlace temporal de acceso: "+inviteLink:"Cuenta creada y auditada; Auth no devolvió enlace temporal, revisa el proveedor de correo local."};
}
export async function setUserRoleAction(_s:ActionState,f:FormData):Promise<ActionState>{
 const p=z.object({profile_id:idSchema,role:z.enum(["seller","admin"])}).safeParse({profile_id:get(f,"profile_id"),role:get(f,"role")});if(!p.success)return{status:"error",message:"Rol o usuario inválido."};const i=await owner();
 const{error}=await invokeDatabaseRpc(i.supabase.rpc("rpc_set_profile_role",{p_profile_id:p.data.profile_id,p_role:p.data.role,p_idempotency_key:crypto.randomUUID()}));
 if(error)return{status:"error",message:"Supabase rechazó el cambio de rol."};revalidatePath("/database/users");return{status:"success",message:"Rol actualizado y auditado."};
}
export async function resetUserAccessAction(_s:ActionState,f:FormData):Promise<ActionState>{
 const p=z.object({profile_id:idSchema}).safeParse({profile_id:get(f,"profile_id")});if(!p.success)return{status:"error",message:"Cuenta inválida."};const i=await owner();const admin=createSupabaseTestAdmin();
 const{data:account,error:lookupError}=await retryAuthOperation(()=>admin.auth.admin.getUserById(p.data.profile_id));
 if(lookupError||account.user?.id!==p.data.profile_id||!account.user.email)return{status:"error",message:"No se encontró el correo autorizado de la cuenta."};
 const email=account.user.email;
 const{data,error}=await admin.auth.admin.generateLink({type:"recovery",email});if(error||!data.properties?.action_link)return{status:"error",message:"No se pudo generar el enlace de recuperación."};
 const{error:ae}=await invokeDatabaseRpc(i.supabase.rpc("rpc_audit_user_admin",{p_action:"password_reset_requested",p_target:p.data.profile_id,p_metadata:{email},p_idempotency_key:crypto.randomUUID()}));
 if(ae)return{status:"error",message:"Falló la auditoría; no se entrega el enlace."};return{status:"success",message:"Enlace de recuperación temporal (solo visible para propietario): "+data.properties.action_link};
}
export async function setUserActiveAction(_s:ActionState,f:FormData):Promise<ActionState>{
 const p=z.object({profile_id:idSchema,email:z.string().email(),active:z.enum(["true","false"])}).safeParse({profile_id:get(f,"profile_id"),email:get(f,"email"),active:get(f,"active")});if(!p.success)return{status:"error",message:"Cuenta inválida."};const i=await owner();const admin=createSupabaseTestAdmin();
 const{data,error}=await i.supabase.from("profiles").select("role").eq("id",p.data.profile_id).single();if(error||!data)return{status:"error",message:"No se encontró el perfil."};if(data.role==="owner")return{status:"error",message:"La cuenta propietaria está protegida contra desactivación."};
 const active=p.data.active==="true";
 if(active){const result=await retryAuthOperation(()=>admin.auth.admin.updateUserById(p.data.profile_id,{ban_duration:"none"}));if(result.error)return{status:"error",message:"Supabase Auth no confirmó la reactivación."}}
 const{error:stateError}=await invokeDatabaseRpc(i.supabase.rpc("rpc_set_profile_active",{p_profile_id:p.data.profile_id,p_is_active:active,p_idempotency_key:crypto.randomUUID()}));
 if(stateError){if(active)await retryAuthOperation(()=>admin.auth.admin.updateUserById(p.data.profile_id,{ban_duration:"876000h"}));return{status:"error",message:"La base de datos rechazó el cambio; se conservó el acceso bloqueado."}}
 if(!active){const result=await retryAuthOperation(()=>admin.auth.admin.updateUserById(p.data.profile_id,{ban_duration:"876000h"}));if(result.error)return{status:"error",message:"La base de datos ya bloquea el perfil; Auth no confirmó el bloqueo adicional."}}
 revalidatePath("/database/users");return{status:"success",message:"Cuenta actualizada y cambio auditado."};
}
