"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  cashCloseRequestSchema,
  cashOpenRequestSchema,
  purchaseRequestSchema,
  saleRequestSchema,
  type ActionState
} from "@/lib/supabase/contracts";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";
import { readSupabaseTestConfig } from "@/lib/supabase/public-config";
import { invokeDatabaseRpc } from "@/lib/supabase/repository";

const genericFailure =
  "No se completó la operación en Supabase. No se guardó en DEMO LOCAL; verifica conexión y vuelve a intentar con la misma solicitud.";

function formText(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function rpcFailure(error: { code?: string; message?: string } | null) {
  if (!error) return null;
  const message = error.message || "";
  if (/insufficient stock/i.test(message))
    return "Existencia insuficiente para completar la venta.";
  if (/open a cash session/i.test(message))
    return "Abre una sesión de caja antes de esta operación.";
  if (/not authorized|only an owner|administrator/i.test(message)) {
    return "Tu perfil no tiene permiso para esta operación.";
  }
  if (/already open|already closed/i.test(message)) return message;
  return genericFailure;
}

export async function signInAction(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  if (!readSupabaseTestConfig()) {
    return { status: "error", message: "El entorno Supabase de pruebas no está configurado." };
  }
  const email = formText(formData, "email").trim().toLowerCase();
  const password = formText(formData, "password");
  if (!email || !password) return { status: "error", message: "Ingresa correo y contraseña." };

  const supabase = await createSupabaseServerClient();
  let error: { message: string } | null;
  try {
    ({ error } = await supabase.auth.signInWithPassword({ email, password }));
  } catch {
    return {
      status: "error",
      message: "No hay conexión con Supabase de pruebas. No se cambió a DEMO LOCAL."
    };
  }
  if (error) {
    return {
      status: "error",
      message: "No se pudo iniciar sesión. Revisa tus datos o contacta al administrador."
    };
  }
  redirect("/database");
}

export async function signOutAction() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/database/login");
}

export async function requestPasswordResetAction(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  if (!readSupabaseTestConfig()) {
    return { status: "error", message: "El entorno Supabase de pruebas no está configurado." };
  }
  const email = formText(formData, "email").trim().toLowerCase();
  if (!email.includes("@") || email.length > 254) {
    return { status: "error", message: "Escribe un correo válido." };
  }
  const supabase = await createSupabaseServerClient();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://127.0.0.1:3000";
  try {
    await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: new URL(
        "/database/auth/callback?next=/database/reset-password",
        siteUrl
      ).toString()
    });
  } catch {
    return {
      status: "error",
      message: "No hay conexión con Supabase de pruebas. No se cambió a DEMO LOCAL."
    };
  }
  // Same response for existing and unknown accounts to avoid user enumeration.
  return {
    status: "success",
    message: "Si la cuenta existe, recibirá un enlace para restablecer la contraseña."
  };
}

export async function updatePasswordAction(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const password = formText(formData, "password");
  if (password.length < 12 || password.length > 128) {
    return { status: "error", message: "La contraseña debe tener entre 12 y 128 caracteres." };
  }
  const supabase = await createSupabaseServerClient();
  let user: Awaited<ReturnType<typeof supabase.auth.getUser>>["data"]["user"];
  let userError: Awaited<ReturnType<typeof supabase.auth.getUser>>["error"];
  try {
    const result = await supabase.auth.getUser();
    user = result.data.user;
    userError = result.error;
  } catch {
    return {
      status: "error",
      message: "No hay conexión con Supabase de pruebas. No se cambió a DEMO LOCAL."
    };
  }
  if (userError || !user)
    return { status: "error", message: "La sesión expiró. Solicita otro enlace." };
  let error: { message: string } | null;
  try {
    ({ error } = await supabase.auth.updateUser({ password }));
  } catch {
    return {
      status: "error",
      message: "No hay conexión con Supabase de pruebas. No se cambió a DEMO LOCAL."
    };
  }
  if (error) return { status: "error", message: "No se pudo actualizar la contraseña." };
  return { status: "success", message: "Contraseña actualizada. Ya puedes iniciar sesión." };
}

