import Link from "next/link";
import { readSupabaseTestConfig } from "@/lib/supabase/public-config";
import { LoginForm } from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function DatabaseLoginPage({
  searchParams
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  const config = readSupabaseTestConfig();
  const params = await searchParams;
  return (
    <main className="min-h-screen bg-[#F7F8F4] px-4 py-10">
      <section className="mx-auto max-w-md rounded-2xl border border-[#e4e9e4] bg-white p-7 shadow-sm md:p-9">
        <Link href="/mode" className="text-sm text-[#247A57] underline">
          ← Seleccionar modo
        </Link>
        <p className="mt-7 text-xs font-semibold uppercase tracking-[.18em] text-[#247A57]">
          Papelería Leon Bauer
        </p>
        <h1 className="mt-2 font-display text-3xl font-bold text-[#142B24]">
          Acceso a base de pruebas
        </h1>
        <p className="mt-3 text-sm leading-6 text-gray-600">
          Autenticación Supabase. Esta sesión opera exclusivamente sobre el proyecto configurado
          como pruebas.
        </p>
        {!config ? (
          <div
            role="status"
            className="mt-6 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
          >
            El acceso está deshabilitado. Configura NEXT_PUBLIC_SUPABASE_MODE=test, la URL y la
            clave anon de un proyecto aislado siguiendo docs/SUPABASE_SETUP.md. No se cambiará a
            DEMO ni se registrarán operaciones en el navegador.
          </div>
        ) : (
          <LoginForm reason={params.reason} />
        )}
        <p className="mt-6 text-center text-xs text-gray-500">
          El registro público está deshabilitado; solicita una cuenta al administrador.
        </p>
      </section>
    </main>
  );
}
