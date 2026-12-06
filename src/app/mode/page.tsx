import Link from "next/link";
import { readSupabaseTestConfig } from "@/lib/supabase/public-config";

export default function ModeSelectorPage() {
  const testReady = readSupabaseTestConfig() !== null;
  return (
    <main className="min-h-screen bg-[#F7F8F4] px-4 py-12 text-[#202824]">
      <section className="mx-auto max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-[.2em] text-[#247A57]">
          Papelería Leon Bauer
        </p>
        <h1 className="mt-3 font-display text-3xl font-bold text-[#142B24] md:text-4xl">
          Selecciona el entorno de trabajo
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-gray-600">
          Cada opción usa un almacén distinto. No se copian ni sincronizan datos entre DEMO LOCAL y
          Supabase.
        </p>
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          <article className="rounded-2xl border border-[#dfe6df] bg-white p-6 shadow-sm">
            <h2 className="font-display text-xl font-bold text-[#142B24]">DEMO LOCAL</h2>
            <p className="mt-2 min-h-12 text-sm text-gray-600">
              Información ficticia persistida en este navegador.
            </p>
            <Link
              href="/"
              className="mt-5 inline-flex rounded-lg bg-[#247A57] px-4 py-3 font-semibold text-white"
            >
              Abrir demostración
            </Link>
          </article>
          <article className="rounded-2xl border border-[#dfe6df] bg-white p-6 shadow-sm">
            <h2 className="font-display text-xl font-bold text-[#142B24]">SUPABASE DE PRUEBAS</h2>
            <p className="mt-2 min-h-12 text-sm text-gray-600">
              Proyecto aislado, autenticación real y datos del servidor.
            </p>
            {testReady ? (
              <Link
                href="/database/login"
                className="mt-5 inline-flex rounded-lg bg-[#142B24] px-4 py-3 font-semibold text-white"
              >
                Entrar a pruebas
              </Link>
            ) : (
              <div className="mt-5 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
                Deshabilitado hasta configurar explícitamente el modo test y sus variables públicas.
                Lee docs/SUPABASE_SETUP.md.
              </div>
            )}
          </article>
        </div>
        <p className="mt-8 rounded-lg border border-[#D4BD82] bg-[#fbf8ef] p-4 text-sm">
          <strong>Producción está bloqueada.</strong> No se habilita desde esta pantalla y requiere
          autorización, revisión de seguridad y configuración independiente.
        </p>
      </section>
    </main>
  );
}
