"use client";

import {
  useActionState,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent
} from "react";
import type { ActionState } from "@/lib/supabase/contracts";
import {
  closeCashAction,
  createSaleAction,
  openCashAction,
  receivePurchaseAction
} from "../auth-actions";

type Product = {
  id: string;
  sku: string;
  name: string;
  stock: number;
  sale_price: number;
  min_stock: number;
};
type Supplier = { id: string; name: string };
type CashSession = {
  id: string;
  opening_amount: number;
  opened_at: string;
};

const idle: ActionState = { status: "idle", message: "" };
const pendingSaleEvent = "plb-supabase-pending-sale";

function subscribePendingSale(callback: () => void) {
  window.addEventListener(pendingSaleEvent, callback);
  return () => window.removeEventListener(pendingSaleEvent, callback);
}

function getPendingSaleSnapshot() {
  return window.sessionStorage.getItem("plb.supabase-test.pending.create-sale.payload") || "";
}

function newKey() {
  return crypto.randomUUID();
}

function useIdempotencySubmit(name: string, state: ActionState) {
  const keyRef = useRef("");
  const storageKey = "plb.supabase-test.pending." + name;
  const prepare = (event: FormEvent<HTMLFormElement>) => {
    const saved = sessionStorage.getItem(storageKey);
    const key = keyRef.current || (saved && /^[0-9a-f-]{36}$/i.test(saved) ? saved : newKey());
    keyRef.current = key;
    sessionStorage.setItem(storageKey, key);
    const input = event.currentTarget.elements.namedItem("idempotency_key");
    if (input instanceof HTMLInputElement) input.value = key;
  };
  useEffect(() => {
    if (state.status === "success") {
      sessionStorage.removeItem(storageKey);
      sessionStorage.removeItem(storageKey + ".payload");
      window.dispatchEvent(new Event(pendingSaleEvent));
      keyRef.current = "";
    }
  }, [name, state.message, state.status, storageKey]);
  return prepare;
}

function Feedback({ state }: { state: ActionState }) {
  if (!state.message) return null;
  return (
    <p
      role={state.status === "error" ? "alert" : "status"}
      className={
        state.status === "error"
          ? "mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-900"
          : "mt-3 rounded-lg bg-[#e8f0e9] p-3 text-sm text-[#142B24]"
      }
    >
      {state.message}
    </p>
  );
}

function CashPanel({ session }: { session: CashSession | null }) {
  const [openState, openForm, opening] = useActionState(openCashAction, idle);
  const [closeState, closeForm, closing] = useActionState(closeCashAction, idle);
  const prepareOpen = useIdempotencySubmit("open-cash", openState);
  const prepareClose = useIdempotencySubmit("close-cash", closeState);
  return (
    <section className="rounded-2xl border border-[#dfe6df] bg-white p-5 shadow-sm">
      <h2 className="font-display text-lg font-bold text-[#142B24]">Caja de esta sesión</h2>
      {session ? (
        <>
          <p className="mt-2 text-sm text-gray-600">
            Abierta {new Date(session.opened_at).toLocaleString("es-MX")} · Fondo inicial:{" "}
            {Number(session.opening_amount).toLocaleString("es-MX", {
              style: "currency",
              currency: "MXN"
            })}
          </p>
          <form
            action={closeForm}
            onSubmit={prepareClose}
            className="mt-4 flex flex-wrap items-end gap-3"
          >
            <input type="hidden" name="session_id" value={session.id} />
            <input type="hidden" name="idempotency_key" defaultValue="" />
            <label className="text-sm">
              Efectivo contado
              <input
                name="counted_amount"
                inputMode="decimal"
                required
                pattern="(?:0|[1-9][0-9]{0,11})(?:\\.[0-9]{1,2})?"
                className="mt-1 block rounded-lg border px-3 py-2"
              />
            </label>
            <button
              disabled={closing}
              className="rounded-lg border border-[#142B24] px-4 py-2 font-semibold text-[#142B24] disabled:opacity-50"
            >
              {closing ? "Cerrando..." : "Cerrar caja"}
            </button>
          </form>
          <Feedback state={closeState} />
        </>
      ) : (
        <>
          <p className="mt-2 text-sm text-gray-600">
            Abre tu sesión para habilitar cobros en este entorno.
          </p>
          <form
            action={openForm}
            onSubmit={prepareOpen}
            className="mt-4 flex flex-wrap items-end gap-3"
          >
            <input type="hidden" name="idempotency_key" defaultValue="" />
            <label className="text-sm">
              Fondo inicial MXN
              <input
                name="opening_amount"
                inputMode="decimal"
                defaultValue="0.00"
                required
                pattern="(?:0|[1-9][0-9]{0,11})(?:\\.[0-9]{1,2})?"
                className="mt-1 block rounded-lg border px-3 py-2"
              />
            </label>
            <button
              disabled={opening}
              className="rounded-lg bg-[#247A57] px-4 py-2 font-semibold text-white disabled:opacity-50"
            >
              {opening ? "Abriendo..." : "Abrir caja"}
            </button>
          </form>
          <Feedback state={openState} />
        </>
      )}
    </section>
  );
}

