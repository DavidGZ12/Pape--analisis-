"use server";
import {revalidatePath} from "next/cache";
import {z} from "zod";
import type {ActionState} from "@/lib/supabase/contracts";
import {requireDatabaseIdentity} from "@/lib/supabase/identity";
import {createSupabaseTestAdmin} from "@/lib/supabase/admin-test";
import {invokeDatabaseRpc} from "@/lib/supabase/repository";
const get=(f:FormData,n:string)=>typeof f.get(n)==="string"?String(f.get(n)):"";const idSchema=z.string().uuid();
async function owner(){const i=await requireDatabaseIdentity();if(i.role!=="owner")throw new Error("Solo propietario.");return i}
export async function createUserAction(_s:ActionState,f:FormData):Promise<ActionState>{
 const p=z.object({name:z.string().trim().min(1).max(120),email:z.string().trim().email().max(254),role:z.enum(["seller","admin"]),idempotency_key:idSchema}).safeParse({name:get(f,"name"),email:get(f,"email"),role:get(f,"role"),idempotency_key:get(f,"idempotency_key")});
 if(!p.success)return{status:"error",message:"Revisa nombre, correo y rol."};
 const i=await owner();const admin=createSupabaseTestAdmin();const{data:link,error}=await admin.auth.admin.generateLink({type:"invite",email:p.data.email,options:{data:{name:p.data.name}}});
 if(error||!link.user)return{status:"error",message:"Supabase Auth no pudo crear la cuenta de invitación."};
 if(p.data.role==="admin"){const{error:e}=await invokeDatabaseRpc(i.supabase.rpc("rpc_set_profile_role",{p_profile_id:link.user.id,p_role:"admin",p_idempotency_key:crypto.randomUUID()}));if(e){await admin.auth.admin.deleteUser(link.user.id);return{status:"error",message:"No se pudo asignar el rol; el alta se revirtió."}}}
 const{error:ae}=await invokeDatabaseRpc(i.supabase.rpc("rpc_audit_user_admin",{p_action:"user_created",p_target:link.user.id,p_metadata:{email:p.data.email,role:p.data.role},p_idempotency_key:p.data.idempotency_key}));
 if(ae){await admin.auth.admin.deleteUser(link.user.id);return{status:"error",message:"Falló la auditoría; el alta se revirtió."}}
 revalidatePath("/database/users");return{status:"success",message:link.properties?.action_link?"Cuenta creada. Enlace de invitación: "+link.properties.action_link:"Cuenta creada; no se confirmó el envío de correo."};
}
export async function setUserRoleAction(_s:ActionState,f:FormData):Promise<ActionState>{
 const p=z.object({profile_id:idSchema,role:z.enum(["seller","admin"])}).safeParse({profile_id:get(f,"profile_id"),role:get(f,"role")});if(!p.success)return{status:"error",message:"Rol o usuario inválido."};const i=await owner();
 const{error}=await invokeDatabaseRpc(i.supabase.rpc("rpc_set_profile_role",{p_profile_id:p.data.profile_id,p_role:p.data.role,p_idempotency_key:crypto.randomUUID()}));
 if(error)return{status:"error",message:"Supabase rechazó el cambio de rol."};revalidatePath("/database/users");return{status:"success",message:"Rol actualizado y auditado."};
}
export async function resetUserAccessAction(_s:ActionState,f:FormData):Promise<ActionState>{
 const p=z.object({profile_id:idSchema}).safeParse({profile_id:get(f,"profile_id")});if(!p.success)return{status:"error",message:"Cuenta inválida."};const i=await owner();const admin=createSupabaseTestAdmin();
 const{data:account,error:lookupError}=await admin.auth.admin.getUserById(p.data.profile_id);
 if(lookupError||account.user?.id!==p.data.profile_id||!account.user.email)return{status:"error",message:"No se encontró el correo autorizado de la cuenta."};
 const email=account.user.email;
 const{data,error}=await admin.auth.admin.generateLink({type:"recovery",email});if(error||!data.properties?.action_link)return{status:"error",message:"No se pudo generar el enlace de recuperación."};
 const{error:ae}=await invokeDatabaseRpc(i.supabase.rpc("rpc_audit_user_admin",{p_action:"password_reset_requested",p_target:p.data.profile_id,p_metadata:{email},p_idempotency_key:crypto.randomUUID()}));
 if(ae)return{status:"error",message:"Falló la auditoría; no se entrega el enlace."};return{status:"success",message:"Enlace de recuperación temporal (solo visible para propietario): "+data.properties.action_link};
}
export async function setUserActiveAction(_s:ActionState,f:FormData):Promise<ActionState>{
 const p=z.object({profile_id:idSchema,email:z.string().email(),active:z.enum(["true","false"])}).safeParse({profile_id:get(f,"profile_id"),email:get(f,"email"),active:get(f,"active")});if(!p.success)return{status:"error",message:"Cuenta inválida."};const i=await owner();const admin=createSupabaseTestAdmin();
 const{data,error}=await i.supabase.from("profiles").select("role").eq("id",p.data.profile_id).single();if(error||!data)return{status:"error",message:"No se encontró el perfil."};
 if(data.role==="owner")return{status:"error",message:"La cuenta propietaria está protegida contra desactivación."};
 const active=p.data.active==="true";
 if(active){const{error:authError}=await admin.auth.admin.updateUserById(p.data.profile_id,{ban_duration:"none"});if(authError)return{status:"error",message:"Supabase Auth no confirmó la reactivación."}}
 const{error:stateError}=await invokeDatabaseRpc(i.supabase.rpc("rpc_set_profile_active",{p_profile_id:p.data.profile_id,p_is_active:active,p_idempotency_key:crypto.randomUUID()}));
 if(stateError)return{status:"error",message:"La base de datos rechazó el cambio; se conserva el estado anterior."};
 if(!active){const{error:authError}=await admin.auth.admin.updateUserById(p.data.profile_id,{ban_duration:"876000h"});if(authError)return{status:"error",message:"Perfil bloqueado inmediatamente por base de datos; Supabase Auth no confirmó el bloqueo adicional."}}
 revalidatePath("/database/users");return{status:"success",message:"Cuenta actualizada y cambio auditado."};
}
