import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ownerId = process.env.PLB_INITIAL_OWNER_AUTH_USER_ID;

if (!url || !serviceRoleKey || !ownerId) {
  throw new Error(
    "Configura SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY y PLB_INITIAL_OWNER_AUTH_USER_ID en un entorno administrativo seguro."
  );
}
if (!/^[0-9a-f-]{36}$/i.test(ownerId)) {
  throw new Error("El identificador de usuario Auth no tiene formato UUID.");
}

const supabase = createClient(url, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false }
});

const { data: authUser, error: authError } = await supabase.auth.admin.getUserById(ownerId);
if (authError || !authUser.user) {
  throw new Error("No existe la cuenta Auth indicada. No se cambió ningún rol.");
}

const { data: existingOwners, error: ownerReadError } = await supabase
  .from("profiles")
  .select("id")
  .eq("role", "owner")
  .limit(1);
if (ownerReadError) throw new Error("No se pudo verificar si ya existe un propietario.");
if (existingOwners?.length) {
  throw new Error("Ya existe un propietario. El bootstrap inicial no se puede repetir.");
}

const { error } = await supabase.rpc("bootstrap_first_owner", { target_user: ownerId });
if (error) throw new Error("Supabase rechazó el bootstrap. No se asignó el propietario.");
process.stdout.write("Primer propietario configurado para la cuenta Auth indicada.\n");