function SalePanel({ products, hasOpenCash }: { products: Product[]; hasOpenCash: boolean }) {
  const [state, action, pending] = useActionState(createSaleAction, idle);
  const prepareSale = useIdempotencySubmit("create-sale", state);
  const savedPayload = useSyncExternalStore(subscribePendingSale, getPendingSaleSnapshot, () => "");
  let savedQuantities: Record<string, string> = {};
  try {
    const savedItems = JSON.parse(savedPayload) as { product_id: string; quantity: string }[];
    savedQuantities = Object.fromEntries(
      savedItems.map((item) => [item.product_id, item.quantity])
    );
  } catch {
    savedQuantities = {};
  }
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [payment, setPayment] = useState("cash");
  const effectiveQuantities = { ...savedQuantities, ...quantities };
  const payload = products
    .filter((product) => Number(effectiveQuantities[product.id] || 0) > 0)
    .map((product) => ({ product_id: product.id, quantity: effectiveQuantities[product.id] }));
  return (
    <section className="rounded-2xl border border-[#dfe6df] bg-white p-5 shadow-sm">
      <h2 className="font-display text-lg font-bold text-[#142B24]">
        Punto de venta · base de pruebas
      </h2>
      <p className="mt-1 text-sm text-gray-600">
        El servidor vuelve a consultar precio y stock. No se aceptan totales calculados por el
        navegador.
      </p>
      {!hasOpenCash && (
        <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
          Abre caja antes de confirmar ventas.
        </p>
      )}
      {products.length ? (
        <form
          action={action}
          onSubmit={(event) => {
            prepareSale(event);
            const itemsField = event.currentTarget.elements.namedItem("items");
            if (itemsField instanceof HTMLInputElement) {
              sessionStorage.setItem(
                "plb.supabase-test.pending.create-sale.payload",
                itemsField.value
              );
            }
          }}
          className="mt-4"
        >
          <input type="hidden" name="idempotency_key" defaultValue="" />
          <input type="hidden" name="items" value={JSON.stringify(payload)} />
          <div className="divide-y">
            {products.map((product) => (
              <label
                key={product.id}
                className="grid grid-cols-[1fr_8rem_6rem] items-center gap-3 py-3 text-sm"
              >
                <span>
                  <strong>{product.name}</strong>
                  <small className="block text-gray-500">
                    {product.sku} · stock {product.stock}
                  </small>
                </span>
                <span className="text-right">
                  {Number(product.sale_price).toLocaleString("es-MX", {
                    style: "currency",
                    currency: "MXN"
                  })}
                </span>
                <input
                  type="number"
                  min="0"
                  max={product.stock}
                  step="1"
                  inputMode="numeric"
                  aria-label={"Cantidad " + product.name}
                  value={effectiveQuantities[product.id] || ""}
                  onChange={(event) =>
                    setQuantities((old) => ({ ...old, [product.id]: event.target.value }))
                  }
                  className="w-full rounded-lg border px-2 py-2"
                />
              </label>
            ))}
          </div>
          <label className="mt-3 block text-sm">
            Método de pago
            <select
              name="payment_method"
              value={payment}
              onChange={(event) => setPayment(event.target.value)}
              className="mt-1 block rounded-lg border bg-white px-3 py-2"
            >
              <option value="cash">Efectivo</option>
              <option value="card">Tarjeta</option>
              <option value="transfer">Transferencia</option>
            </select>
          </label>
          <button
            disabled={!payload.length || !hasOpenCash || pending}
            className="mt-4 rounded-lg bg-[#142B24] px-5 py-3 font-semibold text-white disabled:opacity-50"
          >
            {pending ? "Confirmando en servidor..." : "Confirmar venta"}
          </button>
          <Feedback state={state} />
        </form>
      ) : (
        <p className="mt-4 text-sm text-gray-600">
          No hay artículos activos en el catálogo de pruebas.
        </p>
      )}
    </section>
  );
}

