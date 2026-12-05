"use client";
import { useActionState, useEffect, useMemo, useState, type FormEvent } from "react";
import Decimal from "decimal.js";
import type { ActionState } from "@/lib/supabase/contracts";
import { receiveMultiPurchaseAction } from "./actions";

type Product={id:string;sku:string;name:string;unit:string};
type Supplier={id:string;name:string};
type Row={product_id:string;package_quantity:string;units_per_purchase:string;package_cost:string};
const idle:ActionState={status:"idle",message:""};
const storageKey="plb.supabase-test.pending.multi-purchase";
function currency(v:Decimal){return v.toNumber().toLocaleString("es-MX",{style:"currency",currency:"MXN"})}
export function PurchaseManager({products,suppliers}:{products:Product[];suppliers:Supplier[]}){
 const [state,action,pending]=useActionState(receiveMultiPurchaseAction,idle);
 const [rows,setRows]=useState<Row[]>([{product_id:"",package_quantity:"1",units_per_purchase:"1",package_cost:""}]);
 const [method,setMethod]=useState("transfer");
 const filtered=useMemo(()=>rows.filter(r=>r.product_id&&r.package_quantity&&r.units_per_purchase&&r.package_cost),[rows]);
 const payload=JSON.stringify(filtered);
 const total=filtered.reduce((sum,r)=>{try{return sum.plus(new Decimal(r.package_quantity).mul(r.package_cost))}catch{return sum}},new Decimal(0));
 useEffect(()=>{if(state.status==="success")sessionStorage.removeItem(storageKey)},[state.status]);
 function submit(e:FormEvent<HTMLFormElement>){const saved=sessionStorage.getItem(storageKey);const key=saved&&/^[0-9a-f-]{36}$/i.test(saved)?saved:crypto.randomUUID();sessionStorage.setItem(storageKey,key);const f=e.currentTarget;const k=f.elements.namedItem("idempotency_key");if(k instanceof HTMLInputElement)k.value=key;const i=f.elements.namedItem("items");if(i instanceof HTMLInputElement)i.value=payload}
 function change(index:number,field:keyof Row,value:string){setRows(old=>old.map((r,i)=>i===index?{...r,[field]:value}:r))}
 return <div className="space-y-5">
  <header><p className="text-sm font-semibold text-[#247A57]">Supabase de pruebas · compra atómica</p><h1 className="mt-1 font-display text-3xl font-bold text-[#142B24]">Compras</h1><p className="mt-2 text-sm text-gray-600">Captura por pieza, caja o paquete. La RPC valida la operación, registra existencias y calcula el costo promedio.</p></header>
  {!suppliers.length||!products.length?<section className="rounded-xl border bg-white p-5 text-sm text-gray-700">Se requiere al menos un proveedor y un producto activo. Regístralos en Catálogo y Proveedores.</section>:
  <section className="rounded-2xl border border-[#dfe6df] bg-white p-5 shadow-sm"><form action={action} onSubmit={submit} className="space-y-5">
   <input type="hidden" name="idempotency_key" defaultValue=""/><input type="hidden" name="items" value={payload}/>
   <div className="grid gap-3 sm:grid-cols-2"><label className="text-sm">Proveedor<select name="supplier_id" required className="mt-1 block w-full rounded-lg border bg-white px-3 py-3"><option value="">Selecciona proveedor</option>{suppliers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label className="text-sm">Método de pago<select name="payment_method" value={method} onChange={e=>setMethod(e.target.value)} className="mt-1 block w-full rounded-lg border bg-white px-3 py-3"><option value="transfer">Transferencia</option><option value="card">Tarjeta</option><option value="cash">Efectivo</option></select></label></div>
   <div className="space-y-3">{rows.map((row,index)=><fieldset key={index} className="grid gap-3 rounded-xl border border-[#e2e8e3] p-4 sm:grid-cols-2 lg:grid-cols-5"><legend className="px-2 text-sm font-semibold">Partida {index+1}</legend><label className="text-sm">Producto<select required value={row.product_id} onChange={e=>change(index,"product_id",e.target.value)} className="mt-1 block w-full rounded-lg border bg-white px-3 py-2"><option value="">Seleccionar</option>{products.map(p=><option key={p.id} value={p.id}>{p.name} · {p.sku}</option>)}</select></label><label className="text-sm">Presentación<input required maxLength={32} value={row.units_per_purchase==="1"?"Pieza":""} onChange={()=>{}} placeholder="Caja / paquete" className="mt-1 block w-full rounded-lg border px-3 py-2"/><span className="sr-only">La equivalencia se captura en el siguiente campo.</span></label><label className="text-sm">Unidades por presentación<input required inputMode="decimal" pattern="(?:0|[1-9][0-9]{0,10})(?:\.[0-9]{1,3})?" value={row.units_per_purchase} onChange={e=>change(index,"units_per_purchase",e.target.value)} className="mt-1 block w-full rounded-lg border px-3 py-2"/></label><label className="text-sm">Cantidad de paquetes<input required inputMode="decimal" pattern="(?:0|[1-9][0-9]{0,10})(?:\.[0-9]{1,3})?" value={row.package_quantity} onChange={e=>change(index,"package_quantity",e.target.value)} className="mt-1 block w-full rounded-lg border px-3 py-2"/></label><label className="text-sm">Costo por presentación MXN<input required inputMode="decimal" pattern="(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,2})?" value={row.package_cost} onChange={e=>change(index,"package_cost",e.target.value)} className="mt-1 block w-full rounded-lg border px-3 py-2"/></label><div className="flex items-center justify-between sm:col-span-2 lg:col-span-5"><small className="text-gray-500">Unidades base: {row.package_quantity&&row.units_per_purchase?new Decimal(row.package_quantity).mul(row.units_per_purchase).toString():"—"}</small>{rows.length>1&&<button type="button" onClick={()=>setRows(old=>old.filter((_,i)=>i!==index))} className="text-sm text-red-700 underline">Quitar partida</button>}</div></fieldset>)}</div>
   <div className="flex flex-wrap items-center justify-between gap-3"><button type="button" disabled={rows.length>=100} onClick={()=>setRows(old=>[...old,{product_id:"",package_quantity:"1",units_per_purchase:"1",package_cost:""}])} className="rounded-lg border px-4 py-2 font-semibold">Agregar partida</button><p className="text-sm font-semibold">Total estimado: {currency(total)} <span className="font-normal text-gray-500">(el servidor determina el importe final)</span></p></div>
   <button disabled={pending||!filtered.length} className="w-full rounded-lg bg-[#142B24] px-5 py-3 font-semibold text-white disabled:opacity-50">{pending?"Registrando compra…":"Confirmar compra"}</button>
  </form>{state.message&&<p role={state.status==="error"?"alert":"status"} className="mt-3 rounded-lg bg-[#e8f0e9] p-3 text-sm">{state.message}</p>}</section>}
 </div>
}
