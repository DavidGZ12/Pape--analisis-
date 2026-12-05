import Link from "next/link";
import { readSupabaseTestConfig } from "@/lib/supabase/public-config";
import { PasswordResetRequestForm } from "./PasswordResetRequestForm";

export default function ForgotPasswordPage() {
  const config = readSupabaseTestConfig();
  return (
    <main className="min-h-screen bg-[#F7F8F4] px-4 py-10">
      <section className="mx-auto max-w-md rounded-2xl bg-white p-8 shadow-sm">
        <Link href="/database/login" className="text-sm text-[#247A57] underline">
          ← Volver al acceso
        </Link>
        <h1 className="mt-6 font-display text-2xl font-bold text-[#142B24]">
          Recuperar contraseña
        </h1>
        <p className="mt-2 text-sm text-gray-600">
          Enviaremos el enlace mediante Supabase Auth si el correo está registrado.
        </p>
        {config ? (
          <PasswordResetRequestForm />
        ) : (
          <p role="status" className="mt-5 rounded-lg bg-amber-50 p-3 text-sm">
            El modo de base de pruebas no está configurado.
          </p>
        )}
      </section>
    </main>
  );
}
