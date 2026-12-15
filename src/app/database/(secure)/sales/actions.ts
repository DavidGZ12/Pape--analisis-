"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionState } from "@/lib/supabase/contracts";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";
import { invokeDatabaseRpc } from "@/lib/supabase/repository";

const uuid = z.string().uuid();
const decimalQuantity = z.string().regex(/^(?:0|[1-9]\d{0,10})(?:\.\d{1,3})?$/);
const reason = z.string().trim().min(3).max(240);
const formText = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

export async function cancelSaleAction(_previous: ActionState, form: FormData): Promise<ActionState> {
  const parsed = z.object({ sale_id: uuid, reason, idempotency_key: uuid }).safeParse({
    sale_id: formText(form, "sale_id"),
    reason: formText(form, "reason"),
    idempotency_key: formText(form, "idempotency_key")
  });
  if (!parsed.success) return { status: "error", message: "Revisa el motivo de cancelación." };
  const identity = await requireDatabaseIdentity();
  if(form.get("recovery_actor")!==identity.user.id)return {status:"error",message:"Vuelve a iniciar sesión con la cuenta original."};
  const { error } = await invokeDatabaseRpc(identity.supabase.rpc("rpc_cancel_sale", {
    p_sale_id: parsed.data.sale_id,
    p_reason: parsed.data.reason,
    p_idempotency_key: parsed.data.idempotency_key
  }));
  if (error) return { status: "error", message: "Supabase no confirmó la cancelación. No se guardó en DEMO LOCAL; reintenta con la misma solicitud." };
  revalidatePath("/database/sales");
  revalidatePath("/database");
  return { status: "success", message: "Venta cancelada y auditada por Supabase." };
}

export async function processReturnAction(_previous: ActionState, form: FormData): Promise<ActionState> {
  let items: unknown;
  try {
    items = JSON.parse(formText(form, "items"));
  } catch {
    return { status: "error", message: "La devolución no tiene un formato válido." };
  }
  const parsed = z.object({
    sale_id: uuid,
    reason,
    idempotency_key: uuid,
    items: z.array(z.object({ sale_item_id: uuid, quantity: decimalQuantity })).min(1).max(100)
  }).safeParse({
    sale_id: formText(form, "sale_id"),
    reason: formText(form, "reason"),
    idempotency_key: formText(form, "idempotency_key"),
    items
  });
  if (!parsed.success || parsed.data.items.some((item) => Number(item.quantity) <= 0)) {
    return { status: "error", message: "Selecciona cantidades válidas y un motivo." };
  }
  const identity = await requireDatabaseIdentity();
  if(form.get("recovery_actor")!==identity.user.id)return {status:"error",message:"Vuelve a iniciar sesión con la cuenta original."};
  const { error } = await invokeDatabaseRpc(identity.supabase.rpc("rpc_process_return", {
    p_sale_id: parsed.data.sale_id,
    p_items: parsed.data.items,
    p_reason: parsed.data.reason,
    p_idempotency_key: parsed.data.idempotency_key
  }));
  if (error) return { status: "error", message: "Supabase no confirmó la devolución. No se guardó en DEMO LOCAL; reintenta con la misma solicitud." };
  revalidatePath("/database/sales");
  revalidatePath("/database");
  return { status: "success", message: "Devolución registrada; el servidor validó existencias, importe y caja." };
}
