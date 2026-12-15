import "server-only";
import type { createSupabaseServerClient } from "./server";

type ServerClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

/** Read only fields that are safe for the authenticated workspace catalog. */
export async function readDatabaseWorkspace(supabase: ServerClient, userId: string, role: string, {includeSuppliers=true,includeProducts=true}: {includeSuppliers?:boolean;includeProducts?:boolean} = {}) {
  const [products, cashSession, suppliers, sales, categories] = await Promise.all([
    includeProducts ? supabase
      .from("products")
      .select("id,sku,name,stock,sale_price,min_stock,is_active,is_favorite,image_url,category_id")
      .eq("is_active", true)
      .order("name") : Promise.resolve({data:[],error:null}),
    supabase
      .from("cash_sessions")
      .select("id,opening_amount,opened_at")
      .eq("opened_by", userId)
      .is("closed_at", null)
      .maybeSingle(),
    !includeSuppliers || role === "seller"
      ? Promise.resolve({ data: [], error: null })
      : supabase.from("suppliers").select("id,name").order("name"),
    supabase
      .from("sales")
      .select("id,receipt_number,status,total,payment_method,created_at")
      .eq("cashier_id", userId)
      .order("created_at", { ascending: false })
      .limit(10),
    supabase.from("categories").select("id,name").order("name")
  ]);

  return {
    products: products.data || [],
    cashSession: cashSession.data || null,
    suppliers: suppliers.data || [],
    sales: sales.data || [],
    categories: categories.data || [],
    error: products.error || cashSession.error || suppliers.error || sales.error || categories.error
  };
}

/** Keep transport failures explicit; callers must never retry through DEMO storage. */
export async function invokeDatabaseRpc<T>(
  request: PromiseLike<{
    data: T | null;
    error: { code?: string; message?: string } | null;
  }>
) {
  try {
    return await request;
  } catch {
    return { data: null, error: { message: "network" } };
  }
}
