"use client";
import { useEffect, useRef } from "react";
import type { EChartsType } from "echarts";
import type { Sale } from "@/lib/demo/types";
import { inPeriod, mexicoDateKey } from "@/lib/finance/phase4";
export function ReportCharts({sales,start,end}:{sales:Sale[];start:string;end:string}){
 const ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{let chart:EChartsType|undefined;let cancelled=false;let removeResize:(()=>void)|undefined;
  const rows=sales.filter(s=>s.status==="paid"&&inPeriod(s.date,start,end));
  const days=[...new Set(rows.map(s=>mexicoDateKey(s.date)))].sort();
  const values=days.map(day=>rows.filter(s=>mexicoDateKey(s.date)===day).reduce((sum,s)=>sum+Number(s.total),0));
  import("echarts").then(({init})=>{if(cancelled||!ref.current)return;chart=init(ref.current);chart.setOption({tooltip:{trigger:"axis",valueFormatter:(v:number)=>new Intl.NumberFormat("es-MX",{style:"currency",currency:"MXN"}).format(v)},grid:{left:50,right:20,top:20,bottom:45},xAxis:{type:"category",data:days,axisLabel:{rotate:days.length>8?35:0}},yAxis:{type:"value"},series:[{name:"Ventas pagadas",type:"bar",data:values,itemStyle:{color:"#247A57",borderRadius:[5,5,0,0]}}]});const resize=()=>chart?.resize();window.addEventListener("resize",resize);removeResize=()=>window.removeEventListener("resize",resize);}).catch(()=>{});
  return()=>{cancelled=true;removeResize?.();chart?.dispose()};
 },[sales,start,end]);
 const has=sales.some(s=>s.status==="paid"&&inPeriod(s.date,start,end));
 return <section className="mt-5 rounded-xl border bg-white p-5"><h3 className="font-bold text-[#142B24]">Ventas por día</h3><p className="text-xs text-gray-500">Importes de ventas pagadas · zona horaria America/Mexico_City</p>{has?<div ref={ref} role="img" aria-label="Gráfica de ventas por día" className="mt-3 h-72 w-full"/>:<p className="py-12 text-center text-sm text-gray-500">No hay ventas pagadas en el periodo seleccionado.</p>}</section>;
}
