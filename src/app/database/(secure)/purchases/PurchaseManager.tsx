"use client";

import { useActionState, useEffect, useMemo, useState, type FormEvent } from "react";
import Decimal from "decimal.js";
import type { ActionState } from "@/lib/supabase/contracts";
import { receiveMultiPurchaseAction } from "./actions";

type Product = { id: string; sku: string; name: string; unit: string };
type Supplier = { id: string; name: string };
type Row = {
  product_id: string;
  purchase_unit: string;
  package_quantity: string;
  units_per_purchase: string;
  package_cost: string;
};
const idle: ActionState = { status: "idle", message: "" };
const storageKey = "plb.supabase-test.pending.multi-purchase";

function safeDecimal(value: string) {
  try {
    return new Decimal(value || "0");
  } catch {
    return new Decimal(0);
  }
}
function formatUnits(quantity: string, unitsPerPackage: string) {
  try {
    return new Decimal(quantity).mul(unitsPerPackage).toString();
  } catch {
    return "—";
  }
}
function currency(value: Decimal) {
  return value.toNumber().toLocaleString("es-MX", { style: "currency", currency: "MXN" });
}
function emptyRow(): Row {
  return {
    product_id: "",
    purchase_unit: "Pieza",
    package_quantity: "1",
    units_per_purchase: "1",
    package_cost: ""
  };
}

