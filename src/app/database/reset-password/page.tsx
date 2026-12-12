import Link from "next/link";
import { redirect } from "next/navigation";
import { readSupabaseTestConfig } from "@/lib/supabase/public-config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { PasswordUpdateForm } from "./PasswordUpdateForm";

export const dynamic = "force-dynamic";

export default async function ResetPasswordPage() {
  if (!readSupabaseTestConfig()) redirect("/mode?reason=config");
  const supabase = await createSupabaseServerClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();
  if (!user) redirect("/database/login?reason=session");
  return (
    <main className="min-h-screen bg-[#F7F8F4] px-4 py-10">
      <section className="mx-auto max-w-md rounded-2xl bg-white p-8 shadow-sm">
        <Link href="/database/login" className="text-sm text-[#247A57] underline">
          ← Volver al acceso
        </Link>
        <h1 className="mt-6 font-display text-2xl font-bold text-[#142B24]">
          Define una contraseña nueva
        </h1>
        <PasswordUpdateForm />
      </section>
    </main>
  );
}
