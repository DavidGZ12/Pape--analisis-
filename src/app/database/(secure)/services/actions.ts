"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionState } from "@/lib/supabase/contracts";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";
import { invokeDatabaseRpc } from "@/lib/supabase/repository";

const serviceSchema = z.object({
  id: z.union([z.literal(""), z.string().uuid()]),
  sku: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/),
  name: z.string().trim().min(1).max(120),
  sale_price: z.string().regex(/^(?:0|[1-9]\d{0,9})(?:\.\d{1,4})?$/),
  is_active: z.enum(["true", "false"])
});
const formText = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

export async function saveServiceAction(_previous: ActionState, form: FormData): Promise<ActionState> {
  const parsed = serviceSchema.safeParse({
    id: formText(form, "id"),
    sku: formText(form, "sku"),
    name: formText(form, "name"),
    sale_price: formText(form, "sale_price"),
    is_active: formText(form, "is_active")
  });
  if (!parsed.success) return { status: "error", message: "Revisa clave, nombre y precio del servicio." };
  const identity = await requireDatabaseIdentity();
  if (identity.role === "seller") return { status: "error", message: "Solo administración puede configurar servicios." };
  const { error } = await invokeDatabaseRpc(identity.supabase.rpc("rpc_save_service", {
    p_id: parsed.data.id || null,
    p_sku: parsed.data.sku,
    p_name: parsed.data.name,
    p_sale_price: parsed.data.sale_price,
    p_is_active: parsed.data.is_active === "true"
  }));
  if (error) return { status: "error", message: "Supabase rechazó el cambio de servicio. Revisa si la clave ya está registrada." };
  revalidatePath("/database/services");
  revalidatePath("/database/sales");
  return { status: "success", message: "Servicio guardado en Supabase." };
}
