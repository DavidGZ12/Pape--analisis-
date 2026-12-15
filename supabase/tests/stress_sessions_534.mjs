import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {randomUUID} from "node:crypto";
import {mkdir,writeFile} from "node:fs/promises";
import {promisify} from "node:util";
import {createClient} from "@supabase/supabase-js";

const {SUPABASE_TEST_URL:url,SUPABASE_TEST_ANON_KEY:key,SUPABASE_TEST_DB_URL:pg}=process.env;
assert(url&&key&&pg&&[url,pg].every(value=>new URL(value).hostname==="127.0.0.1"),"Laboratorio aislado requerido.");
const sql=promisify(execFile);
const accounts=await Promise.all(Array.from({length:20},async(_,index)=>{
  const db=createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false}});
  const prefix="PLB_E2E_VU"+(index+1);
  const auth=await db.auth.signInWithPassword({email:process.env[prefix+"_EMAIL"],password:process.env[prefix+"_PASSWORD"]});
  assert(!auth.error&&auth.data.user,"No se autenticó la cuenta ficticia "+(index+1));
  return {db,id:auth.data.user.id,index};
}));
async function must(result,label){
  const response=await result;
  if(response.error)throw Error(label+": "+(response.error.code??"transport"));
  return response.data;
}
const db=accounts[0].db;
const productRows=await must(db.from("products").select("id,sku,stock")
  .in("sku",["WRITE534-stress","POS042-1051","POS042-1052"]),"productos");
assert.equal(productRows.length,3);
const stock=new Map(productRows.map(product=>[product.id,Number(product.stock)]));
const service=await must(db.rpc("rpc_save_service",{
  p_id:null,p_sku:"STRESS534-SERVICE",p_name:"Servicio ficticio carga 534",p_sale_price:"2.00",
  p_is_active:true,p_unit_cost:"0.50",p_cost_notes:"Fixture CI",p_idempotency_key:randomUUID(),
}),"crear servicio");
const report=[];
const supplier="10000000-0000-4000-8000-000000000001";
const day=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Mexico_City"}).format(new Date());
const seen=new Set();
const soldServices=new Set();
const repetitions=6;
await mkdir("lab534",{recursive:true});