function PurchasePanel({ products, suppliers }: { products: Product[]; suppliers: Supplier[] }) {
  const [state, action, pending] = useActionState(receivePurchaseAction, idle);
  const preparePurchase = useIdempotencySubmit("receive-purchase", state);
  if (!suppliers.length) {
    return (
      <section className="rounded-2xl border border-[#dfe6df] bg-white p-5 shadow-sm">
        <h2 className="font-display text-lg font-bold text-[#142B24]">Compras</h2>
        <p className="mt-2 text-sm text-gray-600">
          No hay proveedores en el proyecto de pruebas. Un administrador debe registrarlos antes de
          capturar compras.
        </p>
      </section>
    );
  }
  return (
    <section className="rounded-2xl border border-[#dfe6df] bg-white p-5 shadow-sm">
      <h2 className="font-display text-lg font-bold text-[#142B24]">Registrar compra</h2>
      <p className="mt-1 text-sm text-gray-600">
        Solo propietario y administrador. El costo promedio ponderado se calcula en la RPC.
      </p>
      <form action={action} onSubmit={preparePurchase} className="mt-4 grid gap-3 sm:grid-cols-2">
        <input type="hidden" name="idempotency_key" defaultValue="" />
        <label className="text-sm">
          Proveedor
          <select
            name="supplier_id"
            required
            className="mt-1 block w-full rounded-lg border bg-white px-3 py-2"
          >
            <option value="">Seleccionar</option>
            {suppliers.map((supplier) => (
              <option key={supplier.id} value={supplier.id}>
                {supplier.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Artículo
          <select
            name="product_id"
            required
            className="mt-1 block w-full rounded-lg border bg-white px-3 py-2"
          >
            <option value="">Seleccionar</option>
            {products.map((product) => (
              <option key={product.id} value={product.id}>
                {product.name} · {product.sku}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Cantidad
          <input
            name="quantity"
            type="number"
            min="0.001"
            step="0.001"
            required
            className="mt-1 block w-full rounded-lg border px-3 py-2"
          />
        </label>
        <label className="text-sm">
          Costo unitario
          <input
            name="unit_cost"
            type="number"
            min="0"
            step="0.0001"
            required
            className="mt-1 block w-full rounded-lg border px-3 py-2"
          />
        </label>
        <label className="text-sm">
          Método de pago
          <select
            name="payment_method"
            className="mt-1 block w-full rounded-lg border bg-white px-3 py-2"
          >
            <option value="transfer">Transferencia</option>
            <option value="card">Tarjeta</option>
            <option value="cash">Efectivo</option>
          </select>
        </label>
        <button
          disabled={pending}
          className="self-end rounded-lg bg-[#247A57] px-4 py-2.5 font-semibold text-white disabled:opacity-50"
        >
          {pending ? "Registrando..." : "Registrar compra"}
        </button>
      </form>
      <Feedback state={state} />
    </section>
  );
}

export function DatabaseOperations({
  role,
  products,
  suppliers,
  cashSession
}: {
  role: "owner" | "admin" | "seller";
  products: Product[];
  suppliers: Supplier[];
  cashSession: CashSession | null;
}) {
  return (
    <div className="space-y-5">
      <CashPanel session={cashSession} />
      <SalePanel products={products} hasOpenCash={Boolean(cashSession)} />
      {role !== "seller" && <PurchasePanel products={products} suppliers={suppliers} />}
    </div>
  );
}
