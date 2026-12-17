"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {useWriteRecovery} from "../operations/useWriteRecovery";
import {WriteRecoveryControls} from "../operations/WriteRecoveryControls";
import type { ActionState } from "@/lib/supabase/contracts";
import { cancelSaleAction,processReturnAction } from "./actions";
import { processServiceReturnAction } from "./service-actions";
type SaleLine={sale_item_id:string;product_id:string|null;product_name:string;sku:string;sold_quantity:number;returned_quantity:number;available_quantity:number;unit_price:number;line_total:number};
type Sale={id:string;receipt_number:string;status:string;total:number;payment_method:string;created_at:string;lines:SaleLine[]};
function Feedback({state}:{state:ActionState}){return state.message?<p role={state.status==="error"?"alert":"status"} className="mt-3 rounded-lg bg-[#f7f8f4] p-3 text-sm">{state.message}</p>:null}
function SaleCard({sale,actorId}:{sale:Sale;actorId:string}){
 const [reason,setReason]=useState("");
 const router=useRouter();
 const onConfirmed=(via:"write"|"receipt")=>{if(via==="receipt")router.refresh();};
 const product=useWriteRecovery<null>({actor:actorId,operation:"rpc_process_return",slot:"return."+sale.id,action:processReturnAction,onConfirmed});
 const cancel=useWriteRecovery<null>({actor:actorId,operation:"rpc_cancel_sale",slot:"cancel."+sale.id,action:cancelSaleAction,onConfirmed});
 const service=useWriteRecovery<null>({actor:actorId,operation:"rpc_process_service_return",slot:"service-return."+sale.id,action:processServiceReturnAction,onConfirmed});
 const locked=[product,cancel,service].some(write=>write.busy||write.pending);
 const method=sale.payment_method==="cash"?"Efectivo":sale.payment_method==="card"?"Tarjeta":"Transferencia";
 return <article className="rounded-2xl border bg-white p-5 shadow-sm"><header className="flex flex-wrap justify-between gap-2"><div><h2 className="font-semibold">{sale.receipt_number}</h2><p className="text-sm text-gray-500">{new Date(sale.created_at).toLocaleString("es-MX",{timeZone:"America/Mexico_City"})} · {method} · {sale.status}</p></div><strong>{Number(sale.total).toLocaleString("es-MX",{style:"currency",currency:"MXN"})}</strong></header>
 <div className="divide-y border-y">{sale.lines.map(line=><div key={line.sale_item_id} className="grid grid-cols-[1fr_auto] gap-2 py-3 text-sm"><span><b>{line.product_name}</b><small className="block text-gray-500">{line.sku} · vendida {line.sold_quantity} · devuelta {line.returned_quantity} · disponible {line.available_quantity}</small></span><span>{Number(line.line_total).toLocaleString("es-MX",{style:"currency",currency:"MXN"})}</span></div>)}</div>
 {sale.status==="completed"&&sale.lines.some(l=>Number(l.available_quantity)>0)&&<div className="mt-4 grid gap-4 lg:grid-cols-3">
 {sale.lines.filter(l=>l.product_id&&Number(l.available_quantity)>0).length>0&&<form onSubmit={event=>{
   const items=Array.from(event.currentTarget.querySelectorAll<HTMLInputElement>("[data-sale-item]"))
     .filter(input=>Number(input.value)>0)
     .map(input=>({sale_item_id:input.dataset.saleItem,quantity:input.value}));
   product.submit(event,null,{items:JSON.stringify(items)});
 }} className="space-y-3 rounded-xl bg-[#f7f8f4] p-4"><input type="hidden" name="sale_id" value={sale.id}/><input type="hidden" name="idempotency_key"/><input type="hidden" name="items" value="[]"/><h3 className="font-semibold">Devolución de mercancía</h3>{sale.lines.filter(l=>l.product_id&&Number(l.available_quantity)>0).map(l=><label key={l.sale_item_id} className="block text-sm">{l.product_name} (máx. {l.available_quantity})<input className="mt-1 w-full rounded border px-2 py-2" type="number" min="0" max={l.available_quantity} step=".001" data-sale-item={l.sale_item_id}/></label>)}<label className="block text-sm">Motivo<textarea name="reason" required minLength={3} maxLength={240} value={reason} onChange={e=>setReason(e.target.value)} className="mt-1 w-full rounded border p-2"/></label><button disabled={locked} className="rounded bg-[#247A57] px-3 py-2 text-white">Registrar devolución</button></form>}
 {sale.lines.filter(l=>!l.product_id&&Number(l.available_quantity)>0).map(l=><form key={l.sale_item_id} onSubmit={event=>service.submit(event,null)} className="space-y-3 rounded-xl bg-[#f7f8f4] p-4"><input type="hidden" name="sale_id" value={sale.id}/><input type="hidden" name="sale_item_id" value={l.sale_item_id}/><input type="hidden" name="idempotency_key"/><h3 className="font-semibold">Devolución parcial de servicio</h3><p className="text-sm">{l.product_name} · máximo {l.available_quantity}</p><label className="block text-sm">Cantidad<input name="quantity" type="number" min="0.001" max={l.available_quantity} step=".001" required className="mt-1 w-full rounded border p-2"/></label><label className="block text-sm">Motivo<textarea name="reason" required minLength={3} maxLength={240} className="mt-1 w-full rounded border p-2"/></label><button disabled={locked} className="rounded bg-[#247A57] px-3 py-2 text-white">Devolver servicio</button></form>)}
 <form onSubmit={event=>cancel.submit(event,null)} className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-950"><input type="hidden" name="sale_id" value={sale.id}/><input type="hidden" name="idempotency_key"/><h3 className="font-semibold">Cancelar venta completa</h3><label className="block text-sm">Motivo de cancelación<input name="reason" required minLength={3} maxLength={240} value={reason} onChange={e=>setReason(e.target.value)} className="mt-1 w-full rounded border p-2"/></label><button disabled={locked} className="rounded border border-amber-800 px-3 py-2">Cancelar y reembolsar</button></form>
 </div>}
 <WriteRecoveryControls write={product} label="devolución" />
 <WriteRecoveryControls write={service} label="devolución de servicio" />
 <WriteRecoveryControls write={cancel} label="cancelación" />
 <Feedback state={product.feedback}/><Feedback state={service.feedback}/><Feedback state={cancel.feedback}/>
 </article>
}
export function SalesHistory({sales,actorId}:{sales:Sale[];actorId:string}){return <section className="space-y-4"><h2 className="font-display text-lg font-bold">Historial de ventas y devoluciones</h2>{sales.map(s=><SaleCard key={s.id} sale={s} actorId={actorId}/>)}{!sales.length&&<p className="rounded-xl border bg-white p-5 text-sm">Aún no hay ventas recientes visibles.</p>}</section>}
