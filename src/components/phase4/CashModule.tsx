"use client";
import { useMemo, useState } from "react";
import Decimal from "decimal.js";
import { expectedCash, type CashSession, type CashLedgerEntry } from "@/lib/finance/phase4";
const fmt=(v:string|number)=>new Intl.NumberFormat("es-MX",{style:"currency",currency:"MXN"}).format(Number(v)||0);
export function CashModule({sessions,ledger,onOpen,onClose}:{sessions:CashSession[];ledger:CashLedgerEntry[];onOpen:(openingFloat:string)=>void;onClose:(id:string,countedCash:string)=>void}){
 const [opening,setOpening]=useState("500"),[counted,setCounted]=useState("");
 const active=sessions.find(s=>!s.closedAt);
 const expected=useMemo(()=>active?expectedCash(active,ledger):null,[active,ledger]);
 return <div className="grid gap-5 lg:grid-cols-[minmax(280px,380px)_1fr]">
  <section className="h-fit rounded-xl border bg-white p-5 shadow-sm"><h2 className="text-lg font-bold text-[#142B24]">{active?"Caja abierta":"Abrir caja"}</h2>
   {active?<><p className="mt-2 text-sm text-gray-500">Abierta {new Date(active.openedAt).toLocaleString("es-MX")}</p><dl className="mt-4 space-y-2 text-sm"><div className="flex justify-between"><dt>Fondo inicial</dt><dd>{fmt(active.openingFloat)}</dd></div><div className="flex justify-between font-semibold"><dt>Efectivo esperado</dt><dd>{fmt(expected?.toFixed(2)??"0")}</dd></div></dl>
    <label className="mt-4 block text-sm">Efectivo contado<input aria-label="Efectivo contado" type="number" min="0" step=".01" value={counted} onChange={e=>setCounted(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2"/></label>
    {counted!==""&&<p className="mt-2 text-sm">Diferencia: <b>{fmt((Number(counted)-(expected?.toNumber()??0)).toFixed(2))}</b></p>}
    <button disabled={counted===""} onClick={()=>onClose(active.id,counted)} className="mt-4 w-full rounded-lg bg-[#142B24] py-2.5 font-semibold text-white disabled:opacity-40">Cerrar caja e imprimir corte</button>
   </>:<><p className="mt-2 text-sm text-gray-500">Registra el fondo disponible antes de vender. Las operaciones se asocian a esta sesión.</p><label className="mt-4 block text-sm">Fondo inicial MXN<input aria-label="Fondo inicial" type="number" min="0" step=".01" value={opening} onChange={e=>setOpening(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2"/></label><button onClick={()=>onOpen(opening)} className="mt-4 w-full rounded-lg bg-[#247A57] py-2.5 font-semibold text-white">Abrir sesión de caja</button></>}
  </section>
  <section className="rounded-xl border bg-white p-5 shadow-sm"><h2 className="mb-3 text-lg font-bold text-[#142B24]">Sesiones de caja</h2><div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm"><thead className="text-xs text-gray-500"><tr><th className="p-2">Apertura</th><th className="p-2">Fondo</th><th className="p-2">Esperado</th><th className="p-2">Contado</th><th className="p-2">Diferencia</th><th className="p-2">Estado</th></tr></thead><tbody>{sessions.map(s=>{const exp=s.closeSnapshot?new Decimal(s.closeSnapshot.expectedCash):expectedCash(s,ledger);const diff=s.closeSnapshot?Number(s.closeSnapshot.difference):s.countedCash===undefined?null:Number(s.countedCash)-exp.toNumber();return <tr key={s.id} className="border-t"><td className="p-2">{new Date(s.openedAt).toLocaleString("es-MX")}</td><td className="p-2">{fmt(s.openingFloat)}</td><td className="p-2">{fmt(exp.toFixed(2))}</td><td className="p-2">{s.countedCash===undefined?"—":fmt(s.countedCash)}</td><td className="p-2">{diff===null?"—":fmt(diff)}</td><td className="p-2">{s.closedAt?"Cerrada":"Abierta"}</td></tr>})}</tbody></table>{!sessions.length&&<p className="p-8 text-center text-sm text-gray-500">Aún no hay sesiones registradas.</p>}</div></section>
 </div>;
}
