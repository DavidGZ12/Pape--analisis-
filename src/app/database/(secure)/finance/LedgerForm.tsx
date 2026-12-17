"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useWriteRecovery } from "../operations/useWriteRecovery";
import { WriteRecoveryControls } from "../operations/WriteRecoveryControls";
import { correctFinancialEntryAction, recordFinancialEntryAction } from "./actions";
import { PageNavigation } from "./PageNavigation";
import type { LedgerFilters } from "@/lib/supabase/ledger-filters";

const today=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Mexico_City"}).format(new Date());
export function LedgerForm({actorId,kind,categories}:{actorId:string;kind:"operating_expense"|"other_income"|"capital_contribution"|"owner_withdrawal"|"equipment_investment";categories:string[]}){
 const router=useRouter();
 const write=useWriteRecovery<null>({actor:actorId,operation:"rpc_record_financial_entry_v2",slot:"ledger."+kind,action:recordFinancialEntryAction,onConfirmed:via=>{if(via==="receipt")router.refresh();}});
 const pending=write.busy||Boolean(write.pending);
 const state=write.feedback;
 const title=kind==="operating_expense"?"Registrar gasto":kind==="other_income"?"Registrar otro ingreso":kind==="equipment_investment"?"Registrar inversión en equipo":kind==="capital_contribution"?"Registrar aportación":"Registrar retiro personal";
 return <form onSubmit={event=>write.submit(event,null)} className="rounded-2xl border bg-white p-5">
  <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-2">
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
  </fieldset>
  <WriteRecoveryControls write={write} label="movimiento financiero" />
  {state.message&&<p role={state.status==="error"?"alert":"status"} className="sm:col-span-2 rounded-lg bg-[#f7f8f4] p-3 text-sm">{state.message}</p>}
 </form>
}
export type LedgerRow={id:string;occurred_on:string;kind:string;category:string;description:string;amount:number|string;payment_method:string;reference:string|null;receipt_url?:string|null;created_by?:string|null;created_by_name?:string|null;correction_reason?:string|null;corrected_by?:string|null;corrected_by_name?:string|null;correction_created_at?:string|null;original_amount?:number|string;original_category?:string;original_description?:string;original_occurred_on?:string;original_created_by_name?:string|null};
type Pagination={pathname:string;param:string;page:number;pageSize:number;total:number;filters?:Record<string,string>};
export function LedgerTable({rows,actorId,allowCorrections=false,pagination,filters={from:"",to:"",method:"",category:"",q:""},categories=[]}:{rows:LedgerRow[];actorId?:string;allowCorrections?:boolean;pagination?:Pagination;filters?:LedgerFilters;categories?:string[]}){
 const pathname=pagination?.pathname||"";const pageParam=pagination?.param||"page";
 return <div className="overflow-x-auto rounded-2xl border bg-white">{pagination&&<form method="get" action={pathname} className="grid gap-2 border-b p-3 sm:grid-cols-3 lg:grid-cols-6 print:hidden">
  <input type="hidden" name={pageParam} value="1"/>
  <label className="text-xs">Desde<input name="from" type="date" defaultValue={filters.from} className="mt-1 block w-full rounded border p-2"/></label>
  <label className="text-xs">Hasta<input name="to" type="date" defaultValue={filters.to} className="mt-1 block w-full rounded border p-2"/></label>
  <label className="text-xs">Método<select name="method" defaultValue={filters.method} className="mt-1 block w-full rounded border p-2"><option value="">Todos</option><option value="cash">Efectivo</option><option value="card">Tarjeta</option><option value="transfer">Transferencia</option></select></label>
  <label className="text-xs">Categoría{categories.length?<select name="category" defaultValue={filters.category} className="mt-1 block w-full rounded border p-2"><option value="">Todas</option>{categories.map(x=><option key={x} value={x}>{x}</option>)}</select>:<input name="category" defaultValue={filters.category} maxLength={80} className="mt-1 block w-full rounded border p-2"/>}</label>
  <label className="text-xs lg:col-span-2">Concepto, categoría o referencia<input name="q" defaultValue={filters.q} maxLength={80} className="mt-1 block w-full rounded border p-2"/></label>
  <button className="rounded bg-[#142B24] px-3 py-2 text-sm font-semibold text-white sm:col-span-3 lg:col-span-6">Filtrar historial en Supabase</button>
 </form>}
 <table className="w-full text-left text-sm"><thead className="bg-[#F7F8F4]"><tr>{["Fecha","Tipo","Categoría","Concepto","Método","Referencia","Comprobante","Importe","Responsable",...(allowCorrections?["Auditoría"]:[])].map(x=><th key={x} scope="col" className="px-4 py-3">{x}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r.id} className="border-t"><td className="px-4 py-3">{r.occurred_on}</td><td className="px-4 py-3">{r.kind.replaceAll("_"," ")}</td><td className="px-4 py-3">{r.category}</td><td className="px-4 py-3">{r.description}</td><td className="px-4 py-3">{r.payment_method}</td><td className="px-4 py-3">{r.reference||"—"}</td><td className="px-4 py-3">{r.receipt_url?<a className="underline" href={r.receipt_url} target="_blank" rel="noreferrer">Abrir</a>:"—"}</td><td className="px-4 py-3 tabular-nums">{Number(r.amount).toLocaleString("es-MX",{style:"currency",currency:"MXN"})}</td><td className="px-4 py-3">{r.created_by_name||r.original_created_by_name||r.created_by||"—"}</td>{allowCorrections&&<td className="px-4 py-3">{r.correction_reason?<CorrectionHistory row={r}/>:null}{actorId&&<CorrectionForm row={r} actorId={actorId}/>}</td>}</tr>)}</tbody></table>{!rows.length&&<p className="p-5 text-sm text-gray-500">Sin movimientos para los filtros seleccionados.</p>}{pagination&&<PageNavigation {...pagination}/>}</div>
}

