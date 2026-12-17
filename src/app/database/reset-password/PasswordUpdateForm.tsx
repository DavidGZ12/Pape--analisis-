"use client";

import { useActionState } from "react";
import { updatePasswordAction } from "../auth-actions";

const initial = { status: "idle" as const, message: "" };

export function PasswordUpdateForm() {
  const [state, action, pending] = useActionState(updatePasswordAction, initial);
  return (
    <form action={action} className="mt-6 space-y-4">
      {state.message && (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className="rounded-lg bg-[#e8f0e9] p-3 text-sm"
        >
          {state.message}
        </p>
      )}
      <label className="block text-sm font-medium">
        Nueva contraseña
        <input
          name="password"
          type="password"
          required
          minLength={12}
          maxLength={128}
          autoComplete="new-password"
          className="mt-1 w-full rounded-lg border px-3 py-3"
        />
      </label>
      <button
        disabled={pending}
        className="w-full rounded-lg bg-[#142B24] px-4 py-3 font-semibold text-white disabled:opacity-60"
      >
        {pending ? "Actualizando..." : "Actualizar contraseña"}
      </button>
    </form>
  );
}
