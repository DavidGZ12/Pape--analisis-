"use client";
import { watchChartInk } from "@/lib/finance/chart-appearance";
import {useEffect,useRef} from "react";
import * as echarts from "echarts/core";
import {LineChart} from "echarts/charts";
import {GridComponent,TooltipComponent,LegendComponent,AriaComponent} from "echarts/components";
import {CanvasRenderer} from "echarts/renderers";
echarts.use([LineChart,GridComponent,TooltipComponent,LegendComponent,AriaComponent,CanvasRenderer]);
const defaultLabels=["Ventas netas","Ventas brutas"] as const;
export function CommercialChart({series,labels=defaultLabels}:{series:{bucket:string;net:string;gross:string}[];labels?:readonly [string,string]}){
 const ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  if(!ref.current)return;
  const chart=echarts.init(ref.current);
  chart.setOption({animation:false,aria:{enabled:true},color:["#247A57","#D4BD82"],tooltip:{trigger:"axis"},
   legend:{data:[...labels],top:0},grid:{containLabel:true,left:8,right:18,top:52,bottom:24},
   xAxis:{type:"category",data:series.map(s=>s.bucket)},yAxis:{type:"value",name:"MXN"},
   series:[{name:labels[0],type:"line",data:series.map(s=>Number(s.net))},{name:labels[1],type:"line",data:series.map(s=>Number(s.gross))}]});
  const stopInk=watchChartInk((ink,accent)=>chart.setOption({
    color:[accent,"#B69049"],legend:{textStyle:{color:ink}},
    xAxis:{axisLabel:{color:ink}},
    yAxis:{axisLabel:{color:ink},nameTextStyle:{color:ink}},
  }));
  const observer=new ResizeObserver(()=>chart.resize());observer.observe(ref.current);
  return()=>{stopInk();observer.disconnect();chart.dispose()};
 },[series,labels]);
 return <div ref={ref} className="h-80 w-full print:break-inside-avoid" role="img" aria-label={"Serie temporal en MXN: "+labels.join(", ")}/>;
}