type CorrectionRow={id:string;occurred_on:string;category:string;description:string;amount:number|string;correction_reason?:string|null};
function CorrectionForm({row,actorId}:{row:CorrectionRow;actorId:string}){
 const router=useRouter();
 const write=useWriteRecovery<null>({actor:actorId,operation:"rpc_correct_financial_entry",slot:"correction."+row.id,action:correctFinancialEntryAction,onConfirmed:via=>{if(via==="receipt")router.refresh();}});
 const pending=write.busy||Boolean(write.pending);
 const state=write.feedback;
 if(row.correction_reason)return <><WriteRecoveryControls write={write} label="corrección" />{state.message&&<p role={state.status==="error"?"alert":"status"}>{state.message}</p>}</>;
 return <details open={write.pending?true:undefined}><summary className="cursor-pointer">Corregir</summary>
 <form onSubmit={event=>write.submit(event,null)}>
  <fieldset disabled={pending} className="mt-2 grid min-w-56 gap-2">
  <input type="hidden" name="entry_id" value={row.id}/><input type="hidden" name="idempotency_key"/>
  <label>Importe<input name="amount" type="number" min=".01" max="999999999999.99" step=".01" defaultValue={Number(row.amount).toFixed(2)} required className="block w-full rounded border p-1"/></label>
  <label>Categoría<input name="category" defaultValue={row.category} maxLength={80} required className="block w-full rounded border p-1"/></label>
  <label>Concepto<input name="description" defaultValue={row.description} maxLength={240} required className="block w-full rounded border p-1"/></label>
  <label>Fecha<input name="occurred_on" type="date" max={today} defaultValue={row.occurred_on} required className="block w-full rounded border p-1"/></label>
  <label>Motivo<input name="reason" minLength={3} maxLength={240} required className="block w-full rounded border p-1"/></label>
  <button disabled={pending} className="rounded bg-[#247A57] px-2 py-1 text-white disabled:opacity-50">{pending?"Guardando…":"Guardar corrección"}</button>
  </fieldset>
  <WriteRecoveryControls write={write} label="corrección" />
  {state.message&&<p role={state.status==="error"?"alert":"status"} className="rounded bg-[#f7f8f4] p-2 text-xs">{state.message}</p>}
 </form></details>
}

function CorrectionHistory({row}:{row:LedgerRow}){
 const[open,setOpen]=useState(false);
 return <div><button type="button" aria-expanded={open} onClick={()=>setOpen(value=>!value)} className="cursor-pointer underline">{open?"Ocultar historial":"Ver historial"}</button>{open&&<div className="mt-1 max-w-72 text-xs text-gray-600">Motivo: {row.correction_reason}<br/>Responsable: {row.corrected_by_name||row.corrected_by||"—"}<br/>Fecha de corrección: {row.correction_created_at||"—"}<br/>Original: {row.original_amount===undefined?"—":Number(row.original_amount).toFixed(2)} MXN · {row.original_category} · {row.original_description} · {row.original_occurred_on}<br/>Corregido: {Number(row.amount).toFixed(2)} MXN · {row.category} · {row.description} · {row.occurred_on}</div>}</div>
}
