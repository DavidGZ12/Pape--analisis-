"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionState } from "@/lib/supabase/contracts";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";
import { invokeDatabaseRpc } from "@/lib/supabase/repository";

const uuid = z.string().uuid();
const key = z.string().uuid();
const text = (value: FormDataEntryValue | null) => typeof value === "string" ? value.trim() : "";
const quantity = z.string().regex(/^(?:0|[1-9]\d{0,10})(?:\.\d{1,3})?$/);
const cost = z.string().regex(/^(?:0|[1-9]\d{0,9})(?:\.\d{1,4})?$/);
const price = z.string().regex(/^(?:0|[1-9]\d{0,9})(?:\.\d{1,4})?$/);

async function admin() {
  const identity = await requireDatabaseIdentity();
  if (identity.role === "seller") throw new Error("Solo administración.");
  return identity;
}

function failed(): ActionState {
  return { status: "error", message: "No se completó en Supabase. No se guardó en DEMO LOCAL; reintenta con la misma solicitud." };
}

export async function createProductAction(_prev: ActionState, data: FormData): Promise<ActionState> {
  const input = {
    sku: text(data.get("sku")), name: text(data.get("name")),
    category_id: text(data.get("category_id")) || null,
    supplier_id: text(data.get("supplier_id")) || null,
    unit: text(data.get("unit")) || "pieza",
    unit_cost: text(data.get("unit_cost")), sale_price: text(data.get("sale_price")),
    min_stock: text(data.get("min_stock")), idempotency_key: text(data.get("idempotency_key"))
  };
  const parsed = z.object({
    sku: z.string().min(1).max(64), name: z.string().min(1).max(160),
    category_id: uuid.nullable(), supplier_id: uuid.nullable(),
    unit: z.string().min(1).max(32), unit_cost: cost, sale_price: price,
    min_stock: quantity, idempotency_key: key
  }).safeParse(input);
  if (!parsed.success) return { status: "error", message: "Revisa SKU, nombre, categoría, costo, precio y stock mínimo." };
  const identity = await admin();
  const { error } = await invokeDatabaseRpc(identity.supabase.rpc("rpc_create_product", {
    p_sku: parsed.data.sku, p_name: parsed.data.name,
    p_category_id: parsed.data.category_id, p_supplier_id: parsed.data.supplier_id,
    p_unit: parsed.data.unit, p_unit_cost: parsed.data.unit_cost,
    p_sale_price: parsed.data.sale_price, p_min_stock: parsed.data.min_stock,
    p_idempotency_key: parsed.data.idempotency_key
  }));
  if (error) return failed();
  revalidatePath("/database/catalog");
  revalidatePath("/database");
  return { status: "success", message: "Producto creado en Supabase." };
}

export async function updateProductAction(_prev: ActionState, data: FormData): Promise<ActionState> {
  const parsed = z.object({
    product_id: uuid, name: z.string().trim().min(1).max(160),
    category_id: uuid.nullable(), supplier_id: uuid.nullable(),
    unit: z.string().trim().min(1).max(32), min_stock: quantity,
    is_active: z.enum(["true","false"]), idempotency_key: key
  }).safeParse({
    product_id:text(data.get("product_id")), name:text(data.get("name")),
    category_id:text(data.get("category_id"))||null, supplier_id:text(data.get("supplier_id"))||null,
    unit:text(data.get("unit")), min_stock:text(data.get("min_stock")),
    is_active:text(data.get("is_active")), idempotency_key:text(data.get("idempotency_key"))
  });
  if (!parsed.success) return { status:"error", message:"Revisa los datos del producto." };
  const identity=await admin();
  const {error}=await invokeDatabaseRpc(identity.supabase.rpc("rpc_update_product",{
    p_product_id:parsed.data.product_id,p_name:parsed.data.name,
    p_category_id:parsed.data.category_id,p_supplier_id:parsed.data.supplier_id,
    p_unit:parsed.data.unit,p_min_stock:parsed.data.min_stock,
    p_is_active:parsed.data.is_active==="true",p_idempotency_key:parsed.data.idempotency_key
  }));
  if(error)return failed();
  revalidatePath("/database/catalog"); revalidatePath("/database");
  return {status:"success",message:"Producto actualizado."};
}

export async function setProductPriceAction(_prev: ActionState, data: FormData): Promise<ActionState> {
  const parsed=z.object({product_id:uuid,sale_price:price,idempotency_key:key}).safeParse({
    product_id:text(data.get("product_id")),sale_price:text(data.get("sale_price")),
    idempotency_key:text(data.get("idempotency_key"))
  });
  if(!parsed.success)return {status:"error",message:"Precio inválido."};
  const identity=await admin();
  const {error}=await invokeDatabaseRpc(identity.supabase.rpc("rpc_set_product_price",{
    p_product_id:parsed.data.product_id,p_sale_price:parsed.data.sale_price,
    p_idempotency_key:parsed.data.idempotency_key
  }));
  if(error)return failed();
  revalidatePath("/database/catalog"); revalidatePath("/database");
  return {status:"success",message:"Precio actualizado; el historial de ventas se conserva."};
}

