"use client";
import { buildInsights } from "@/lib/finance/phase4";
import type { Entry, Product, Sale } from "@/lib/demo/types";
export function InsightsPanel({products,sales,entries,start,end,previousStart,previousEnd}:{products:Product[];sales:Sale[];entries:Entry[];start:string;end:string;previousStart:string;previousEnd:string}){
 const insights=buildInsights({products,sales,entries},start,end,previousStart,previousEnd);
 return <div><p className="mb-4 text-sm text-gray-500">Reglas estadísticas calculadas con datos locales de demostración. Cada tarjeta declara el periodo, criterio y acción.</p><div className="grid gap-3 md:grid-cols-2">{insights.map((item,i)=><article key={i} className="rounded-xl border bg-white p-5 shadow-sm"><h2 className="font-bold text-[#142B24]">{item.title}</h2><p className="mt-2 text-sm">{item.detail}</p><p className="mt-2 text-xs text-gray-500">Periodo: {item.period}</p><p className="mt-1 text-xs text-gray-500">Criterio: {item.criterion}</p><p className="mt-3 text-sm"><b>Acción sugerida:</b> {item.action}</p></article>)}</div></div>;
}