for(const users of [1,5,10,20]){
  const latencies=new Map(),lockSamples=[],errors=[];
  let monitoring=false;
  let rss=process.memoryUsage().rss;
  const rssInitial=rss;
  const lockSql="select count(*) from pg_stat_activity where pid<>pg_backend_pid() and wait_event_type='Lock'";
  async function sampleLocks(){
    if(monitoring)return;
    monitoring=true;
    try {
      const {stdout}=await sql("psql",[pg,"-Atc",lockSql],{timeout:3000});
      lockSamples.push(Number(stdout.trim()));
    } catch {
      errors.push("No se pudo muestrear pg_stat_activity.");
    } finally {
      monitoring=false;
    }
  }
  async function measure(label,request){
    const start=performance.now();
    try {return await must(request(),label);}
    finally {
      const samples=latencies.get(label)??[];
      samples.push(performance.now()-start);
      latencies.set(label,samples);
    }
  }
  async function worker({db:client,index,id}){
    const session=await measure("open",()=>client.rpc("rpc_open_cash",{
      p_opening_amount:"0",p_idempotency_key:randomUUID(),
    }));
    for(let iteration=0;iteration<repetitions;iteration++){
      const product=productRows[(index+iteration)%productRows.length];
      await measure("purchase",()=>client.rpc("rpc_receive_purchase_packages",{
        p_supplier_id:supplier,p_items:[{product_id:product.id,purchase_unit:"Pieza",package_quantity:"2",units_per_purchase:"1",package_cost:"4"}],
        p_payment_method:"transfer",p_idempotency_key:randomUUID(),
      }));
      stock.set(product.id,stock.get(product.id)+2);
      const args={p_items:[{product_id:product.id,quantity:"2"}],p_payment_method:"cash",p_idempotency_key:randomUUID()};
      const [sale,retry]=await Promise.all([
        measure("sale",()=>client.rpc("rpc_create_sale",args)),
        measure("same-key",()=>client.rpc("rpc_create_sale",args)),
      ]);
      assert(sale&&sale===retry&&!seen.has(sale),"Identificador duplicado o diferente al reintentar.");
      seen.add(sale);
      const lines=await measure("inventory",()=>client.rpc("rpc_sale_items_for_current_user",{p_sale_id:sale}));
      await measure("return",()=>client.rpc("rpc_process_return",{
        p_sale_id:sale,p_items:[{sale_item_id:lines[0].sale_item_id,quantity:"1"}],
        p_reason:"Devolución ficticia",p_idempotency_key:randomUUID(),
      }));
      await measure("cancel",()=>client.rpc("rpc_cancel_sale",{
        p_sale_id:sale,p_reason:"Cancelar saldo ficticio",p_idempotency_key:randomUUID(),
      }));
      const serviceSale=await measure("service",()=>client.rpc("rpc_create_service_sale",{
        p_items:[{service_id:service,quantity:"1"}],p_payment_method:"cash",p_idempotency_key:randomUUID(),
      }));
      assert(serviceSale&&!soldServices.has(serviceSale),"Cobro de servicio duplicado.");
      soldServices.add(serviceSale);
      await Promise.all([
        measure("search",()=>client.rpc("rpc_workspace_catalog",{p_query:product.sku})),
        measure("finance",()=>client.rpc("rpc_financial_summary",{p_from:day,p_to:day})),
        measure("export",()=>client.rpc("rpc_report_export",{p_module:"inventory",p_query:product.sku})),
      ]);
    }
    await measure("close",()=>client.rpc("rpc_close_cash",{
      p_session_id:session,p_counted_amount:String(repetitions*2),p_idempotency_key:randomUUID(),
    }));
    const cut=await must(client.from("cash_sessions").select("closed_by,close_snapshot").eq("id",session).single(),"corte");
    assert.equal(cut.closed_by,id);
    assert.equal(Number(cut.close_snapshot.difference),0);
    assert.equal(Number(cut.close_snapshot.expected_amount),repetitions*2);
  }
  await sampleLocks();
  const start=performance.now();
  const timer=setInterval(()=>{
    rss=Math.max(rss,process.memoryUsage().rss);
    void sampleLocks();
  },300);
  try {
    for(const result of await Promise.allSettled(accounts.slice(0,users).map(worker))){
      if(result.status==="rejected")errors.push(result.reason.message);
    }
  } finally {
    clearInterval(timer);
  }
  while(monitoring)await new Promise(resolve=>setTimeout(resolve,25));
  const metrics=Object.fromEntries(Array.from(latencies,([operation,values])=>{
    values.sort((a,b)=>a-b);
    const p=percentile=>Math.round(values[Math.ceil(values.length*percentile)-1]*100)/100;
    return [operation,{samples:values.length,p50:p(.5),p95:values.length>=20?p(.95):null,p99:values.length>=100?p(.99):null}];
  }));
  report.push({users,elapsedMs:Math.round(performance.now()-start),rssInitial,rssPeak:rss,lockSamples,errors,metrics});
  await writeFile("lab534/stress-independent.json",JSON.stringify(report,null,2));
  assert.deepEqual(errors,[]);
}
for(const product of await must(db.from("products").select("id,stock").in("id",[...stock.keys()]),"stock final")){
  assert.equal(Number(product.stock),stock.get(product.id));
}
assert.equal(seen.size,216);
assert.equal(soldServices.size,216);
const serviceIds=[...soldServices];
const sales=[];
for(let offset=0;offset<serviceIds.length;offset+=50){
  sales.push(...await must(db.from("sales").select("id,total,status")
    .in("id",serviceIds.slice(offset,offset+50)),"venta neta de servicios"));
}
assert.equal(sales.length,216);
assert.equal(sales.reduce((sum,sale)=>sum+Number(sale.total),0),432);
console.log("Carga independiente completa: 216 tickets revertidos, 216 servicios y cortes conciliados.");
