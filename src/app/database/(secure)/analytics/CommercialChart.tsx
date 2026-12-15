"use client";
import dynamic from "next/dynamic";

export const CommercialChart=dynamic(()=>import("./CommercialChartCanvas").then(file=>file.CommercialChart),{
  ssr:false,
  loading:()=><p role="status" className="h-80 rounded border p-3">Cargando gráfica…</p>,
});
