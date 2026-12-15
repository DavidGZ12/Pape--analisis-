import { cache } from "react";
import { redirect } from "next/navigation";
import { readSupabaseTestConfig } from "./public-config";
import { createSupabaseServerClient } from "./server";

export type DatabaseRole = "owner" | "admin" | "seller";

export const requireDatabaseIdentity = cache(async function requireDatabaseIdentity() {
  if (!readSupabaseTestConfig()) redirect("/mode?reason=config");
  const supabase = await createSupabaseServerClient();
  let auth: Awaited<ReturnType<typeof supabase.auth.getUser>>["data"];
  let authError: Awaited<ReturnType<typeof supabase.auth.getUser>>["error"];
  try {
    const result = await supabase.auth.getUser();
    auth = result.data;
    authError = result.error;
  } catch {
    redirect("/database/login?reason=connection");
  }
  if (authError || !auth.user) redirect("/database/login");

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("display_name,role")
    .eq("id", auth.user.id)
    .maybeSingle();

  if (profileError || !profile) {
    redirect("/database/login?reason=profile");
  }
  if (!["owner", "admin", "seller"].includes(profile.role)) {
    redirect("/database/login?reason=role");
  }

  return {
    supabase,
    user: auth.user,
    displayName: profile.display_name || auth.user.email || "Usuario",
    role: profile.role as DatabaseRole
  };
});
