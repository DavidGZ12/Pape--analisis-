"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionState } from "@/lib/supabase/contracts";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";
import { invokeDatabaseRpc } from "@/lib/supabase/repository";

const serviceSchema=z.object({id:z.union([z.literal(""),z.string().uuid()]),sku:z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/),name:z.string().trim().min(1).max(120),sale_price:z.string().regex(/^(?:0|[1-9]\d{0,9})(?:\.\d{1,4})?$/),is_active:z.enum(["true","false"]),unit_cost:z.union([z.literal(""),z.string().regex(/^(?:0|[1-9]\d{0,9})(?:\.\d{1,4})?$/)]),cost_notes:z.string().trim().max(240),idempotency_key:z.string().uuid()});
const formText=(f:FormData,n:string)=>typeof f.get(n)==="string"?String(f.get(n)):"";
export async function saveServiceAction(_previous:ActionState,form:FormData):Promise<ActionState>{
 const parsed=serviceSchema.safeParse(Object.fromEntries(["id","sku","name","sale_price","is_active","unit_cost","cost_notes","idempotency_key"].map(k=>[k,formText(form,k)])));
 if(!parsed.success)return{status:"error",message:"Revisa clave, nombre, precio y costo directo del servicio."};
 const identity=await requireDatabaseIdentity();if(identity.role==="seller")return{status:"error",message:"Solo administración puede configurar servicios."};
 const{error}=await invokeDatabaseRpc(identity.supabase.rpc("rpc_save_service",{p_id:parsed.data.id||null,p_sku:parsed.data.sku,p_name:parsed.data.name,p_sale_price:parsed.data.sale_price,p_is_active:parsed.data.is_active==="true",p_unit_cost:parsed.data.unit_cost===""?null:parsed.data.unit_cost,p_cost_notes:parsed.data.cost_notes,p_idempotency_key:parsed.data.idempotency_key}));
 if(error)return{status:"error",message:"Supabase rechazó el cambio. No hubo guardado local; conserva la misma clave al reintentar.",idempotencyKey:parsed.data.idempotency_key};
 revalidatePath("/database/services");revalidatePath("/database/sales");return{status:"success",message:"Servicio y costo directo actualizados. Las ventas históricas conservan sus snapshots."};
}
