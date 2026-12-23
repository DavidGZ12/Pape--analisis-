import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const url = process.env.REVIEW_SUPABASE_URL;
const anon = process.env.REVIEW_ANON_KEY;
const service = process.env.REVIEW_SERVICE_ROLE_KEY;
if (url !== "http://127.0.0.1:55321") {
  throw new Error("Solo se permite el Supabase local de revisión en 127.0.0.1:55321.");
}
if (!anon || !service) throw new Error("Faltan claves del Supabase local de revisión.");
if (existsSync(".review-local/accounts.json") || existsSync(".env.local")) {
  throw new Error("Ya existen credenciales o configuración local. No se sobrescribieron.");
}
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, service, options);
const owner = createClient(url, anon, options);
const accounts = {};
const save = () => writeFileSync(".review-local/accounts.json", JSON.stringify(accounts, null, 2), { mode: 0o600 });
function requireSuccess(result, operation) {
  if (result.error) throw new Error("Falló " + operation + ": " + result.error.message);
  return result.data;
}
for (const role of ["owner", "admin", "seller"]) {
  const email = role + "@revision.example.test";
  const password = "PLB-" + randomBytes(18).toString("base64url") + "!";
  const data = requireSuccess(await admin.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { name: "Revisión " + role }
  }), "creación de cuenta " + role);
  accounts[role] = { email, password, id: data.user.id };
  save();
  if (role === "owner") {
    requireSuccess(await admin.rpc("bootstrap_first_owner", { target_user: data.user.id }), "asignación de propietario");
    requireSuccess(await owner.auth.signInWithPassword({ email, password }), "sesión de propietario");
  } else if (role === "admin") {
    requireSuccess(await owner.rpc("rpc_set_profile_role", {
      p_profile_id: data.user.id, p_role: "admin", p_idempotency_key: randomUUID()
    }), "asignación de administrador");
  }
}
const category = "20000000-0000-4000-8000-000000000001";
const supplier = "10000000-0000-4000-8000-000000000001";
const product = "30000000-0000-4000-8000-000000000001";
requireSuccess(await admin.from("categories").insert({ id: category, name: "Revisión ficticia" }), "categoría");
requireSuccess(await admin.from("suppliers").insert({ id: supplier, name: "Proveedor ficticio" }), "proveedor");
requireSuccess(await admin.from("products").insert({ id: product, sku: "REV-LAPIZ", name: "Lápiz ficticio", category_id: category,
  supplier_id: supplier, unit: "pieza", sale_price: 15, stock: 20, min_stock: 2 }), "producto");
requireSuccess(await admin.from("product_costs").upsert({ product_id: product, average_cost: 10 },
  { onConflict: "product_id", ignoreDuplicates: true }), "costo");
async function call(name, args) {
  return requireSuccess(await owner.rpc(name, { ...args, p_idempotency_key: randomUUID() }), name);
}
await call("rpc_open_cash", { p_opening_amount: "1000" });
await call("rpc_receive_purchase_packages", { p_supplier_id: supplier,
  p_items: [{ product_id: product, purchase_unit: "Pieza", package_quantity: "10", units_per_purchase: "1", package_cost: "10" }],
  p_payment_method: "transfer" });
await call("rpc_create_sale", { p_items: [{ product_id: product, quantity: "2" }], p_payment_method: "cash" });
const serviceId = await call("rpc_save_service", { p_id: null, p_sku: "REV-COPIA", p_name: "Copia ficticia",
  p_sale_price: "2", p_is_active: true, p_unit_cost: "0.50", p_cost_notes: "Revisión" });
await call("rpc_create_service_sale", { p_items: [{ service_id: serviceId, quantity: "3" }], p_payment_method: "card" });
const parts = Object.fromEntries(new Intl.DateTimeFormat("en", { timeZone: "America/Mexico_City",
  year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date()).map(p => [p.type, p.value]));
const date = `${parts.year}-${parts.month}-${parts.day}`;
for (const [kind, categoryName, amount] of [
  ["operating_expense", "Electricidad ficticia", "20"], ["other_income", "Otros ingresos ficticios", "7"],
  ["equipment_investment", "Equipo ficticio", "30"], ["capital_contribution", "Capital ficticio", "100"]
]) {
  await call("rpc_record_financial_entry_v2", { p_kind: kind, p_category: categoryName,
    p_description: "Movimiento de revisión", p_amount: amount, p_payment_method: "transfer",
    p_occurred_on: date, p_reference: "REV-" + kind, p_receipt_url: "" });
}
requireSuccess(await owner.rpc("rpc_save_monthly_goal_once", { p_month: date.slice(0, 7) + "-01",
  p_sales: 2000, p_profit: 500, p_margin: 25, p_reason: "Meta ficticia de revisión", p_request_key: randomUUID() }), "meta mensual");
writeFileSync(".env.local", "NEXT_PUBLIC_SUPABASE_MODE=test\nNEXT_PUBLIC_SUPABASE_URL=" + url +
  "\nNEXT_PUBLIC_SUPABASE_ANON_KEY=" + anon + "\nNEXT_PUBLIC_SITE_URL=http://127.0.0.1:3000\n", { mode: 0o600 });
console.log("Cuentas guardadas en .review-local/accounts.json. Configuración local preparada.");
