import assert from "node:assert/strict";
import {execFile,spawn} from "node:child_process";
import {once} from "node:events";
import {writeFile,mkdir} from "node:fs/promises";
import {join} from "node:path";
import {promisify} from "node:util";
import {chromium} from "@playwright/test";
import {createClient} from "@supabase/supabase-js";

const {SUPABASE_TEST_URL:api,SUPABASE_TEST_DB_URL:pg,SUPABASE_TEST_ANON_KEY:key,
  PLB_E2E_OWNER_EMAIL:email,PLB_E2E_OWNER_PASSWORD:password}=process.env;
assert(api&&pg&&key&&email&&password&&[api,pg].every(value=>new URL(value).hostname==="127.0.0.1"),
  "Se requiere el Supabase efímero de CI.");
const run=promisify(execFile);
async function sql(query){
  return (await run("psql",[pg,"-XqAt","-v","ON_ERROR_STOP=1","-c",query],{
    timeout:120000,maxBuffer:1024*1024,
  })).stdout;
}
const client=createClient(api,key,{auth:{persistSession:false,autoRefreshToken:false}});
const signed=await client.auth.signInWithPassword({email,password});
assert(!signed.error&&signed.data.session&&signed.data.user);
const actor=signed.data.user.id;
assert.match(actor,/^[\da-f-]{36}$/);
const headers={apikey:key,Authorization:"Bearer "+signed.data.session.access_token,"Content-Type":"application/json"};
const origin="http://127.0.0.1:3121";
const next=spawn(process.execPath,[join(process.cwd(),"node_modules/next/dist/bin/next"),"start","-H","127.0.0.1","-p","3121"],{stdio:"ignore"});
const exit=once(next,"exit");
const browser=await chromium.launch();
const out=[];
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));

