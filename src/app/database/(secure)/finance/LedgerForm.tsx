"use client";

import { useActionState, useMemo, useState } from "react";
import type { ActionState } from "@/lib/supabase/contracts";
import { correctFinancialEntryAction, recordFinancialEntryAction } from "./actions";
import { PageNavigation } from "./PageNavigation";

const idle:ActionState={status:"idle",message:""};
const today=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Mexico_City"}).format(new Date());
export function LedgerForm({kind,categories}:{kind:"operating_expense"|"other_income"|"capital_contribution"|"owner_withdrawal"|"equipment_investment";categories:string[]}){
 const[state,action,pending]=useActionState(recordFinancialEntryAction,idle);
 const title=kind==="operating_expense"?"Registrar gasto":kind==="other_income"?"Registrar otro ingreso":kind==="equipment_investment"?"Registrar inversión en equipo":kind==="capital_contribution"?"Registrar aportación":"Registrar retiro personal";
 return <form action={action} onSubmit={e=>{const input=e.currentTarget.elements.namedItem("idempotency_key");if(input instanceof HTMLInputElement&&!input.value)input.value=crypto.randomUUID()}} className="grid gap-3 rounded-2xl border bg-white p-5 sm:grid-cols-2">
  <input type="hidden" name="kind" value={kind}/><input type="hidden" name="idempotency_key" defaultValue=""/>
  <h2 className="sm:col-span-2 font-display text-lg font-bold text-[#142B24]">{title}</h2>
  <label className="text-sm">Categoría<input name="category" list={"categories-"+kind} required maxLength={80} placeholder="Selecciona o escribe una categoría" className="mt-1 block w-full rounded-lg border px-3 py-2"/><datalist id={"categories-"+kind}>{categories.map(x=><option key={x} value={x}/>)}</datalist></label>
  <label className="text-sm">Importe MXN<input name="amount" type="number" min="0.01" max="999999999999.99" step="0.01" required className="mt-1 block w-full rounded-lg border px-3 py-2"/></label>
  <label className="text-sm">Concepto<input name="description" required maxLength={240} className="mt-1 block w-full rounded-lg border px-3 py-2"/></label>
  <label className="text-sm">Fecha de operación<input name="occurred_on" type="date" max={today} defaultValue={today} required className="mt-1 block w-full rounded-lg border px-3 py-2"/></label>
  <label className="text-sm">Método de pago<select name="payment_method" className="mt-1 block w-full rounded-lg border bg-white px-3 py-2"><option value="cash">Efectivo</option><option value="card">Tarjeta</option><option value="transfer">Transferencia</option></select></label>
  <label className="text-sm">Referencia<input name="reference" maxLength={120} className="mt-1 block w-full rounded-lg border px-3 py-2"/></label>
  <label className="text-sm sm:col-span-2">Comprobante HTTPS (opcional)<input name="receipt_url" type="url" placeholder="https://…" className="mt-1 block w-full rounded-lg border px-3 py-2"/></label>
  <button disabled={pending} className="rounded-lg bg-[#247A57] px-4 py-3 font-semibold text-white disabled:opacity-50 sm:col-span-2">{pending?"Guardando…":"Guardar movimiento"}</button>
  {state.message&&<p role={state.status==="error"?"alert":"status"} className="sm:col-span-2 rounded-lg bg-[#f7f8f4] p-3 text-sm">{state.message}</p>}
 </form>
}
export function LedgerTable({rows,allowCorrections=false,pagination}:{rows:Array<{id:string;occurred_on:string;kind:string;category:string;description:string;amount:number|string;payment_method:string;reference:string|null;correction_reason?:string|null;corrected_by?:string|null;correction_created_at?:string|null}>;allowCorrections?:boolean;pagination?:{pathname:string;param:string;page:number;pageSize:number;total:number}}){
 const[from,setFrom]=useState("");const[to,setTo]=useState("");const[query,setQuery]=useState("");const[method,setMethod]=useState("");
 const filtered=useMemo(()=>rows.filter(r=>(!from||r.occurred_on>=from)&&(!to||r.occurred_on<=to)&&(!method||r.payment_method===method)&&(!query||[r.category,r.description,r.reference||""].join(" ").toLowerCase().includes(query.toLowerCase()))),[rows,from,to,method,query]);
 return <div className="overflow-x-auto rounded-2xl border bg-white"><div className="grid gap-2 p-3 sm:grid-cols-4 print:hidden"><label className="text-xs">Desde<input type="date" value={from} onChange={e=>setFrom(e.target.value)} className="mt-1 block w-full rounded border p-2"/></label><label className="text-xs">Hasta<input type="date" value={to} onChange={e=>setTo(e.target.value)} className="mt-1 block w-full rounded border p-2"/></label><label className="text-xs">Método<select value={method} onChange={e=>setMethod(e.target.value)} className="mt-1 block w-full rounded border p-2"><option value="">Todos</option><option value="cash">Efectivo</option><option value="card">Tarjeta</option><option value="transfer">Transferencia</option></select></label><label className="text-xs">Categoría, concepto o referencia<input value={query} onChange={e=>setQuery(e.target.value)} className="mt-1 block w-full rounded border p-2"/></label></div><table className="w-full text-left text-sm"><thead className="bg-[#f7f8f4]"><tr>{["Fecha","Tipo","Categoría","Concepto","Método","Referencia","Importe",...(allowCorrections?["Corrección"]:[])].map(x=><th key={x} className="px-4 py-3">{x}</th>)}</tr></thead><tbody>{filtered.map(r=><tr key={r.id} className="border-t"><td className="px-4 py-3">{r.occurred_on}</td><td className="px-4 py-3">{r.kind.replaceAll("_"," ")}</td><td className="px-4 py-3">{r.category}</td><td className="px-4 py-3">{r.description}</td><td className="px-4 py-3">{r.payment_method}</td><td className="px-4 py-3">{r.reference||"—"}</td><td className="px-4 py-3 tabular-nums">{Number(r.amount).toLocaleString("es-MX",{style:"currency",currency:"MXN"})}</td>{allowCorrections&&<td className="px-4 py-3">{r.correction_reason?<details><summary className="cursor-pointer">Corregido</summary><div className="mt-1 max-w-64 text-xs text-gray-600">Motivo: {r.correction_reason}<br/>Responsable: {r.corrected_by||"—"}<br/>Fecha de registro: {r.correction_created_at||"—"}</div></details>:<details><summary className="cursor-pointer">Corregir</summary><CorrectionForm row={r}/></details>}</td>}</tr>)}</tbody></table>{!filtered.length&&<p className="p-5 text-sm text-gray-500">Sin movimientos para los filtros seleccionados.</p>}{pagination&&<PageNavigation {...pagination}/>}</div>
}

