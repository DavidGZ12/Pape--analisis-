"use client";

import { useActionState, useEffect, useMemo, useState, type FormEvent } from "react";
import type { ActionState } from "@/lib/supabase/contracts";
import { cancelSaleAction, processReturnAction } from "./actions";

type SaleLine = {
  sale_item_id: string;
  product_id: string | null;
  product_name: string;
  sku: string;
  sold_quantity: number;
  returned_quantity: number;
  available_quantity: number;
  unit_price: number;
  line_total: number;
};
type Sale = {
  id: string;
  receipt_number: string;
  status: string;
  total: number;
  payment_method: string;
  created_at: string;
  lines: SaleLine[];
};
const idle: ActionState = { status: "idle", message: "" };
const prefix = "plb.supabase-test.sales.";

function submitKey(event: FormEvent<HTMLFormElement>, operation: string) {
  const form = event.currentTarget;
  const storageKey = prefix + operation;
  const data = new FormData(form);
  data.delete("idempotency_key");
  const signature = JSON.stringify(Array.from(data.entries()));
  const savedKey = sessionStorage.getItem(storageKey);
  const savedPayload = sessionStorage.getItem(storageKey + ".payload");
  const key =
    savedPayload === signature && savedKey && /^[0-9a-f-]{36}$/i.test(savedKey)
      ? savedKey
      : crypto.randomUUID();
  sessionStorage.setItem(storageKey, key);
  sessionStorage.setItem(storageKey + ".payload", signature);
  const field = form.elements.namedItem("idempotency_key");
  if (field instanceof HTMLInputElement) field.value = key;
}
function Feedback({ state, operation }: { state: ActionState; operation: string }) {
  useEffect(() => {
    if (state.status === "success") {
      sessionStorage.removeItem(prefix + operation);
      sessionStorage.removeItem(prefix + operation + ".payload");
    }
  }, [operation, state.status]);
  if (!state.message) return null;
  return (
    <p role={state.status === "error" ? "alert" : "status"} className={state.status === "error" ? "mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-900" : "mt-3 rounded-lg bg-[#e8f0e9] p-3 text-sm text-[#142B24]"}>
      {state.message}
    </p>
  );
}
function SaleCard({ sale }: { sale: Sale }) {
  const [cancelState, cancelAction, cancelling] = useActionState(cancelSaleAction, idle);
  const [returnState, returnAction, returning] = useActionState(processReturnAction, idle);
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [reason, setReason] = useState("");
  const available = sale.lines.filter((line) => Number(line.available_quantity) > 0);
  const returnable = available.filter((line) => line.product_id !== null);
  const returnItems = useMemo(
    () => returnable
      .filter((line) => Number(quantities[line.sale_item_id] || 0) > 0)
      .map((line) => ({ sale_item_id: line.sale_item_id, quantity: quantities[line.sale_item_id] })),
    [returnable, quantities]
  );
  const paymentName = sale.payment_method === "cash" ? "Efectivo" : sale.payment_method === "card" ? "Tarjeta" : "Transferencia";
  return (
    <article className="rounded-2xl border border-[#dfe6df] bg-white p-5 shadow-sm">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="font-semibold text-[#142B24]">{sale.receipt_number}</h2><p className="mt-1 text-sm text-gray-500">{new Date(sale.created_at).toLocaleString("es-MX", { timeZone: "America/Mexico_City" })} · {paymentName} · {sale.status}</p></div>
        <strong>{Number(sale.total).toLocaleString("es-MX", { style: "currency", currency: "MXN" })}</strong>
      </header>
      <div className="mt-4 divide-y border-y">
        {sale.lines.map((line) => (
          <div key={line.sale_item_id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 py-3 text-sm">
            <span><strong>{line.product_name}</strong><small className="block text-gray-500">{line.sku} · vendido {line.sold_quantity} · devuelto {line.returned_quantity} · disponible {line.available_quantity}</small></span>
            <span>{Number(line.line_total).toLocaleString("es-MX", { style: "currency", currency: "MXN" })}</span>
          </div>
        ))}
        {!sale.lines.length && <p className="py-3 text-sm text-gray-500">No hay partidas visibles en esta cuenta.</p>}
      </div>
      {sale.status === "completed" && available.length > 0 && (
        <div className="mt-4 grid gap-5 lg:grid-cols-2">
          {returnable.length > 0 && <form action={returnAction} onSubmit={(event) => submitKey(event, "return-" + sale.id)} className="space-y-3 rounded-xl bg-[#f7f8f4] p-4">
            <input type="hidden" name="sale_id" value={sale.id} />
            <input type="hidden" name="idempotency_key" defaultValue="" />
            <input type="hidden" name="items" value={JSON.stringify(returnItems)} />
            <h3 className="font-semibold text-[#142B24]">Devolución parcial</h3>
            {returnable.map((line) => (
              <label key={line.sale_item_id} className="flex items-center justify-between gap-2 text-sm">
                <span>{line.product_name}<small className="block text-gray-500">Máximo {line.available_quantity}</small></span>
                <input type="number" min="0" max={line.available_quantity} step="0.001" inputMode="decimal" aria-label={"Cantidad a devolver " + line.product_name} value={quantities[line.sale_item_id] || ""} onChange={(event) => setQuantities((old) => ({ ...old, [line.sale_item_id]: event.target.value }))} className="w-28 rounded-lg border px-2 py-2" />
              </label>
            ))}
            <label className="block text-sm">Motivo<textarea name="reason" required minLength={3} maxLength={240} value={reason} onChange={(event) => setReason(event.target.value)} className="mt-1 block w-full rounded-lg border px-3 py-2" /></label>
            <button disabled={returning || !returnItems.length} className="rounded-lg bg-[#247A57] px-4 py-2 font-semibold text-white disabled:opacity-50">Registrar devolución</button>
            <Feedback state={returnState} operation={"return-" + sale.id} />
          </form>}
          <form action={cancelAction} onSubmit={(event) => submitKey(event, "cancel-" + sale.id)} className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
            <input type="hidden" name="sale_id" value={sale.id} />
            <input type="hidden" name="idempotency_key" defaultValue="" />
            <h3 className="font-semibold text-amber-950">Cancelar venta completa</h3>
            <p className="text-sm text-amber-900">La operación existente de Supabase restituye artículos, registra el reembolso y conserva auditoría. Para efectivo requiere una caja abierta con saldo suficiente.</p>
            <label className="block text-sm">Motivo de cancelación<input name="reason" required minLength={3} maxLength={240} value={reason} onChange={(event) => setReason(event.target.value)} className="mt-1 block w-full rounded-lg border px-3 py-2" /></label>
            <button disabled={cancelling} className="rounded-lg border border-amber-800 px-4 py-2 font-semibold text-amber-950 disabled:opacity-50">Cancelar y reembolsar</button>
            <Feedback state={cancelState} operation={"cancel-" + sale.id} />
          </form>
        </div>
      )}
    </article>
  );
}

export function SalesHistory({ sales }: { sales: Sale[] }) {
  return (
    <section className="space-y-4">
      <h2 className="font-display text-lg font-bold text-[#142B24]">Historial y devoluciones</h2>
      {sales.map((sale) => <SaleCard key={sale.id} sale={sale} />)}
      {!sales.length && <p className="rounded-xl border bg-white p-5 text-sm text-gray-600">Aún no hay ventas recientes de esta cuenta.</p>}
    </section>
  );
}