export async function adjustStockAction(_prev: ActionState, data: FormData): Promise<ActionState> {
  const parsed=z.object({
    product_id:uuid,quantity:z.string().regex(/^-?(?:0|[1-9]\d{0,10})(?:\.\d{1,3})?$/).refine(v=>Number(v)!==0),
    kind:z.enum(["adjustment","waste","damage"]),reason:z.string().trim().min(3).max(240),idempotency_key:key
  }).safeParse({
    product_id:text(data.get("product_id")),quantity:text(data.get("quantity")),
    kind:text(data.get("kind")),reason:text(data.get("reason")),
    idempotency_key:text(data.get("idempotency_key"))
  });
  if(!parsed.success)return {status:"error",message:"Revisa cantidad y motivo del movimiento."};
  const identity=await admin();
  const {error}=await invokeDatabaseRpc(identity.supabase.rpc("rpc_adjust_stock",{
    p_product_id:parsed.data.product_id,p_quantity:parsed.data.quantity,
    p_kind:parsed.data.kind,p_reason:parsed.data.reason,p_idempotency_key:parsed.data.idempotency_key
  }));
  if(error)return failed();
  revalidatePath("/database/catalog"); revalidatePath("/database");
  return {status:"success",message:"Movimiento registrado en Supabase."};
}

export async function saveSupplierAction(_prev: ActionState, data: FormData): Promise<ActionState> {
  const supplierId=text(data.get("supplier_id"))||null;
  const parsed=z.object({
    supplier_id:uuid.nullable(),name:z.string().trim().min(1).max(160),
    phone:z.string().trim().max(40),email:z.union([z.literal(""),z.string().email().max(254)]),
    notes:z.string().trim().max(1000),idempotency_key:key
  }).safeParse({supplier_id:supplierId,name:text(data.get("name")),phone:text(data.get("phone")),
    email:text(data.get("email")),notes:text(data.get("notes")),idempotency_key:text(data.get("idempotency_key"))});
  if(!parsed.success)return {status:"error",message:"Revisa nombre, teléfono y correo del proveedor."};
  const identity=await admin();
  const {error}=await invokeDatabaseRpc(identity.supabase.rpc("rpc_save_supplier",{
    p_supplier_id:parsed.data.supplier_id,p_name:parsed.data.name,p_phone:parsed.data.phone,
    p_email:parsed.data.email,p_notes:parsed.data.notes,p_idempotency_key:parsed.data.idempotency_key
  }));
  if(error)return failed();
  revalidatePath("/database/suppliers");revalidatePath("/database");
  return {status:"success",message:"Proveedor guardado en Supabase."};
}

export async function recordSupplierPriceAction(_prev: ActionState, data: FormData): Promise<ActionState> {
  const parsed=z.object({
    supplier_id:uuid,product_id:uuid,purchase_unit:z.string().trim().min(1).max(32),
    units_per_purchase:quantity,package_cost:z.string().regex(/^(?:0|[1-9]\\d{0,11})(?:\\.\\d{1,2})?$/),
    idempotency_key:key
  }).safeParse({supplier_id:text(data.get("supplier_id")),product_id:text(data.get("product_id")),
    purchase_unit:text(data.get("purchase_unit")),units_per_purchase:text(data.get("units_per_purchase")),
    package_cost:text(data.get("package_cost")),idempotency_key:text(data.get("idempotency_key"))});
  if(!parsed.success)return {status:"error",message:"Revisa unidad, equivalencia y costo de compra."};
  const identity=await admin();
  const {error}=await invokeDatabaseRpc(identity.supabase.rpc("rpc_record_supplier_price",{
    p_supplier_id:parsed.data.supplier_id,p_product_id:parsed.data.product_id,
    p_purchase_unit:parsed.data.purchase_unit,p_units_per_purchase:parsed.data.units_per_purchase,
    p_package_cost:parsed.data.package_cost,p_idempotency_key:parsed.data.idempotency_key
  }));
  if(error)return failed();
  revalidatePath("/database/suppliers");
  return {status:"success",message:"Precio del proveedor agregado al historial."};
}

export async function updateProductDisplayAction(_prev:ActionState,data:FormData):Promise<ActionState>{
 const parsed=z.object({product_id:uuid,image_url:z.string().trim().max(2048),is_favorite:z.enum(["true","false"]),idempotency_key:key}).safeParse({
  product_id:text(data.get("product_id")),image_url:text(data.get("image_url")),
  is_favorite:text(data.get("is_favorite"))==="on"?"true":"false",idempotency_key:text(data.get("idempotency_key"))
 });
 if(!parsed.success|| (parsed.data.image_url!==""&&!parsed.data.image_url.startsWith("https://")))return{status:"error",message:"La fotografía debe usar una URL HTTPS válida."};
 const identity=await admin();
 const {error}=await invokeDatabaseRpc(identity.supabase.rpc("rpc_update_product_display",{
  p_product_id:parsed.data.product_id,p_image_url:parsed.data.image_url||null,
  p_is_favorite:parsed.data.is_favorite==="true",p_idempotency_key:parsed.data.idempotency_key
 }));
 if(error)return failed();
 revalidatePath("/database/catalog");revalidatePath("/database");
 return{status:"success",message:"Fotografía y favorito actualizados."};
}
