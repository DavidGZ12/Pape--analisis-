"use server";
import Decimal from "decimal.js";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionState } from "@/lib/supabase/contracts";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";
import { invokeDatabaseRpc } from "@/lib/supabase/repository";

const uuid=z.string().uuid();
const decimalText=z.string().regex(/^(?:0|[1-9]\d{0,11})(?:\.\d{1,4})?$/);
const packageCost=z.string().regex(/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/);
const request=z.object({
 supplier_id:uuid,payment_method:z.enum(["cash","card","transfer"]),idempotency_key:uuid,
 items:z.array(z.object({product_id:uuid,purchase_unit:z.string().trim().min(1).max(32),package_quantity:decimalText,units_per_purchase:decimalText,package_cost:packageCost})).min(1).max(100)
 }).superRefine((data,ctx)=>{
  const seen=new Set<string>();
  data.items.forEach((line,index)=>{
   if(seen.has(line.product_id))ctx.addIssue({code:"custom",path:["items",index,"product_id"],message:"Cada SKU debe aparecer una vez en esta compra."});
   seen.add(line.product_id);
   if(new Decimal(line.package_quantity).lte(0)||new Decimal(line.units_per_purchase).lte(0)||new Decimal(line.units_per_purchase).decimalPlaces()>3)
    ctx.addIssue({code:"custom",path:["items",index],message:"Cantidad de paquete y equivalencia deben ser mayores que cero."});
  });
 });
const maxQty=new Decimal("99999999999.999");
const maxCost=new Decimal("9999999999.9999");
const maxTotal=new Decimal("999999999999.99");

export async function receiveMultiPurchaseAction(_prev:ActionState,form:FormData):Promise<ActionState>{
 let raw:unknown;
 try{raw=JSON.parse(String(form.get("items")||""))}catch{return{status:"error",message:"La compra no tiene un formato válido."}}
 const parsed=request.safeParse({supplier_id:form.get("supplier_id"),payment_method:form.get("payment_method"),idempotency_key:form.get("idempotency_key"),items:raw});
 if(!parsed.success)return{status:"error",message:"Revisa proveedor, partidas, unidades por presentación y costos."};
 const lines=[];
 let total=new Decimal(0);
 for(const line of parsed.data.items){
  const quantity=new Decimal(line.package_quantity).mul(line.units_per_purchase);
  const unitCost=new Decimal(line.package_cost).div(line.units_per_purchase).toDecimalPlaces(4,Decimal.ROUND_HALF_UP);
  if(quantity.gt(maxQty)||quantity.decimalPlaces()>3||unitCost.gt(maxCost))return{status:"error",message:"Una partida excede los límites permitidos."};
  total=total.plus(unitCost.mul(quantity).toDecimalPlaces(2,Decimal.ROUND_HALF_UP));
  if(total.gt(maxTotal))return{status:"error",message:"El total de compra excede el límite permitido."};
  lines.push({product_id:line.product_id,purchase_unit:line.purchase_unit,package_quantity:line.package_quantity,units_per_purchase:line.units_per_purchase,package_cost:line.package_cost});
 }
 const identity=await requireDatabaseIdentity();
 if(form.get("recovery_actor")!==identity.user.id)return {status:"error",message:"Vuelve a iniciar sesión con la cuenta original."};
 if(identity.role==="seller")return{status:"error",message:"Solo administración puede registrar compras."};
 const {data,error}=await invokeDatabaseRpc(identity.supabase.rpc("rpc_receive_purchase_packages",{
  p_supplier_id:parsed.data.supplier_id,p_items:lines,p_payment_method:parsed.data.payment_method,
  p_idempotency_key:parsed.data.idempotency_key
 }));
 if(error)return{status:"error",message:"No se confirmó la compra. No se guardó en DEMO LOCAL; reintenta con la misma clave de solicitud.",idempotencyKey:parsed.data.idempotency_key};
 revalidatePath("/database/purchases");revalidatePath("/database/catalog");revalidatePath("/database");
 return{status:"success",message:"Compra recibida y existencias/costo promedio actualizados. Folio: "+String(data)};
}
