import { z } from "zod";

const publicConfigSchema = z.object({
  url: z.string().url().max(2048),
  anonKey: z.string().min(16).max(4096)
});

export type SupabaseTestConfig = z.infer<typeof publicConfigSchema>;

export function readSupabaseTestConfig(
  env: Record<string, string | undefined> = process.env
): SupabaseTestConfig | null {
  // The browser application may connect only to an explicitly selected test project.
  // Production remains disabled until a separate, reviewed implementation is approved.
  if (env.NEXT_PUBLIC_SUPABASE_MODE !== "test") return null;
  const result = publicConfigSchema.safeParse({
    url: env.NEXT_PUBLIC_SUPABASE_URL,
    anonKey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  });
  if (!result.success) return null;
  const hostname = new URL(result.data.url).hostname;
  if (!["localhost", "127.0.0.1", "::1"].includes(hostname)) return null;

  // Reject the legacy JWT-shaped service_role key even if it is accidentally put in
  // the public variable. Supabase publishable keys are not JWTs and pass this check.
  const parts = result.data.anonKey.split(".");
  if (parts.length === 3) {
    try {
      const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
      if (claims.role === "service_role") return null;
    } catch {
      return null;
    }
  }
  return result.data;
}

export function supabaseTestModeEnabled(
  env: Record<string, string | undefined> = process.env
): boolean {
  return readSupabaseTestConfig(env) !== null;
}