type CorrectionRow={id:string;occurred_on:string;category:string;description:string;amount:number|string;correction_reason?:string|null};
function CorrectionForm({row}:{row:CorrectionRow}){
 const[state,action,pending]=useActionState(correctFinancialEntryAction,idle);
 return <form action={action} onSubmit={e=>{const x=e.currentTarget.elements.namedItem("idempotency_key");if(x instanceof HTMLInputElement&&!x.value)x.value=crypto.randomUUID()}} className="mt-2 grid min-w-56 gap-2">
  <input type="hidden" name="entry_id" value={row.id}/><input type="hidden" name="idempotency_key"/>
  <label>Importe<input name="amount" type="number" min=".01" max="999999999999.99" step=".01" defaultValue={Number(row.amount).toFixed(2)} required className="block w-full rounded border p-1"/></label>
  <label>Categoría<input name="category" defaultValue={row.category} maxLength={80} required className="block w-full rounded border p-1"/></label>
  <label>Concepto<input name="description" defaultValue={row.description} maxLength={240} required className="block w-full rounded border p-1"/></label>
  <label>Fecha<input name="occurred_on" type="date" max={today} defaultValue={row.occurred_on} required className="block w-full rounded border p-1"/></label>
  <label>Motivo<input name="reason" minLength={3} maxLength={240} required className="block w-full rounded border p-1"/></label>
  <button disabled={pending} className="rounded bg-[#247A57] px-2 py-1 text-white disabled:opacity-50">{pending?"Guardando…":"Guardar corrección"}</button>
  {state.message&&<p role={state.status==="error"?"alert":"status"} className="rounded bg-[#f7f8f4] p-2 text-xs">{state.message}</p>}
 </form>
}
