"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionState } from "@/lib/supabase/contracts";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";
import { invokeDatabaseRpc } from "@/lib/supabase/repository";
const uuid=z.string().uuid();
const formText=(f:FormData,n:string)=>typeof f.get(n)==="string"?String(f.get(n)):"";
export async function createServiceSaleAction(_previous:ActionState,form:FormData):Promise<ActionState>{
 let items:unknown;try{items=JSON.parse(formText(form,"items"))}catch{return{status:"error",message:"El servicio no tiene un formato válido."}}
 const parsed=z.object({items:z.array(z.object({service_id:uuid,quantity:z.string().regex(/^(?:0|[1-9]\d{0,10})(?:\.\d{1,3})?$/).refine(v=>Number(v)>0)})).min(1).max(100),payment_method:z.enum(["cash","card","transfer"]),idempotency_key:uuid}).safeParse({items,payment_method:formText(form,"payment_method"),idempotency_key:formText(form,"idempotency_key")});
 if(!parsed.success)return{status:"error",message:"Selecciona un servicio y cantidad válida."};
 const identity=await requireDatabaseIdentity();
 if(form.get("recovery_actor")!==identity.user.id)return {status:"error",message:"Vuelve a iniciar sesión con la cuenta original."};
 const{data,error}=await invokeDatabaseRpc(identity.supabase.rpc("rpc_create_service_sale",{p_items:parsed.data.items,p_payment_method:parsed.data.payment_method,p_idempotency_key:parsed.data.idempotency_key}));
 if(error)return{status:"error",message:"Supabase no confirmó el servicio. No se guardó en DEMO; reintenta con la misma clave.",idempotencyKey:parsed.data.idempotency_key};
 revalidatePath("/database/sales");revalidatePath("/database");return{status:"success",message:"Servicio cobrado en Supabase. Folio: "+String(data)};
}
export async function processServiceReturnAction(_previous:ActionState,form:FormData):Promise<ActionState>{
 const parsed=z.object({sale_id:uuid,sale_item_id:uuid,quantity:z.string().regex(/^(?:0|[1-9]\d{0,10})(?:\.\d{1,3})?$/).refine(v=>Number(v)>0),reason:z.string().trim().min(3).max(240),idempotency_key:uuid}).safeParse(Object.fromEntries(["sale_id","sale_item_id","quantity","reason","idempotency_key"].map(k=>[k,formText(form,k)])));
 if(!parsed.success)return{status:"error",message:"Revisa cantidad y motivo de devolución."};
 const identity=await requireDatabaseIdentity();
 if(form.get("recovery_actor")!==identity.user.id)return {status:"error",message:"Vuelve a iniciar sesión con la cuenta original."};
 const{error}=await invokeDatabaseRpc(identity.supabase.rpc("rpc_process_service_return",{p_sale_id:parsed.data.sale_id,p_sale_item_id:parsed.data.sale_item_id,p_quantity:parsed.data.quantity,p_reason:parsed.data.reason,p_idempotency_key:parsed.data.idempotency_key}));
 if(error)return{status:"error",message:"Supabase rechazó la devolución. No hubo guardado local; reintenta con la misma clave.",idempotencyKey:parsed.data.idempotency_key};
 revalidatePath("/database/sales");revalidatePath("/database/cash");return{status:"success",message:"Devolución parcial de servicio registrada sin movimiento de stock."};
}
