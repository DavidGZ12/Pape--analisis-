import Decimal from "decimal.js";
import {z} from "zod";
const amount=z.string().refine(value=>{try{return new Decimal(value).isFinite()}catch{return false}});
const rank=z.object({product_id:z.string().uuid(),sku:z.string(),label:z.string(),revenue:amount,units:amount,profit:amount});
export const commercialSchema=z.object({
 from_date:z.string(),to_date:z.string(),grain:z.enum(["hour","day","week","month","year"]),
 timezone:z.literal("America/Mexico_City"),gross_sales:amount,cancellations:amount,refunds:amount,
 net_sales:amount,discounts:amount,transactions:z.number().int().nonnegative(),average_ticket:amount.nullable(),
 merchandise:amount,services:amount,unknown_cost_events:z.number().int().nonnegative(),cost:amount.nullable(),gross_profit:amount.nullable(),
 series:z.array(z.object({bucket:z.string(),net:amount,gross:amount,cumulative:amount.optional()})),
 top_revenue:z.array(rank),top_units:z.array(rank),top_profit:z.array(rank),least_units:z.array(rank),
 service_profitability:z.array(z.object({service_id:z.string().uuid().nullable().optional(),description:z.string(),revenue:amount,cost:amount.nullable(),profit:amount.nullable(),unknown_events:z.number()})).default([]),
 sellers:z.array(z.object({id:z.string(),label:z.string(),revenue:amount,transactions:z.number()})).default([]),
 categories:z.array(z.object({category:z.string(),revenue:amount,profit:amount.nullable().optional(),margin:amount.nullable().optional()})),payments:z.array(z.object({payment_method:z.string(),revenue:amount}))
});
export function previousPeriod(from:string,to:string){
 const start=new Date(from+"T00:00:00Z"),end=new Date(to+"T00:00:00Z");
 if(!Number.isFinite(start.valueOf())||!Number.isFinite(end.valueOf())||start.toISOString().slice(0,10)!==from||end.toISOString().slice(0,10)!==to||start>end)return null;
 const days=(end.valueOf()-start.valueOf())/86400000+1;
 if(days>3654)return null;
 return {from:new Date(start.valueOf()-days*86400000).toISOString().slice(0,10),to:new Date(start.valueOf()-86400000).toISOString().slice(0,10)};
}
export function changePercent(current:string,previous:string){
 const prior=new Decimal(previous);
 return prior.lte(0)?null:new Decimal(current).minus(prior).div(prior).mul(100).toFixed(2);
}
