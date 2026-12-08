"use client";
import {useEffect,useRef} from "react";
import * as echarts from "echarts/core";
import {LineChart} from "echarts/charts";
import {GridComponent,TooltipComponent,LegendComponent,AriaComponent} from "echarts/components";
import {CanvasRenderer} from "echarts/renderers";
echarts.use([LineChart,GridComponent,TooltipComponent,LegendComponent,AriaComponent,CanvasRenderer]);
export function CommercialChart({series}:{series:{bucket:string;net:string;gross:string}[]}){
 const ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  if(!ref.current)return;
  const chart=echarts.init(ref.current);
  chart.setOption({aria:{enabled:true},color:["#247A57","#D4BD82"],tooltip:{trigger:"axis"},
   legend:{data:["Ventas netas","Ventas brutas"]},grid:{containLabel:true,left:8,right:18,bottom:10},
   xAxis:{type:"category",data:series.map(s=>s.bucket)},yAxis:{type:"value",name:"MXN"},
   series:[{name:"Ventas netas",type:"line",data:series.map(s=>Number(s.net))},{name:"Ventas brutas",type:"line",data:series.map(s=>Number(s.gross))}]});
  const observer=new ResizeObserver(()=>chart.resize());observer.observe(ref.current);
  return()=>{observer.disconnect();chart.dispose()};
 },[series]);
 return <div ref={ref} className="h-80 w-full" role="img" aria-label="Serie temporal de ventas brutas y netas en MXN"/>;
}
