"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionState } from "@/lib/supabase/contracts";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";
import { invokeDatabaseRpc } from "@/lib/supabase/repository";

const uuid = z.string().uuid();
const quantity = z.string().regex(/^(?:0|[1-9]\d{0,10})(?:\.\d{1,3})?$/).refine((value) => Number(value) > 0);
const formText = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

export async function createServiceSaleAction(_previous: ActionState, form: FormData): Promise<ActionState> {
  let items: unknown;
  try { items = JSON.parse(formText(form, "items")); }
  catch { return { status: "error", message: "El servicio no tiene un formato válido." }; }
  const parsed = z.object({
    items: z.array(z.object({ service_id: uuid, quantity })).min(1).max(100),
    payment_method: z.enum(["cash", "card", "transfer"]),
    idempotency_key: uuid
  }).safeParse({
    items,
    payment_method: formText(form, "payment_method"),
    idempotency_key: formText(form, "idempotency_key")
  });
  if (!parsed.success) return { status: "error", message: "Selecciona un servicio y una cantidad válida." };
  const identity = await requireDatabaseIdentity();
  const { data, error } = await invokeDatabaseRpc(identity.supabase.rpc("rpc_create_service_sale", {
    p_items: parsed.data.items,
    p_payment_method: parsed.data.payment_method,
    p_idempotency_key: parsed.data.idempotency_key
  }));
  if (error) return { status: "error", message: "Supabase no confirmó el servicio. No se guardó en DEMO LOCAL; reintenta con la misma solicitud." };
  revalidatePath("/database/sales");
  revalidatePath("/database");
  return { status: "success", message: "Servicio cobrado en Supabase. Folio: " + String(data) };
}
