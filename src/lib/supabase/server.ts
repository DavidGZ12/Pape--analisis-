import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { readSupabaseTestConfig } from "./public-config";

export async function createSupabaseServerClient() {
  const config = readSupabaseTestConfig();
  if (!config) {
    throw new Error(
      "El modo Supabase de pruebas no está configurado. Los datos DEMO no se enviaron."
    );
  }

  const cookieStore = await cookies();
  return createServerClient(config.url, config.anonKey, {
    global:process.env.PLB_PRODUCTION_LAB==="1"?{
      fetch:(...args:Parameters<typeof fetch>)=>{
        console.info("PLB534_SERVER_TO_SUPABASE");
        return fetch(...args);
      },
    }:undefined,
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Server Components cannot write cookies. src/proxy.ts refreshes the session.
        }
      }
    }
  });
}