async function memory(){
  const [service,processes]=await Promise.allSettled([
    run("docker",["stats","--no-stream","--format","{{.Name}}\t{{.MemUsage}}"],{timeout:4000}),
    run("ps",["-eo","pid=,comm=,rss="],{timeout:4000}),
  ]);
  const sizes={postgresql:null,postgrest:null,next:null,browser:null};
  if(service.status==="fulfilled")for(const line of service.value.stdout.trim().split("\n")){
    const [name,size]=line.split("\t");
    const match=size?.match(/([\d.]+)\s*(B|KiB|MiB|GiB)/);
    if(!match)continue;
    const bytes=Number(match[1])*({B:1,KiB:1024,MiB:1024**2,GiB:1024**3}[match[2]]);
    if(name.startsWith("supabase_db_"))sizes.postgresql=bytes;
    if(name.startsWith("supabase_rest_"))sizes.postgrest=bytes;
  }
  if(processes.status==="fulfilled"){
    let browserRss=0;
    for(const row of processes.value.stdout.trim().split("\n")){
      const [pid,name,rss]=row.trim().split(/\s+/);
      if(Number(pid)===next.pid)sizes.next=Number(rss)*1024;
      if(/^chrome|^chromium/.test(name))browserRss+=Number(rss)*1024;
    }
    sizes.browser=browserRss||null;
  }
  return sizes;
}
async function monitored(task){
  const baseline=await memory();
  const peak={...baseline};
  let pending=Promise.resolve();
  let busy=false;
  function sample(){
    if(busy)return;
    busy=true;
    pending=memory().then(values=>{
      for(const [name,value] of Object.entries(values)){
        if(value!==null)peak[name]=Math.max(peak[name]??0,value);
      }
    }).finally(()=>{busy=false;});
  }
  const timer=setInterval(sample,300);
  try {
    const result=await task();
    await pending;
    return {baseline,observedPeak:peak,result};
  } finally {
    clearInterval(timer);
    await pending;
  }
}
async function measureHttp(request) {
  const started=performance.now();
  const response=await request();
  const headersMs=performance.now()-started;
  let firstByteMs=null;
  let bytes=0;
  const chunks=[];
  for await(const chunk of response.body){
    firstByteMs??=performance.now()-started;
    bytes+=chunk.length;
    chunks.push(chunk);
  }
  return {status:response.status,headersMs,firstByteMs,totalMs:performance.now()-started,bytes,
    body:Buffer.concat(chunks).toString("utf8")};
}
try {
  let ready=false;
  for(let i=0;i<100;i++){
    if((await fetch(origin+"/mode").catch(()=>null))?.ok){ready=true;break;}
    await sleep(100);
  }
  assert(ready,"Next.js no inició.");
  const page=await browser.newPage();
  await page.goto(origin+"/database/login");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button",{name:"Iniciar sesión"}).click();
  await page.waitForURL(/\/database$/);
  const cookies=(await page.context().cookies()).map(row=>row.name+"="+row.value).join("; ");
  for(const [index,count] of [1000,10000,50000,100000].entries()){
    const day="2001-01-0"+(index+1);
    await sql(`with sale as (
      insert into public.sales(cashier_id,subtotal,total,payment_method,created_at)
      select '${actor}',15,15,'transfer','${day}T18:00:00Z' from generate_series(1,${count}) returning id
    )
    insert into public.sale_items(sale_id,product_id,description,quantity,unit_price,unit_cost,line_total)
    select sale.id,p.id,'CI534 capas',1,15,10,15 from sale
      cross join lateral(select id from public.products order by id limit 1) p;
    analyze public.sales; analyze public.sale_items;`);
    const args={p_module:"sale-lines",p_from:day,p_to:day,p_method:"transfer"};
    const query=`select public.rpc_report_export('sale-lines','${day}','${day}','transfer')`;
    const result={count};
    result.postgresql=await monitored(async()=>{
      const authSql=`set local request.jwt.claims='{"role":"authenticated","sub":"${actor}"}'; set local role authenticated;`;
      const plan=await sql(`begin isolation level repeatable read read only; set local statement_timeout='90s';
        ${authSql} explain (analyze,buffers) ${query}; rollback;`);
      const start=performance.now();
      await sql(`begin isolation level repeatable read read only; set local statement_timeout='90s';
        ${authSql}
        declare export_rows no scroll cursor for select * from public.export_sale_lines
          where created_at>='${day}T06:00:00Z' and created_at<'${day}T06:00:00Z'::timestamptz+interval '24 hours'
            and payment_method='transfer' order by id;
        fetch forward 500 from export_rows; move forward all from export_rows;
        close export_rows; rollback;`);
      return {plan,cursorFirstBlockThenDrainMs:performance.now()-start};
    });
    result.postgrest=await monitored(async()=>{
      const {body,...stats}=await measureHttp(()=>fetch(api+"/rest/v1/rpc/rpc_report_export",{
        method:"POST",headers,body:JSON.stringify(args),signal:AbortSignal.timeout(95000),
      }));
      if(stats.status===200){
        const rows=JSON.parse(body);
        assert.equal(rows.length,count);
        assert.equal(new Set(rows.map(row=>row.id)).size,count);
        assert.equal(rows.reduce((sum,row)=>sum+Number(row.line_total),0),15*count);
      }
      return stats;
    });
    const path="/database/reports/export?module=sale-lines&from="+day+"&to="+day+"&method=transfer";
    result.next=await monitored(async()=>{
      const {body,...stats}=await measureHttp(()=>fetch(origin+path,{headers:{Cookie:cookies},signal:AbortSignal.timeout(95000)}));
      if(stats.status===200){
        const [header,...rows]=body.trim().split(/\r?\n/);
        const fields=header.replaceAll('"',"").split(",");
        const id=fields.indexOf("id"),money=fields.indexOf("line_total");
        assert(id>=0&&money>=0,"Encabezados de exportación incompletos.");
        const parsed=rows.map(row=>row.replaceAll('"',"").split(","));
        assert.equal(parsed.length,count);
        assert.equal(new Set(parsed.map(row=>row[id])).size,count);
        assert.equal(parsed.reduce((sum,row)=>sum+Number(row[money]),0),15*count);
      }
      return stats;
    });
    result.browser=await monitored(()=>page.evaluate(async path=>{
      const started=performance.now();
      const response=await fetch(path,{signal:AbortSignal.timeout(95000)});
      const headersMs=performance.now()-started;
      const reader=response.body?.getReader();
      let bytes=0,firstByteMs=null;
      if(reader)for(;;){
        const chunk=await reader.read();
        if(chunk.done)break;
        firstByteMs??=performance.now()-started;
        bytes+=chunk.value.byteLength;
      }
      return {status:response.status,bytes,headersMs,firstByteMs,totalMs:performance.now()-started};
    },path));
    assert.equal(result.browser.result.status,result.next.result.status);
    if(result.next.result.status===200)assert.equal(result.browser.result.bytes,result.next.result.bytes);
    if(count===1000){
      result.interruptions=await page.evaluate(async path=>{
        const before=new AbortController();
        const first=fetch(path,{signal:before.signal}).then(()=>false,error=>error.name==="AbortError");
        setTimeout(()=>before.abort(),10);
        const queryCancelled=await first;
        const during=new AbortController();
        const response=await fetch(path,{signal:during.signal});
        if(!response.ok||!response.body)return {queryCancelled,transferCancelled:false};
        const reader=response.body.getReader();
        const chunk=await reader.read();
        during.abort();
        const transferCancelled=await reader.read().then(()=>false,error=>error.name==="AbortError");
        return {queryCancelled,transferCancelled,partialBytes:chunk.value?.byteLength??0};
      },path);
    }
    result.memoryAfter=await memory();
    out.push(result);
    await mkdir("lab534",{recursive:true});
    await writeFile("lab534/export-layers.json",JSON.stringify(out,null,2));
    console.log("EXPORT534 "+JSON.stringify({count,postgrest:result.postgrest.result.status,next:result.next.result.status,browser:result.browser.result.status,interruptions:result.interruptions}));
  }
} finally {
  await browser.close();
  next.kill();
  await exit;
}
