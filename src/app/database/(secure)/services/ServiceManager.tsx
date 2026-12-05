"use client";

import { useActionState } from "react";
import type { ActionState } from "@/lib/supabase/contracts";
import { saveServiceAction } from "./actions";

type Service = { id: string; sku: string; name: string; sale_price: number; is_active: boolean };
const idle: ActionState = { status: "idle", message: "" };

function Feedback({ state }: { state: ActionState }) {
  if (!state.message) return null;
  return <p role={state.status === "error" ? "alert" : "status"} className="rounded-lg bg-[#e8f0e9] p-3 text-sm text-[#142B24]">{state.message}</p>;
}

export function ServiceManager({ services }: { services: Service[] }) {
  const [state, action, pending] = useActionState(saveServiceAction, idle);
  return (
    <div className="space-y-5">
      <form action={action} className="grid gap-3 rounded-2xl border border-[#dfe6df] bg-white p-5 shadow-sm sm:grid-cols-2">
        <input type="hidden" name="id" value="" />
        <input type="hidden" name="is_active" value="true" />
        <h2 className="font-display text-lg font-bold text-[#142B24] sm:col-span-2">Agregar servicio</h2>
        <label className="text-sm">Clave interna<input name="sku" required maxLength={40} pattern="[A-Za-z0-9][A-Za-z0-9._-]{0,39}" placeholder="SERV-IMPRESION" className="mt-1 block w-full rounded-lg border px-3 py-2" /></label>
        <label className="text-sm">Nombre<input name="name" required maxLength={120} placeholder="Impresión blanco y negro" className="mt-1 block w-full rounded-lg border px-3 py-2" /></label>
        <label className="text-sm">Precio MXN<input name="sale_price" required inputMode="decimal" pattern="(?:0|[1-9][0-9]{0,9})(?:\.[0-9]{1,4})?" placeholder="2.00" className="mt-1 block w-full rounded-lg border px-3 py-2" /></label>
        <button disabled={pending} className="self-end rounded-lg bg-[#247A57] px-4 py-2.5 font-semibold text-white disabled:opacity-50">{pending ? "Guardando..." : "Crear servicio"}</button>
        <div className="sm:col-span-2"><Feedback state={state} /></div>
      </form>

      <section className="overflow-hidden rounded-2xl border border-[#dfe6df] bg-white shadow-sm">
        <div className="border-b p-5"><h2 className="font-display text-lg font-bold text-[#142B24]">Servicios configurados</h2><p className="mt-1 text-sm text-gray-600">Se venden sin modificar existencias. El precio se valida nuevamente en PostgreSQL al cobrar.</p></div>
        <div className="divide-y">
          {services.map((service) => (
            <form action={action} key={service.id} className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-[1fr_1.5fr_1fr_auto_auto] lg:items-end">
              <input type="hidden" name="id" value={service.id} />
              <label className="text-sm">Clave<input name="sku" defaultValue={service.sku} required maxLength={40} pattern="[A-Za-z0-9][A-Za-z0-9._-]{0,39}" className="mt-1 block w-full rounded-lg border px-3 py-2" /></label>
              <label className="text-sm">Nombre<input name="name" defaultValue={service.name} required maxLength={120} className="mt-1 block w-full rounded-lg border px-3 py-2" /></label>
              <label className="text-sm">Precio MXN<input name="sale_price" defaultValue={Number(service.sale_price).toFixed(4).replace(/0+$/, "").replace(/\.$/, "")} required inputMode="decimal" pattern="(?:0|[1-9][0-9]{0,9})(?:\.[0-9]{1,4})?" className="mt-1 block w-full rounded-lg border px-3 py-2" /></label>
              <label className="flex items-center gap-2 text-sm"><input name="is_active" type="checkbox" value="true" defaultChecked={service.is_active} onChange={(event) => { const hidden = event.currentTarget.form?.elements.namedItem("is_active"); if (hidden instanceof HTMLInputElement) hidden.value = event.currentTarget.checked ? "true" : "false"; }} />Activo<input type="hidden" name="is_active" value={service.is_active ? "true" : "false"} /></label>
              <button disabled={pending} className="rounded-lg border border-[#142B24] px-4 py-2 font-semibold text-[#142B24] disabled:opacity-50">Guardar</button>
            </form>
          ))}
          {!services.length && <p className="p-5 text-sm text-gray-600">Aún no hay servicios configurados.</p>}
        </div>
      </section>
    </div>
  );
}
