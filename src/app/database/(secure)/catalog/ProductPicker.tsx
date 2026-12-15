"use client";

import { useState } from "react";
import type { ProductOption, WorkspaceCatalog } from "@/lib/supabase/workspace-catalog";
import { useHydrated } from "./useHydrated";
import { useWorkspaceCatalog } from "./useWorkspaceCatalog";

export function ProductPicker({initial,label="Producto",name,selectedId,defaultId="",onChange,required=true,all=false}:{
  initial:WorkspaceCatalog|null;
  label?:string;
  name?:string;
  selectedId?:string;
  defaultId?:string;
  onChange?:(id:string)=>void;
  required?:boolean;
  all?:boolean;
}) {
  const hydrated=useHydrated();
  const [query,setQuery]=useState("");
  const [page,setPage]=useState(0);
  const [revision,retry]=useState(0);
  const [selected,setSelected]=useState<ProductOption|null>(()=>defaultId?initial?.items.find(row=>row.id===defaultId)??{id:defaultId,sku:"",name:defaultId}:null);
  const {catalog,loading}=useWorkspaceCatalog({query,page,mode:all?"all":"selection"},initial,revision);
  const current=selectedId??selected?.id??"";
  const rows=catalog?.items??[];
  const options=selected?.id===current&&!rows.some(row=>row.id===current)?[selected,...rows]:rows;
  return (
    <div className="min-w-0 space-y-1">
      <input type="search" disabled={!hydrated} aria-label="Buscar por nombre o SKU" maxLength={120}
        placeholder="Buscar por nombre o SKU" value={query}
        onChange={event=>{setQuery(event.target.value);setPage(0);}}
        className="block w-full rounded-lg border px-3 py-2" />
      <label className="block text-sm">{label}
        <select name={name} disabled={!hydrated} required={required} value={current}
          onChange={event=>{
            const id=event.target.value;
            setSelected(options.find(row=>row.id===id)??null);
            onChange?.(id);
          }} className="mt-1 block w-full rounded-lg border bg-white px-3 py-2">
          <option value="">Seleccionar</option>
          {options.map(row=><option key={row.id} value={row.id}>{row.sku?row.name+" · "+row.sku:row.name}</option>)}
        </select>
      </label>
      {loading&&<p role="status">Buscando productos…</p>}
      {!loading&&!catalog&&<div><p role="alert">No se pudo consultar el catálogo.</p><button type="button" onClick={()=>retry(value=>value+1)}>Reintentar</button></div>}
      {catalog&&<div className="flex flex-wrap items-center gap-2 text-xs">
        <span role="status">{catalog.total} productos</span>
        {catalog.page>0&&<button type="button" className="min-h-8 rounded border px-2" onClick={()=>setPage(catalog.page-1)}>Anterior</button>}
        {(catalog.page+1)*30<catalog.total&&<button type="button" className="min-h-8 rounded border px-2" onClick={()=>setPage(catalog.page+1)}>Siguiente</button>}
      </div>}
    </div>
  );
}
