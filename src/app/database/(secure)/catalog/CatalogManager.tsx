"use client";
import type { WorkspaceCatalog } from "@/lib/supabase/workspace-catalog";
import { useHydrated } from "./useHydrated";
import { useWorkspaceCatalog } from "./useWorkspaceCatalog";

import { useActionState, useEffect, useState, type FormEvent } from "react";
import type { ActionState } from "@/lib/supabase/contracts";
import { adjustStockAction, createProductAction, setProductPriceAction, updateProductAction, updateProductDisplayAction } from "./actions";

type Option = { id:string; name:string };
type Movement = { id:string; product_id:string; kind:string; quantity:number; note:string|null; created_at:string ; product_name:string };
type Props = { role:"owner"|"admin"|"seller"; initialCatalog:WorkspaceCatalog|null; categories:Option[]; suppliers:Option[]; movements:Movement[] };
const idle:ActionState={status:"idle",message:""};
const money=(v:number)=>Number(v).toLocaleString("es-MX",{style:"currency",currency:"MXN"});
const keyName="plb.supabase-test.catalog.";
const pageSize=30;

function prepare(event:FormEvent<HTMLFormElement>, name:string) {
  const form=event.currentTarget;
  const storageId=keyName+name;
  const formData=new FormData(form);
  formData.delete("idempotency_key");
  const signature=JSON.stringify(Array.from(formData.entries()));
  const saved=sessionStorage.getItem(storageId);
  const oldSignature=sessionStorage.getItem(storageId+".payload");
  const key=oldSignature===signature&&saved&&/^[0-9a-f-]{36}$/i.test(saved)?saved:crypto.randomUUID();
  sessionStorage.setItem(storageId,key);
  sessionStorage.setItem(storageId+".payload",signature);
  const field=form.elements.namedItem("idempotency_key");
  if(field instanceof HTMLInputElement)field.value=key;
}
function Status({state}:{state:ActionState}) {
  return state.message?<p role={state.status==="error"?"alert":"status"} className={state.status==="error"?"mt-2 rounded-lg bg-red-50 p-3 text-sm text-red-900":"mt-2 rounded-lg bg-[#e8f0e9] p-3 text-sm text-[#142B24]"}>{state.message}</p>:null;
}
function KeyCleanup({state,name}:{state:ActionState;name:string}) {
  useEffect(()=>{if(state.status==="success"){sessionStorage.removeItem(keyName+name);sessionStorage.removeItem(keyName+name+".payload")}},[name,state.status]);
  return null;
}
export function CatalogManager({role,initialCatalog,categories,suppliers,movements}:Props) {
  const hydrated=useHydrated();
  const [query,setQuery]=useState("");
  const [generatedSku,setGeneratedSku]=useState("");
  const [category,setCategory]=useState("");
  const [requestedPage,setPage]=useState(0);
  const [retry,setRetry]=useState(0);
  function refreshing(action:(previous:ActionState,body:FormData)=>Promise<ActionState>) {
    return async (previous:ActionState,body:FormData)=>{
      const result=await action(previous,body);
      if(result.status==="success")setRetry(current=>current+1);
      return result;
    };
  }
  const [createState,createAction,creating]=useActionState(refreshing(createProductAction),idle);
  const [editState,editAction,editing]=useActionState(refreshing(updateProductAction),idle);
  const [priceState,priceAction,pricing]=useActionState(refreshing(setProductPriceAction),idle);
  const [stockState,stockAction,adjusting]=useActionState(refreshing(adjustStockAction),idle);
  const [displayState,displayAction,displaying]=useActionState(refreshing(updateProductDisplayAction),idle);
  const canManage=role!=="seller";
  const {catalog,loading}=useWorkspaceCatalog({mode:"catalog",query,category:category||undefined,page:requestedPage},initialCatalog,retry);
  const pageCount=Math.max(1,Math.ceil((catalog?.total??0)/pageSize));
  const page=catalog?.page??0;
  const visible=catalog?.items??[];
  return <div className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><p className="text-sm font-semibold text-[#247A57]">Supabase de pruebas · datos del servidor</p><h1 className="mt-1 font-display text-3xl font-bold text-[#142B24]">Catálogo e inventario</h1><p className="mt-2 text-sm text-gray-600">Los cambios se validan con RPC transaccionales. No hay fallback a DEMO LOCAL.</p></div>
      <div className="grid w-full gap-2 sm:max-w-xl sm:grid-cols-[minmax(0,1fr)_12rem]"><input type="search" disabled={!hydrated} maxLength={120} value={query} onChange={e=>{setQuery(e.target.value);setPage(0);}} placeholder="Buscar por nombre o SKU" aria-label="Buscar productos" className="w-full rounded-lg border px-4 py-3"/><select value={category} onChange={e=>{setCategory(e.target.value);setPage(0);}} aria-label="Filtrar por categoría" className="rounded-lg border bg-white px-3 py-3"><option value="">Todas las categorías</option>{categories.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
    </div>
    {canManage&&<details className="rounded-2xl border border-[#dfe6df] bg-white p-5 shadow-sm">
      <summary className="cursor-pointer font-display text-lg font-bold text-[#142B24]">Alta de producto</summary>
      <form action={createAction} onSubmit={e=>prepare(e,"create-product")} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <input type="hidden" name="idempotency_key" defaultValue=""/>
        <label className="text-sm">SKU<input name="sku" value={generatedSku} onFocus={()=>{if(!generatedSku)setGeneratedSku("PLB-"+crypto.randomUUID().slice(0,8).toUpperCase())}} onChange={e=>setGeneratedSku(e.target.value)} required maxLength={64} className="mt-1 block w-full rounded-lg border px-3 py-2"/></label>
        <label className="text-sm">Nombre<input name="name" required maxLength={160} className="mt-1 block w-full rounded-lg border px-3 py-2"/></label>
        <label className="text-sm">Unidad<input name="unit" defaultValue="pieza" required className="mt-1 block w-full rounded-lg border px-3 py-2"/></label>
        <label className="text-sm">Categoría<select name="category_id" defaultValue="" className="mt-1 block w-full rounded-lg border bg-white px-3 py-2"><option value="">Sin categoría</option>{categories.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        <label className="text-sm">Proveedor<select name="supplier_id" defaultValue="" className="mt-1 block w-full rounded-lg border bg-white px-3 py-2"><option value="">Sin proveedor</option>{suppliers.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        <label className="text-sm">Costo unitario MXN<input name="unit_cost" inputMode="decimal" defaultValue="0.0000" required pattern="(?:0|[1-9][0-9]{0,9})(?:\.[0-9]{1,4})?" className="mt-1 block w-full rounded-lg border px-3 py-2"/></label>
        <label className="text-sm">Precio de venta MXN<input name="sale_price" inputMode="decimal" defaultValue="0.00" required pattern="(?:0|[1-9][0-9]{0,9})(?:\.[0-9]{1,4})?" className="mt-1 block w-full rounded-lg border px-3 py-2"/></label>
        <label className="text-sm">Stock mínimo<input name="min_stock" inputMode="decimal" defaultValue="0" required pattern="(?:0|[1-9][0-9]{0,10})(?:\.[0-9]{1,3})?" className="mt-1 block w-full rounded-lg border px-3 py-2"/></label>
        <button disabled={creating} className="self-end rounded-lg bg-[#247A57] px-4 py-3 font-semibold text-white disabled:opacity-50">{creating?"Guardando…":"Crear producto"}</button>
      </form><Status state={createState}/><KeyCleanup state={createState} name="create-product"/>
    </details>}
    <section className="overflow-hidden rounded-2xl border border-[#dfe6df] bg-white shadow-sm">
      <div className="flex items-center justify-between border-b px-5 py-4"><h2 className="font-display text-lg font-bold text-[#142B24]">Existencias</h2><span className="text-sm text-gray-500">{catalog?.total??"—"} artículos</span></div>
      {loading?<p role="status" className="p-6">Buscando artículos…</p>:!catalog?<div className="p-6"><p role="alert">No se pudo consultar el catálogo.</p><button type="button" onClick={()=>setRetry(value=>value+1)}>Reintentar</button></div>:!visible.length?<p className="p-6 text-sm text-gray-600">{query?"No hay coincidencias.":"El catálogo está vacío."}</p>:
      <div className="divide-y">{visible.map(p=><article key={p.id} className="grid gap-4 p-5 lg:grid-cols-[minmax(12rem,1fr)_9rem_9rem_minmax(18rem,1.5fr)] lg:items-start">
        <div><div className="flex flex-wrap items-center gap-2"><strong>{p.name}</strong>{p.stock<=p.min_stock&&<span className="rounded-full bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-900">Resurtir</span>}{!p.is_active&&<span className="text-xs text-gray-500">Inactivo</span>}{p.is_favorite&&<span className="rounded-full bg-[#fbf8ef] px-2 py-1 text-xs text-[#705d2f]">Favorito</span>}</div>{p.image_url&&<a className="mt-1 inline-block text-xs text-[#247A57] underline" href={p.image_url} target="_blank" rel="noreferrer">Ver fotografía</a>}<small className="mt-1 block text-gray-500">{p.sku} · {p.unit} · {p.stock} disponibles</small>{canManage&&p.average_cost!=null&&<small className="mt-1 block text-gray-600">Costo promedio: {money(p.average_cost)}</small>}</div>
        <div><small className="text-gray-500">Precio</small><div className="font-semibold">{money(p.sale_price)}</div><small className="text-gray-500">Mínimo {p.min_stock}</small></div>
        {canManage?<div className="space-y-2">
          <form action={priceAction} onSubmit={e=>prepare(e,"price-"+p.id)} className="flex gap-2"><input type="hidden" name="product_id" value={p.id}/><input type="hidden" name="idempotency_key" defaultValue=""/><label className="sr-only" htmlFor={"price-"+p.id}>Nuevo precio MXN</label><input id={"price-"+p.id} name="sale_price" defaultValue={p.sale_price} inputMode="decimal" required pattern="(?:0|[1-9][0-9]{0,9})(?:\.[0-9]{1,4})?" className="min-w-0 flex-1 rounded-lg border px-2 py-2"/><button disabled={pricing} className="rounded-lg border px-3 text-sm font-semibold">Cambiar precio</button></form>
          <form action={stockAction} onSubmit={e=>prepare(e,"stock-"+p.id)} className="grid grid-cols-2 gap-2"><input type="hidden" name="product_id" value={p.id}/><input type="hidden" name="idempotency_key" defaultValue=""/><label className="sr-only" htmlFor={"quantity-"+p.id}>Cantidad de ajuste</label><input id={"quantity-"+p.id} name="quantity" placeholder="+/- cantidad" inputMode="decimal" required pattern="-?(?:0|[1-9][0-9]{0,10})(?:\.[0-9]{1,3})?" className="rounded-lg border px-2 py-2"/><select name="kind" aria-label={"Tipo de movimiento de "+p.name} className="rounded-lg border bg-white px-2 py-2"><option value="adjustment">Ajuste</option><option value="waste">Merma</option><option value="damage">Daño</option></select><input name="reason" aria-label={"Motivo del movimiento de "+p.name} required minLength={3} maxLength={240} placeholder="Motivo" className="col-span-2 rounded-lg border px-2 py-2"/><button disabled={adjusting} className="col-span-2 rounded-lg border border-[#142B24] px-3 py-2 text-sm font-semibold">Registrar movimiento</button></form>
        </div>:<div className="text-sm text-gray-500">Costo y acciones de inventario restringidos.</div>}
        {canManage&&<form action={editAction} onSubmit={e=>prepare(e,"edit-"+p.id)} className="grid grid-cols-2 gap-2 rounded-lg bg-[#F7F8F4] p-3"><input type="hidden" name="product_id" value={p.id}/><input type="hidden" name="idempotency_key" defaultValue=""/><label className="col-span-2 text-xs text-gray-600">Editar ficha<input name="name" defaultValue={p.name} required className="mt-1 w-full rounded border bg-white px-2 py-2"/></label><input name="unit" defaultValue={p.unit} aria-label={"Unidad de "+p.name} className="rounded border bg-white px-2 py-2"/><input name="min_stock" defaultValue={p.min_stock} aria-label={"Stock mínimo de "+p.name} inputMode="decimal" required className="rounded border bg-white px-2 py-2"/><select name="category_id" defaultValue={p.category_id||""} aria-label={"Categoría de "+p.name} className="rounded border bg-white px-2 py-2"><option value="">Sin categoría</option>{categories.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select><select name="supplier_id" defaultValue={p.supplier_id||""} aria-label={"Proveedor de "+p.name} className="rounded border bg-white px-2 py-2"><option value="">Sin proveedor</option>{suppliers.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select><select name="is_active" defaultValue={String(p.is_active)} aria-label={"Estado de "+p.name} className="rounded border bg-white px-2 py-2"><option value="true">Activo</option><option value="false">Inactivo</option></select><button disabled={editing} className="rounded-lg bg-[#142B24] px-3 py-2 text-sm font-semibold text-white">Guardar ficha</button></form>}
        {canManage&&<form action={displayAction} onSubmit={e=>prepare(e,"display-"+p.id)} className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] gap-2 rounded-lg border border-[#e2e8e3] p-3"><input type="hidden" name="product_id" value={p.id}/><input type="hidden" name="idempotency_key" defaultValue=""/><label className="text-xs text-gray-600">Foto del producto (URL HTTPS)<input name="image_url" type="url" defaultValue={p.image_url||""} placeholder="https://…" className="mt-1 block w-full rounded border px-2 py-2"/></label><label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" name="is_favorite" defaultChecked={p.is_favorite}/>Favorito</label><button disabled={displaying} className="col-span-2 rounded border px-3 py-2 text-sm font-semibold">Guardar foto y favorito</button></form>}
      </article>)}</div>}
      {pageCount>1&&<nav aria-label="Páginas del catálogo" className="flex flex-wrap items-center gap-3 border-t px-5 py-3">
        <button type="button" disabled={page===0} onClick={()=>setPage(page-1)} className="min-h-11 rounded border px-3 disabled:opacity-50">Anterior</button>
        <span role="status">Página {page+1} de {pageCount}</span>
        <button type="button" disabled={page+1===pageCount} onClick={()=>setPage(page+1)} className="min-h-11 rounded border px-3 disabled:opacity-50">Siguiente</button>
      </nav>}
    </section>
    {canManage&&<section className="overflow-hidden rounded-2xl border border-[#dfe6df] bg-white shadow-sm"><h2 className="border-b p-5 font-display text-lg font-bold text-[#142B24]">Movimientos recientes de inventario</h2>{!movements.length?<p className="p-5 text-sm text-gray-600">No hay movimientos registrados.</p>:<div className="divide-y">{movements.map(m=><article key={m.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm"><div><strong>{m.product_name}</strong><small className="ml-2 text-gray-500">{m.kind} · {m.note||"Sin motivo"}</small><small className="mt-1 block text-gray-500">{new Date(m.created_at).toLocaleString("es-MX",{timeZone:"America/Mexico_City"})}</small></div><span className="font-semibold">{Number(m.quantity)>0?"+":""}{m.quantity}</span></article>)}</div>}</section>}
    <Status state={editState}/><Status state={priceState}/><Status state={stockState}/><Status state={displayState}/>
    <p className="text-xs text-gray-500">Costos y márgenes solo se consultan para propietario/administración. Los vendedores no reciben esos campos del servidor.</p>
  </div>;
}
