import "server-only";
import { createClient } from "@supabase/supabase-js";
import { readSupabaseTestConfig } from "./public-config";
export function createSupabaseTestAdmin(){
 const config=readSupabaseTestConfig();const key=process.env.SUPABASE_TEST_SERVICE_ROLE_KEY;
 if(!config||!key)throw new Error("La administración requiere Supabase local de pruebas y clave de servidor.");
 return createClient(config.url,key,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
}