"use client";
import dynamic from "next/dynamic";

export const ParetoChart=dynamic(()=>import("./ParetoChartCanvas").then(file=>file.ParetoChart),{
  ssr:false,
  loading:()=><p role="status" className="h-80 rounded border p-3">Cargando gráfica…</p>,
});