export async function openCashAction(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const parsed = cashOpenRequestSchema.safeParse({
    opening_amount: formText(formData, "opening_amount"),
    idempotency_key: formText(formData, "idempotency_key")
  });
  if (!parsed.success)
    return { status: "error", message: "Revisa el fondo inicial y la clave de operación." };
  const { supabase, role, user } = await requireDatabaseIdentity();
  if(formData.get("recovery_actor")!==user.id)return {status:"error",message:"Vuelve a iniciar sesión con la cuenta original."};
  if (!["owner", "admin", "seller"].includes(role)) {
    return { status: "error", message: "No tienes permiso para abrir caja." };
  }
  const { error } = await invokeDatabaseRpc(
    supabase.rpc("rpc_open_cash", {
      p_opening_amount: parsed.data.opening_amount,
      p_idempotency_key: parsed.data.idempotency_key
    })
  );
  const message = rpcFailure(error);
  if (message) return { status: "error", message };
  revalidatePath("/database");
  return { status: "success", message: "Caja abierta en Supabase." };
}

export async function closeCashAction(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const parsed = cashCloseRequestSchema.safeParse({
    session_id: formText(formData, "session_id"),
    counted_amount: formText(formData, "counted_amount"),
    idempotency_key: formText(formData, "idempotency_key")
  });
  if (!parsed.success)
    return { status: "error", message: "Revisa el efectivo contado y la clave de operación." };
  const { supabase, user } = await requireDatabaseIdentity();
  if(formData.get("recovery_actor")!==user.id)return {status:"error",message:"Vuelve a iniciar sesión con la cuenta original."};
  const { error } = await invokeDatabaseRpc(
    supabase.rpc("rpc_close_cash", {
      p_session_id: parsed.data.session_id,
      p_counted_amount: parsed.data.counted_amount,
      p_idempotency_key: parsed.data.idempotency_key
    })
  );
  const message = rpcFailure(error);
  if (message) return { status: "error", message };
  revalidatePath("/database");
  return { status: "success", message: "Corte guardado. El snapshot de caja queda cerrado." };
}

export async function createSaleAction(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  let items: unknown;
  try {
    items = JSON.parse(formText(formData, "items"));
  } catch {
    return { status: "error", message: "El carrito no tiene un formato válido." };
  }
  const parsed = saleRequestSchema.safeParse({
    items,
    payment_method: formText(formData, "payment_method"),
    idempotency_key: formText(formData, "idempotency_key")
  });
  if (!parsed.success)
    return { status: "error", message: "Revisa artículos, cantidades y método de pago." };
  const { supabase,user } = await requireDatabaseIdentity();
  if(formData.get("recovery_actor")!==user.id)return {status:"error",message:"Vuelve a iniciar sesión con la cuenta original."};
  const { data, error } = await invokeDatabaseRpc(
    supabase.rpc("rpc_create_sale", {
      p_items: parsed.data.items,
      p_payment_method: parsed.data.payment_method,
      p_idempotency_key: parsed.data.idempotency_key
    })
  );
  const message = rpcFailure(error);
  if (message) return { status: "error", message, idempotencyKey: parsed.data.idempotency_key };
  revalidatePath("/database");
  revalidatePath("/database/sales");
  revalidatePath("/database/catalog");
  return {
    status: "success",
    message: "Venta confirmada en Supabase. Folio: " + String(data)
  };
}

export async function receivePurchaseAction(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const parsed = purchaseRequestSchema.safeParse({
    supplier_id: formText(formData, "supplier_id"),
    product_id: formText(formData, "product_id"),
    quantity: formText(formData, "quantity"),
    unit_cost: formText(formData, "unit_cost"),
    payment_method: formText(formData, "payment_method"),
    idempotency_key: formText(formData, "idempotency_key")
  });
  if (!parsed.success)
    return { status: "error", message: "Revisa proveedor, artículo, cantidad, costo y pago." };
  const { supabase, role, user } = await requireDatabaseIdentity();
  if(formData.get("recovery_actor")!==user.id)return {status:"error",message:"Vuelve a iniciar sesión con la cuenta original."};
  if (role === "seller")
    return { status: "error", message: "Solo administración puede registrar compras." };
  const { data, error } = await invokeDatabaseRpc(
    supabase.rpc("rpc_receive_purchase", {
      p_supplier_id: parsed.data.supplier_id,
      p_items: [
        {
          product_id: parsed.data.product_id,
          quantity: parsed.data.quantity,
          unit_cost: parsed.data.unit_cost
        }
      ],
      p_payment_method: parsed.data.payment_method,
      p_idempotency_key: parsed.data.idempotency_key
    })
  );
  const message = rpcFailure(error);
  if (message) return { status: "error", message };
  revalidatePath("/database");
  return { status: "success", message: "Compra registrada. Folio: " + String(data) };
}
