"use server";
import {redirect} from "next/navigation";
import {z} from "zod";
import {requireDatabaseIdentity} from "@/lib/supabase/identity";

const input=z.object({
 product:z.string().uuid(),supplier:z.string().uuid(),key:z.string().uuid(),
 from:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),to:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
 lead:z.coerce.number().int().min(1).max(365),safety:z.string().regex(/^\d{1,11}(\.\d{1,3})?$/),
 reason:z.string().trim().min(1).max(200),
});
export async function saveSupply(data:FormData) {
 const identity=await requireDatabaseIdentity();
 if(identity.role==="seller")redirect("/database/inventory-intelligence");
 const parsed=input.safeParse(Object.fromEntries(data));
 if(!parsed.success)redirect("/database/inventory-intelligence?settings=invalid");
 const {product,supplier,lead,safety,reason,key,from,to}=parsed.data;
 const {error}=await identity.supabase.rpc("rpc_save_supply_parameters",{
  p_product:product,p_supplier:supplier,p_lead:lead,p_safety:safety,p_reason:reason,p_key:key,
 });
 const query=new URLSearchParams({product,supplier,from,to,result:error?"error":"saved"});
 redirect("/database/inventory-intelligence/supply?"+query);
}
