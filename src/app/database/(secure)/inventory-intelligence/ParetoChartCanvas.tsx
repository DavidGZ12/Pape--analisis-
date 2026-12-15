"use client";
import { watchChartInk } from "@/lib/finance/chart-appearance";
import { useEffect,useRef } from "react";
import * as echarts from "echarts/core";
import { BarChart,LineChart } from "echarts/charts";
import { GridComponent,TooltipComponent,DataZoomComponent,LegendComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";

echarts.use([BarChart,LineChart,GridComponent,TooltipComponent,DataZoomComponent,LegendComponent,CanvasRenderer]);
type Row={sku:string;contribution:string;pareto_pct:string|null};
export function ParetoChart({rows,metric}:{rows:Row[];metric:string}) {
  const ref=useRef<HTMLDivElement>(null);
  const hasData=rows.some(row=>row.pareto_pct!==null);
  useEffect(()=>{
    if(!ref.current)return;
    const positive=rows.filter(row=>row.pareto_pct!==null);
    const chart=echarts.init(ref.current);
    chart.setOption({
      animation:false,
      color:["#247A57","#B69049"],tooltip:{trigger:"axis"},legend:{},
      grid:{containLabel:true,left:10,right:20,bottom:55},
      dataZoom:[{type:"slider",start:0,end:100}],
      xAxis:{type:"category",data:positive.map(row=>row.sku)},
      yAxis:[{type:"value",name:metric==="units"?"Unidades":"MXN"},{type:"value",min:0,max:100,name:"Acumulado %"}],
      series:[
        {name:"Aporte",type:"bar",data:positive.map(row=>Number(row.contribution))},
        {name:"Acumulado global",type:"line",yAxisIndex:1,data:positive.map(row=>Number(row.pareto_pct))},
      ],
    });
    const stopInk=watchChartInk((ink,accent)=>chart.setOption({
    color:[accent,"#B69049"],legend:{textStyle:{color:ink}},
    xAxis:{axisLabel:{color:ink}},
    yAxis:[0,1].map(()=>({axisLabel:{color:ink},nameTextStyle:{color:ink}})),
  }));
  const observer=new ResizeObserver(()=>chart.resize());
    observer.observe(ref.current);
    return()=>{stopInk();observer.disconnect();chart.dispose()};
  },[rows,metric]);
  return hasData?<section className="rounded-xl border bg-white p-4">
    <h2 className="font-bold">Pareto de inventario</h2>
    <p className="text-sm">Productos de esta página. El porcentaje acumulado usa el catálogo activo completo.</p>
    <div ref={ref} className="h-80" role="img" aria-label="Pareto de contribución y porcentaje acumulado"/>
  </section>:null;
}
