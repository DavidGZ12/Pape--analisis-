import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {mkdir,writeFile} from "node:fs/promises";
import {createClient} from "@supabase/supabase-js";

const {SUPABASE_TEST_URL:url,SUPABASE_TEST_ANON_KEY:key,PLB_E2E_STRESS_EMAIL:email,PLB_E2E_STRESS_PASSWORD:password}=process.env;
assert(url&&new URL(url).hostname==="127.0.0.1"&&key&&email&&password,"El laboratorio requiere Supabase efímero local.");
const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
const auth=await db.auth.signInWithPassword({email,password});
assert(!auth.error&&auth.data.user,"Autenticación ficticia fallida.");

async function good(label,query){
  const result=await query;
  assert(!result.error,label+": "+(result.error?.code??"error"));
  return result.data;
}
const sku="WRITE534-stress";
const supplier="10000000-0000-4000-8000-000000000001";
const item=await good("producto",db.from("products").select("id,stock").eq("sku",sku).single());
const day=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Mexico_City"}).format(new Date());
const session=await good("abrir caja",db.rpc("rpc_open_cash",{p_opening_amount:"0",p_idempotency_key:randomUUID()}));
const seen=new Set();
const report=[];
const iterations=6;
for(const users of [1,5,10,20]){
  const timing=new Map();
  const errors=[];
  const start=performance.now();
  const beforeMemory=process.memoryUsage().rss;
  let observedRss=beforeMemory;
  const monitor=setInterval(()=>{observedRss=Math.max(observedRss,process.memoryUsage().rss);},25);
  async function measure(label,query){
    const before=performance.now();
    try{return await good(label,query);}
    finally{
      const samples=timing.get(label)??[];
      samples.push(performance.now()-before);
      timing.set(label,samples);
    }
  }
  async function worker(){
    for(let n=0;n<iterations;n++){
      const purchase=await measure("purchase",db.rpc("rpc_receive_purchase_packages",{
        p_supplier_id:supplier,p_items:[{product_id:item.id,purchase_unit:"Pieza",package_quantity:"2",units_per_purchase:"1",package_cost:"4"}],
        p_payment_method:"transfer",p_idempotency_key:randomUUID(),
      }));
      assert(purchase,"Compra sin ID.");
      const args={p_items:[{product_id:item.id,quantity:"2"}],p_payment_method:"transfer",p_idempotency_key:randomUUID()};
      const [sale,retry]=await Promise.all([measure("sale",db.rpc("rpc_create_sale",args)),measure("sale-retry",db.rpc("rpc_create_sale",args))]);
      assert(sale&&sale===retry&&!seen.has(sale),"Venta duplicada o sin ID.");
      seen.add(sale);
      const lines=await measure("inventory-review",db.rpc("rpc_sale_items_for_current_user",{p_sale_id:sale}));
      await measure("return",db.rpc("rpc_process_return",{
        p_sale_id:sale,p_items:[{sale_item_id:lines[0].sale_item_id,quantity:"1"}],
        p_reason:"Carga ficticia parcial",p_idempotency_key:randomUUID(),
      }));
      await measure("cancel",db.rpc("rpc_cancel_sale",{p_sale_id:sale,p_reason:"Carga ficticia reversa",p_idempotency_key:randomUUID()}));
      await Promise.all([
        measure("search",db.rpc("rpc_pos_catalog",{p_query:sku})),
        measure("report",db.rpc("rpc_financial_summary",{p_from:day,p_to:day})),
        measure("export",db.rpc("rpc_report_export",{p_module:"inventory",p_query:sku})),
      ]);
    }
  }
  try{
    const settled=await Promise.allSettled(Array.from({length:users},()=>worker()));
    for(const outcome of settled)if(outcome.status==="rejected")errors.push(String(outcome.reason.message));
  }finally{clearInterval(monitor);}
  const metrics=Object.fromEntries(Array.from(timing,([name,samples])=>{
    const sorted=[...samples].sort((a,b)=>a-b);
    const percentile=p=>Number(sorted[Math.ceil(p*sorted.length)-1].toFixed(2));
    return [name,{samples:samples.length,p50:percentile(.5),
      p95:samples.length>=20?percentile(.95):null,p99:samples.length>=100?percentile(.99):null}];
  }));
  report.push({users,iterations,elapsedMs:Math.round(performance.now()-start),clientPeakRssBytes:observedRss,errors,metrics});
  await mkdir("lab534",{recursive:true});
  await writeFile("lab534/stress.json",JSON.stringify(report,null,2));
  assert.deepEqual(errors,[],"Errores en prueba mixta de concurrencia.");
}
assert.equal(seen.size,36*iterations);
const balance=await good("stock final",db.from("products").select("stock").eq("id",item.id).single());
assert.equal(Number(balance.stock),Number(item.stock)+2*seen.size);
const count=await db.from("sales").select("id",{head:true,count:"exact"}).eq("cashier_id",auth.data.user.id).eq("status","cancelled");
assert(!count.error&&count.count===seen.size,"Reversas o ventas no conciliadas.");
await good("cerrar caja",db.rpc("rpc_close_cash",{p_session_id:session,p_counted_amount:"0",p_idempotency_key:randomUUID()}));
const cut=await good("consulta corte",db.from("cash_sessions").select("close_snapshot").eq("id",session).single());
assert.equal(Number(cut.close_snapshot.difference),0);
console.log("Carga 534: 216 ventas revertidas, stock y caja conciliados.");
