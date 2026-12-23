import { readFileSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { createClient } from "@supabase/supabase-js";

loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (url !== "http://127.0.0.1:55321" || !key) throw new Error("Configuración local de revisión inválida.");
const accounts = JSON.parse(readFileSync(".review-local/accounts.json", "utf8"));
for (const role of ["owner", "admin", "seller"]) {
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const signed = await client.auth.signInWithPassword(accounts[role]);
  if (signed.error || !signed.data.user) throw new Error("No inició sesión el rol " + role);
  const profile = await client.from("profiles").select("role").eq("id", signed.data.user.id).single();
  if (profile.error || profile.data.role !== role) throw new Error("Perfil incorrecto para " + role);
  await client.auth.signOut();
}
console.log("Acceso local verificado para los tres roles.");
