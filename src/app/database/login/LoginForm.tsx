"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signInAction } from "../auth-actions";

const initial = { status: "idle" as const, message: "" };

export function LoginForm({ reason }: { reason?: string }) {
  const [state, action, pending] = useActionState(signInAction, initial);
  return (
    <form action={action} className="mt-6 space-y-4">
      {reason === "profile" && (
        <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          La cuenta no tiene un perfil activo. Solicita al propietario que revise su alta.
        </p>
      )}
      {reason === "session" && (
        <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          La sesión expiró. Inicia sesión de nuevo o solicita un enlace de recuperación.
        </p>
      )}
      {reason === "role" && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-900">
          La cuenta no tiene un rol autorizado. Contacta al propietario.
        </p>
      )}
      {reason === "connection" && (
        <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
          No se pudo validar la sesión con Supabase. Revisa la conexión e intenta de nuevo; no se
          registró nada en DEMO LOCAL.
        </p>
      )}
      {state.message && (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className="rounded-lg bg-red-50 p-3 text-sm text-red-900"
        >
          {state.message}
        </p>
      )}
      <label className="block text-sm font-medium text-[#202824]">
        Correo
        <input
          name="email"
          type="email"
          autoComplete="username"
          required
          maxLength={254}
          className="mt-1 w-full rounded-lg border border-[#d5ddd7] bg-white px-3 py-3 outline-none focus:ring-2 focus:ring-[#247A57]"
        />
      </label>
      <label className="block text-sm font-medium text-[#202824]">
        Contraseña
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          maxLength={128}
          className="mt-1 w-full rounded-lg border border-[#d5ddd7] bg-white px-3 py-3 outline-none focus:ring-2 focus:ring-[#247A57]"
        />
      </label>
      <button
        disabled={pending}
        className="w-full rounded-lg bg-[#142B24] px-4 py-3 font-semibold text-white disabled:opacity-60"
      >
        {pending ? "Validando..." : "Iniciar sesión"}
      </button>
      <Link
        href="/database/forgot-password"
        className="block text-center text-sm text-[#247A57] underline"
      >
        Recuperar contraseña
      </Link>
    </form>
  );
}
