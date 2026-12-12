import { NextRequest } from "next/server";
import { z } from "zod";
import { analyticsCsv } from "@/lib/finance/analytics-csv";
import { parseLedgerFilters,applyLedgerFilters,type QueryFilters } from "@/lib/supabase/ledger-filters";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";

const moduleSchema=z.enum(["inventory","purchases","sales","income","expenses","investments","capital","cash","purchase-lines","sale-lines","refund-lines","cancellations"]);
const documentViews={
  "purchase-lines":"export_purchase_lines",
  "sale-lines":"export_sale_lines",
  "refund-lines":"export_refund_lines",
  cancellations:"export_cancellation_totals",
} as const;
type DocumentKind=keyof typeof documentViews;
const isDocument=(name:string):name is DocumentKind=>Object.hasOwn(documentViews,name);
const kinds={
  income:["other_income"],
  expenses:["operating_expense"],
  investments:["equipment_investment"],
  capital:["capital_contribution","owner_withdrawal"],
};
type Row=Record<string,string|number|null>&{id:string};
type Batch={data:Row[]|null;error:unknown};
type Query={
  gt(column:string,value:string):Query;
  gte(column:string,value:string):Query;
  lte(column:string,value:string):Query;
  lt(column:string,value:string):Query;
  eq(column:string,value:string):Query;
  ilike(column:string,value:string):Query;
  order(column:string):Query;
  limit(count:number):PromiseLike<Batch>;
};
const numeric=["amount","original_amount","subtotal","total","stock","min_stock","sale_price","opening_amount","expected_amount","counted_amount","quantity","unit_price","unit_cost","discount","line_total","refund_amount","original_total","prior_refunds","cancellation_amount"];
const size=500;
const businessOffset=new Intl.DateTimeFormat("en",{timeZone:"America/Mexico_City",timeZoneName:"longOffset"});
function midnight(day:string) {
  const offset=businessOffset.formatToParts(new Date(day+"T06:00:00Z")).find(part=>part.type==="timeZoneName")?.value;
  return day+"T00:00:00"+(offset?.slice(3)||"+00:00");
}

export async function GET(request:NextRequest) {
  const identity=await requireDatabaseIdentity();
  if(identity.role==="seller")return new Response("Consulta reservada a administración.",{status:403});
  const active=await identity.supabase.rpc("is_active_business_account");
  if(active.error||active.data!==true)return new Response("Cuenta no habilitada.",{status:403});
  const params=request.nextUrl.searchParams;
  const parsed=moduleSchema.safeParse(params.get("module"));
  if(!parsed.success)return new Response("Módulo inválido.",{status:400});
  const moduleName=parsed.data;
  const raw=Object.fromEntries(params);
  const filters=parseLedgerFilters(raw);
  if((raw.from&&!filters.from)||(raw.to&&!filters.to)||(raw.method&&!filters.method))
    return new Response("Rango o método inválido.",{status:400});
  const db=identity.supabase;
  const runBatch=(cursor:string|null)=>{
    let query:Query;
    let dateColumn:string|null=null;
    if(moduleName==="inventory"){
      query=db.from("products").select("id,sku,name,stock,min_stock,sale_price,unit").eq("is_active",true) as unknown as Query;
      if(filters.q)query=query.ilike("sku",`%${filters.q.replaceAll("_","\\_")}%`);
    } else if(moduleName==="purchases"){
      query=db.from("purchase_orders").select("id,reference,created_at,status,payment_method,subtotal") as unknown as Query;
      dateColumn="created_at";
    } else if(moduleName==="sales"){
      query=db.from("sales").select("id,created_at,status,payment_method,total") as unknown as Query;
      dateColumn="created_at";
    } else if(isDocument(moduleName)){
      query=db.from(documentViews[moduleName]).select("*") as unknown as Query;
      dateColumn="created_at";
    } else if(moduleName==="cash"){
      query=db.from("cash_sessions").select("id,opened_at,closed_at,opening_amount,expected_amount,counted_amount") as unknown as Query;
      dateColumn="opened_at";
    } else {
      const ledger=db.from("financial_entry_history")
        .select("id,occurred_on,kind,category,description,amount,original_amount,payment_method,reference,correction_reason")
        .in("kind",kinds[moduleName]);
      query=applyLedgerFilters(ledger as unknown as QueryFilters,filters) as unknown as Query;
    }
    if(dateColumn){
      if(filters.from)query=query.gte(dateColumn,midnight(filters.from));
      if(filters.to){
        const tomorrow=new Date(Date.parse(filters.to+"T00:00:00Z")+86400000).toISOString().slice(0,10);
        query=query.lt(dateColumn,midnight(tomorrow));
      }
      if(filters.method&&moduleName!=="cash")query=query.eq("payment_method",filters.method);
    }
    if(cursor)query=query.gt("id",cursor);
    return query.order("id").limit(size);
  };
  const initial=await runBatch(null);
  if(initial.error)return new Response("Exportación no disponible.",{status:502});
  if(!initial.data?.length)return new Response("Sin registros para los filtros elegidos.",{status:404});
  let batch=initial.data;
  let first=true;
  const encoder=new TextEncoder();
  const body=new ReadableStream<Uint8Array>({
    async pull(controller){
      try {
        if(!first){
          const next=await runBatch(batch[batch.length-1].id);
          if(next.error)throw new Error("No se pudo completar la exportación.");
          batch=next.data??[];
          if(!batch.length){controller.close();return;}
        }
        const csv=analyticsCsv(batch,numeric);
        controller.enqueue(encoder.encode(first?"\uFEFF"+csv:csv.slice(csv.indexOf("\r\n"))));
        first=false;
        if(batch.length<size)controller.close();
      }catch(error){controller.error(error);}
    },
  });
  return new Response(body,{headers:{
    "Content-Type":"text/csv; charset=utf-8",
    "Cache-Control":"private, no-store",
    "X-Content-Type-Options":"nosniff",
    "Content-Disposition":'attachment; filename="'+moduleName+'.csv"',
  }});
}
