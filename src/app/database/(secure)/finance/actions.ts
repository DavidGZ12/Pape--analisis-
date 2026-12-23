"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionState } from "@/lib/supabase/contracts";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";
import { invokeDatabaseRpc } from "@/lib/supabase/repository";

const schema=z.object({
 kind:z.enum(["operating_expense","other_income","capital_contribution","owner_withdrawal","equipment_investment"]),
 category:z.string().trim().min(1).max(80), description:z.string().trim().min(1).max(240),
 amount:z.string().regex(/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/).refine(v=>Number(v)>0),
 payment_method:z.enum(["cash","card","transfer"]), occurred_on:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
 reference:z.string().trim().max(120), receipt_url:z.union([z.literal(""),z.string().url().max(2048)]),
 idempotency_key:z.string().uuid()
});
const get=(f:FormData,k:string)=>typeof f.get(k)==="string"?String(f.get(k)):"";
export async function recordFinancialEntryAction(_state:ActionState,form:FormData):Promise<ActionState>{
 const parsed=schema.safeParse(Object.fromEntries(["kind","category","description","amount","payment_method","occurred_on","reference","receipt_url","idempotency_key"].map(k=>[k,get(form,k)])));
 if(!parsed.success)return{status:"error",message:"Revisa fecha, categoría, concepto, importe y método de pago."};
 const identity=await requireDatabaseIdentity();
 if(form.get("recovery_actor")!==identity.user.id)return {status:"error",message:"Vuelve a iniciar sesión con la cuenta original."};
 if(identity.role==="seller")return{status:"error",message:"No tienes permiso para registrar movimientos financieros."};
 const {error}=await invokeDatabaseRpc(identity.supabase.rpc("rpc_record_financial_entry_v2",{
  p_kind:parsed.data.kind,p_category:parsed.data.category,p_description:parsed.data.description,
  p_amount:parsed.data.amount,p_payment_method:parsed.data.payment_method,p_occurred_on:parsed.data.occurred_on,
  p_reference:parsed.data.reference,p_receipt_url:parsed.data.receipt_url,p_idempotency_key:parsed.data.idempotency_key
 }));
 if(error)return{status:"error",message:"Supabase no confirmó el movimiento; no se guardó en DEMO. Reintenta con la misma solicitud.",idempotencyKey:parsed.data.idempotency_key};
 for(const path of ["/database/income","/database/expenses","/database/investments","/database/capital","/database/cash","/database"])revalidatePath(path);
 return{status:"success",message:"Movimiento guardado y auditado en Supabase."};
}

export async function correctFinancialEntryAction(_state:ActionState,form:FormData):Promise<ActionState>{
 const parsed=z.object({entry_id:z.string().uuid(),amount:z.string().regex(/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/).refine(v=>Number(v)>0),category:z.string().trim().min(1).max(80),description:z.string().trim().min(1).max(240),occurred_on:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),reason:z.string().trim().min(3).max(240),idempotency_key:z.string().uuid()}).safeParse(Object.fromEntries(["entry_id","amount","category","description","occurred_on","reason","idempotency_key"].map(k=>[k,get(form,k)])));
 if(!parsed.success)return{status:"error",message:"Revisa los datos y el motivo de corrección."};
 const identity=await requireDatabaseIdentity();if(identity.role==="seller")return{status:"error",message:"Solo administración puede corregir movimientos."};
 const{error}=await invokeDatabaseRpc(identity.supabase.rpc("rpc_correct_financial_entry",{p_entry_id:parsed.data.entry_id,p_amount:parsed.data.amount,p_category:parsed.data.category,p_description:parsed.data.description,p_occurred_on:parsed.data.occurred_on,p_reason:parsed.data.reason,p_idempotency_key:parsed.data.idempotency_key}));
 if(error)return{status:"error",message:"No se confirmó la corrección. El historial original permanece intacto."};
 for(const path of ["/database/income","/database/expenses","/database/investments","/database/capital","/database/cash"])revalidatePath(path);
 return{status:"success",message:"Corrección agregada; el movimiento original permanece en el historial."};
}