export function PurchaseManager({
  products,
  suppliers
}: {
  products: Product[];
  suppliers: Supplier[];
}) {
  const [state, action, pending] = useActionState(receiveMultiPurchaseAction, idle);
  const [rows, setRows] = useState<Row[]>([emptyRow()]);
  const [method, setMethod] = useState("transfer");
  const [supplier, setSupplier] = useState("");
  const filtered = useMemo(
    () =>
      rows.filter(
        (row) =>
          row.product_id &&
          row.purchase_unit.trim() &&
          row.package_quantity &&
          row.units_per_purchase &&
          row.package_cost
      ),
    [rows]
  );
  const payload = JSON.stringify(
    filtered.map((row) => ({
      ...row,
      quantity: safeDecimal(row.package_quantity).mul(row.units_per_purchase).toFixed(3),
      unit_cost: safeDecimal(row.package_cost)
        .div(safeDecimal(row.units_per_purchase).isZero() ? 1 : row.units_per_purchase)
        .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
        .toFixed(4)
    }))
  );
  const total = filtered.reduce(
    (sum, row) =>
      sum.plus(safeDecimal(row.package_quantity).mul(safeDecimal(row.package_cost))),
    new Decimal(0)
  );

  useEffect(() => {
    if (state.status === "success") sessionStorage.removeItem(storageKey);
  }, [state.status]);

  function invalidateRetryKey() {
    sessionStorage.removeItem(storageKey);
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    const saved = sessionStorage.getItem(storageKey);
    const key =
      saved && /^[0-9a-f-]{36}$/i.test(saved) ? saved : crypto.randomUUID();
    sessionStorage.setItem(storageKey, key);
    const form = event.currentTarget;
    const keyField = form.elements.namedItem("idempotency_key");
    const itemsField = form.elements.namedItem("items");
    if (keyField instanceof HTMLInputElement) keyField.value = key;
    if (itemsField instanceof HTMLInputElement) itemsField.value = payload;
  }
  function change(index: number, field: keyof Row, value: string) {
    invalidateRetryKey();
    setRows((old) => old.map((row, rowIndex) => (rowIndex === index ? { ...row, [field]: value } : row)));
  }

  return (
    <div className="space-y-5">
      <header>
        <p className="text-sm font-semibold text-[#247A57]">Supabase de pruebas · compra atómica</p>
        <h1 className="mt-1 font-display text-3xl font-bold text-[#142B24]">Compras</h1>
        <p className="mt-2 text-sm text-gray-600">
          Registra varias partidas por pieza, caja o paquete. La equivalencia se convierte a
          unidades base y la RPC confirma existencias, costo promedio y pago en una transacción.
        </p>
      </header>
      {!suppliers.length || !products.length ? (
        <section className="rounded-xl border bg-white p-5 text-sm text-gray-700">
          Se requiere al menos un proveedor y un producto activo. Regístralos en Catálogo y
          Proveedores.
        </section>
      ) : (
        <section className="rounded-2xl border border-[#dfe6df] bg-white p-5 shadow-sm">
          <form action={action} onSubmit={submit} className="space-y-5">
            <input type="hidden" name="idempotency_key" defaultValue="" />
            <input type="hidden" name="items" value={payload} />
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm">
                Proveedor
                <select
                  name="supplier_id"
                  value={supplier}
                  onChange={(event) => {
                    invalidateRetryKey();
                    setSupplier(event.target.value);
                  }}
                  required
                  className="mt-1 block w-full rounded-lg border bg-white px-3 py-3"
                >
                  <option value="">Selecciona proveedor</option>
                  {suppliers.map((item) => (
                    <option key={item.id} value={item.id}>{item.name}</option>
                  ))}
                </select>
              </label>
              <label className="text-sm">
                Método de pago
                <select
                  name="payment_method"
                  value={method}
                  onChange={(event) => {
                    invalidateRetryKey();
                    setMethod(event.target.value);
                  }}
                  className="mt-1 block w-full rounded-lg border bg-white px-3 py-3"
                >
                  <option value="transfer">Transferencia</option>
                  <option value="card">Tarjeta</option>
                  <option value="cash">Efectivo</option>
                </select>
              </label>
            </div>
            <div className="space-y-3">
              {rows.map((row, index) => (
                <fieldset
                  key={index}
                  className="grid gap-3 rounded-xl border border-[#e2e8e3] p-4 sm:grid-cols-2 lg:grid-cols-5"
                >
                  <legend className="px-2 text-sm font-semibold">Partida {index + 1}</legend>
                  <label className="text-sm">
                    Producto
                    <select
                      required
                      value={row.product_id}
                      onChange={(event) => change(index, "product_id", event.target.value)}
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
                    Presentación
                    <input
                      required
                      maxLength={32}
                      value={row.purchase_unit}
                      onChange={(event) => change(index, "purchase_unit", event.target.value)}
                      placeholder="Caja / paquete"
                      className="mt-1 block w-full rounded-lg border px-3 py-2"
                    />
                  </label>
                  <label className="text-sm">
                    Unidades por presentación
                    <input
                      required
                      inputMode="decimal"
                      pattern="(?:0|[1-9][0-9]{0,10})(?:\.[0-9]{1,3})?"
                      value={row.units_per_purchase}
                      onChange={(event) => change(index, "units_per_purchase", event.target.value)}
                      className="mt-1 block w-full rounded-lg border px-3 py-2"
                    />
                  </label>
                  <label className="text-sm">
                    Cantidad de paquetes
                    <input
                      required
                      inputMode="decimal"
                      pattern="(?:0|[1-9][0-9]{0,10})(?:\.[0-9]{1,3})?"
                      value={row.package_quantity}
                      onChange={(event) => change(index, "package_quantity", event.target.value)}
                      className="mt-1 block w-full rounded-lg border px-3 py-2"
                    />
                  </label>
                  <label className="text-sm">
                    Costo por presentación MXN
                    <input
                      required
                      inputMode="decimal"
                      pattern="(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,2})?"
                      value={row.package_cost}
                      onChange={(event) => change(index, "package_cost", event.target.value)}
                      className="mt-1 block w-full rounded-lg border px-3 py-2"
                    />
                  </label>
                  <div className="flex items-center justify-between sm:col-span-2 lg:col-span-5">
                    <small className="text-gray-500">
                      Unidades base: {formatUnits(row.package_quantity, row.units_per_purchase)}
                    </small>
                    {rows.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          invalidateRetryKey();
                          setRows((old) => old.filter((_, rowIndex) => rowIndex !== index));
                        }}
                        className="text-sm text-red-700 underline"
                      >
                        Quitar partida
                      </button>
                    )}
                  </div>
                </fieldset>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                disabled={rows.length >= 100}
                onClick={() => {
                  invalidateRetryKey();
                  setRows((old) => [...old, emptyRow()]);
                }}
                className="rounded-lg border px-4 py-2 font-semibold"
              >
                Agregar partida
              </button>
              <p className="text-sm font-semibold">
                Total estimado: {currency(total)}{" "}
                <span className="font-normal text-gray-500">
                  (el servidor determina y registra el importe final)
                </span>
              </p>
            </div>
            <button
              disabled={pending || !filtered.length}
              className="w-full rounded-lg bg-[#142B24] px-5 py-3 font-semibold text-white disabled:opacity-50"
            >
              {pending ? "Registrando compra…" : "Confirmar compra"}
            </button>
          </form>
          {state.message && (
            <p
              role={state.status === "error" ? "alert" : "status"}
              className="mt-3 rounded-lg bg-[#e8f0e9] p-3 text-sm"
            >
              {state.message}
            </p>
          )}
        </section>
      )}
    </div>
  );
}
