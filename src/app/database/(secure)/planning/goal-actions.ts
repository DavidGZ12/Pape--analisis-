"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";

const money=z.string().regex(/^\d{1,12}(\.\d{1,2})?$/);
const goal=z.object({
  month:z.string().regex(/^(20\d{2}|2100)-(0[1-9]|1[0-2])$/),
  sales:money,profit:money,margin:money.refine(value=>Number(value)<=100),
  requestKey:z.string().uuid(),
  reason:z.string().trim().min(1).max(200),
});
export async function saveGoal(data:FormData) {
  const identity=await requireDatabaseIdentity();
  if(identity.role==="seller") redirect("/database/planning");
  const parsed=goal.safeParse(Object.fromEntries(data));
  if(!parsed.success) redirect("/database/planning?goal=invalid");
  const input=parsed.data;
  const {error}=await identity.supabase.rpc("rpc_save_monthly_goal_once",{
    p_month:input.month+"-01",p_sales:input.sales,p_profit:input.profit,
    p_margin:input.margin,p_reason:input.reason,p_request_key:input.requestKey,
  });
  redirect("/database/planning?month="+input.month+"&goal="+(error?"error":"saved"));
}
