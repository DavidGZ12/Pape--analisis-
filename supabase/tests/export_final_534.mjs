import assert from "node:assert/strict";
import {execFile,spawn} from "node:child_process";
import {once} from "node:events";
import {promisify} from "node:util";
import {writeFile,mkdir,readFile} from "node:fs/promises";
import {join} from "node:path";
import http from "node:http";
import {chromium} from "@playwright/test";
import {createClient} from "@supabase/supabase-js";

const {SUPABASE_TEST_URL:api,SUPABASE_TEST_DB_URL:pg,SUPABASE_TEST_ANON_KEY:key,
 PLB_E2E_OWNER_EMAIL:email,PLB_E2E_OWNER_PASSWORD:password}=process.env;
assert(api&&pg&&key&&email&&password&&[api,pg].every(x=>new URL(x).hostname==="127.0.0.1"));
const run=promisify(execFile);
const command=async(file,args)=>(await run(file,args,{timeout:12000,maxBuffer:4*1024*1024})).stdout;
const sql=async query=>command("psql",[pg,"-XqAt","-v","ON_ERROR_STOP=1","-c",query]);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const client=createClient(api,key,{auth:{persistSession:false,autoRefreshToken:false}});
const signed=await client.auth.signInWithPassword({email,password});
assert(!signed.error&&signed.data.session&&signed.data.user);
const actor=signed.data.user.id;
assert.match(actor,/^[\da-f-]{36}$/);
const origin="http://127.0.0.1:3121";
const next=spawn(process.execPath,[join(process.cwd(),"node_modules/next/dist/bin/next"),"start","-H","127.0.0.1","-p","3121"],{stdio:"ignore"});
const nextExit=once(next,"exit");
const chrome=spawn(chromium.executablePath(),["--headless","--no-sandbox","--disable-dev-shm-usage","--remote-debugging-port=0","--user-data-dir=/tmp/plb534-chrome-"+process.pid],{stdio:["ignore","ignore","pipe"]});
const chromeExit=once(chrome,"exit");
let browser;
const ws=await new Promise((resolve,reject)=>{
 const timer=setTimeout(()=>reject(Error("Chromium no inició")),15000);
 chrome.stderr.on("data",chunk=>{
   const match=chunk.toString().match(/DevTools listening on (ws:\/\/\S+)/);
   if(match){clearTimeout(timer);resolve(match[1]);}
 });
 chrome.once("error",reject);
});
const containers=(await command("docker",["ps","--format","{{.Names}}"])).trim().split("\n");
const dbName=containers.find(n=>n.startsWith("supabase_db_"));
const restName=containers.find(n=>n.startsWith("supabase_rest_"));
assert(dbName&&restName,"No se identificaron contenedores Supabase.");
// Read the host cgroup of the actual container PID. Minimal PostgREST images
// do not necessarily contain cat, so docker exec is unsuitable for this probe.
const cgroups=new Map();
for(const name of [dbName,restName]){
 try{
   const pid=(await command("docker",["inspect","--format","{{.State.Pid}}",name])).trim();
   assert(/^\d+$/.test(pid)&&Number(pid)>0);
   const membership=await readFile("/proc/"+pid+"/cgroup","utf8");
   const group=membership.split("\n").find(line=>line.startsWith("0::"))?.slice(3);
   if(group&&group!=="/")cgroups.set(name,"/sys/fs/cgroup"+group+"/memory.current");
 }catch{ /* docker stats is the fallback */ }
}
async function containerMemory(name){
 try{
   const path=cgroups.get(name);
   if(path){
     const value=Number((await readFile(path,"utf8")).trim());
     if(Number.isFinite(value)&&value>0)return value;
   }
 }catch{ /* use Docker's host-side measurement */ }
 try{
   const raw=(await command("docker",["stats","--no-stream","--format","{{.MemUsage}}",name])).trim();
   const m=raw.match(/^([\d.]+)\s*(B|KiB|MiB|GiB|kB|MB|GB)/);
   if(!m)return null;
   return Number(m[1])*({B:1,KiB:1024,MiB:1024**2,GiB:1024**3,kB:1000,MB:1000**2,GB:1000**3}[m[2]]);
 }catch{return null;}
}
async function sample(){
 const at=performance.now();
 const [postgresql,postgrest,ps]=await Promise.all([
   containerMemory(dbName),containerMemory(restName),command("ps",["-eo","pid=,ppid=,rss="]).catch(()=>null)
 ]);
 let nextRss=null,browserRss=null;
 if(ps){
   const rows=ps.trim().split("\n").map(x=>x.trim().split(/\s+/).map(Number));
   function tree(root){
     if(!rows.some(r=>r[0]===root))return null;
     const ids=new Set([root]);
     for(let changed=true;changed;){
       changed=false;
       for(const [pid,ppid] of rows)if(ids.has(ppid)&&!ids.has(pid)){ids.add(pid);changed=true;}
     }
     return rows.filter(r=>ids.has(r[0])).reduce((s,r)=>s+r[2]*1024,0);
   }
   nextRss=tree(next.pid);browserRss=tree(chrome.pid);
 }
 return {at,postgresql,postgrest,next:nextRss,browser:browserRss};
}
async function monitor(task){
 const baseline=await sample(), samples=[baseline];
 let active=true;
 const sampler=(async()=>{
   while(active){samples.push(await sample());if(active)await sleep(100);}
 })();
 const start=performance.now();
 let result;
 try{result=await task();}finally{active=false;await sampler;}
 const after=await sample();
 const layers={};
 for(const layer of ["postgresql","postgrest","next","browser"]){
   const values=samples.map(s=>s[layer]).filter(v=>v!==null);
   assert(baseline[layer]!==null&&after[layer]!==null&&values.length>1,
     "Medición insuficiente de memoria: "+layer);
   const peak=values.length?Math.max(...values):null;
   layers[layer]={baseline:baseline[layer],peak,delta:values.length>1&&peak!==null&&baseline[layer]!==null?peak-baseline[layer]:null,after:after[layer],samples:values.length};
 }
 return {result,layers,elapsedMs:performance.now()-start,sampleGapsMs:samples.slice(1).map((s,i)=>s.at-samples[i].at)};
}
function validate(csv,count){
 const lines=csv.replace(/^\uFEFF/,"").split("\r\n");
 const fields=lines.shift().replaceAll('"',"").split(",");
 const id=fields.indexOf("id"),amount=fields.indexOf("line_total");
 assert(id>=0&&amount>=0);
 assert.equal(lines.length,count);
 let previous="",sum=0;
 for(const line of lines){
   const cells=line.replaceAll('"',"").split(",");
   assert(cells[id]>previous,"Orden o ID duplicado");previous=cells[id];
   sum+=Number(cells[amount]);
 }
 assert.equal(sum,count*15);
}
async function measure(url,headers){
 const start=performance.now();
 const response=await fetch(url,{headers,signal:AbortSignal.timeout(180000)});
 const headersMs=performance.now()-start;
 assert.equal(response.status,200);
 let firstByteMs=null,bytes=0;const chunks=[];
 for await(const chunk of response.body){
   firstByteMs??=performance.now()-start;bytes+=chunk.length;chunks.push(chunk);
 }
 return {headersMs,firstByteMs,totalMs:performance.now()-start,bytes,body:Buffer.concat(chunks).toString()};
}
async function resources(){
 return JSON.parse(await sql(`select json_build_object(
 'runs',(select count(*) from private.report_export_runs where actor_id='${actor}'),
 'connections',(select count(*) from pg_stat_activity),
 'states',(select json_object_agg(state,n) from (select coalesce(state,'unknown') state,count(*) n from pg_stat_activity group by 1) s)
 )`));
}
async function awaitReleased(){
 for(let i=0;i<60;i++){const r=await resources();if(r.runs===0)return r;await sleep(1000);}
 throw Error("Corte abandonado después de la interrupción.");
}
const results=[];
try{
 browser=await chromium.connectOverCDP(ws);
 let ready=false;
 for(let i=0;i<150;i++){
   if((await fetch(origin+"/mode").catch(()=>null))?.ok){ready=true;break;}
   await sleep(200);
 }
 assert(ready);
 const context=browser.contexts()[0];
 const page=await context.newPage();
 await page.goto(origin+"/database/login");
 await page.getByLabel("Correo").fill(email);
 await page.getByLabel("Contraseña").fill(password);
 await page.getByRole("button",{name:"Iniciar sesión"}).click();
 await page.waitForURL(/\/database$/);
 const cookies=(await context.cookies()).map(r=>r.name+"="+r.value).join("; ");
 for(const [index,count] of [1000,10000,50000,100000].entries()){
   const day="2001-01-0"+(index+1);
   await sql(`with sale as (
     insert into public.sales(cashier_id,subtotal,total,payment_method,created_at)
     select '${actor}',15,15,'transfer','${day}T18:00:00Z' from generate_series(1,${count}) returning id
   ) insert into public.sale_items(sale_id,product_id,description,quantity,unit_price,unit_cost,line_total)
   select sale.id,p.id,'CI534 capas',1,15,10,15 from sale
   cross join lateral(select id from public.products order by id limit 1) p;
   analyze public.sales; analyze public.sale_items;`);
   const path="/database/reports/export?module=sale-lines&from="+day+"&to="+day+"&method=transfer";
   const record={count,samples:[],before:await resources()};
   // The old RPC is diagnostic only. Record its actual error, without credentials.
   if(count>=50000){
     record.materialized=await monitor(async()=>{
       const start=performance.now();
       try{
         const response=await fetch(api+"/rest/v1/rpc/rpc_report_export",{method:"POST",
           headers:{apikey:key,Authorization:"Bearer "+signed.data.session.access_token,"Content-Type":"application/json"},
           body:JSON.stringify({p_module:"sale-lines",p_from:day,p_to:day,p_method:"transfer"}),
           signal:AbortSignal.timeout(120000)});
         let error=null;
         if(!response.ok){const body=await response.json().catch(()=>null);error=body?{code:body.code,message:body.message}:null;}
         else await response.arrayBuffer();
         return {status:response.status,error,ms:performance.now()-start};
       }catch(error){
         return {status:null,error:{name:error.name},ms:performance.now()-start};
       }
     });
   }
   for(let repeat=0;repeat<3;repeat++){
     const measured=await monitor(async()=>{
       if(repeat===2){
         const result=await page.evaluate(async path=>{
           const start=performance.now(),r=await fetch(path),headersMs=performance.now()-start;
           const reader=r.body.getReader(),decoder=new TextDecoder();let text="",bytes=0,firstByteMs=null;
           for(;;){const chunk=await reader.read();if(chunk.done)break;
             firstByteMs??=performance.now()-start;bytes+=chunk.value.length;
             text+=decoder.decode(chunk.value,{stream:true});
           }
           text+=decoder.decode();
           const lines=text.replace(/^\uFEFF/,"").split("\r\n"),fields=lines.shift().replaceAll('"',"").split(",");
           const id=fields.indexOf("id"),amount=fields.indexOf("line_total");
           let previous="",sum=0,ordered=true;
           for(const line of lines){const cells=line.replaceAll('"',"").split(",");
             if(cells[id]<=previous)ordered=false;previous=cells[id];sum+=Number(cells[amount]);}
           return {status:r.status,headersMs,firstByteMs,totalMs:performance.now()-start,bytes,rows:lines.length,sum,ordered};
         },path);
         assert.equal(result.status,200);assert.equal(result.rows,count);assert.equal(result.sum,count*15);assert(result.ordered);
         return result;
       }
       const {body,...stats}=await measure(origin+path,{Cookie:cookies});
       validate(body,count);return stats;
     });
     record.samples.push({layer:repeat===2?"browser":"http",...measured});
     await awaitReleased();
   }
   if(count===1000){
     record.interruptions={beforeMemory:await sample(),beforeResources:await resources()};
     record.interruptions.before=await page.evaluate(async path=>{
       const c=new AbortController();const p=fetch(path,{signal:c.signal}).then(()=>false,e=>e.name==="AbortError");
       setTimeout(()=>c.abort(),10);return await p;
     },path);
     assert(record.interruptions.before);await awaitReleased();
     record.interruptions.during=await page.evaluate(async path=>{
       const c=new AbortController(),r=await fetch(path,{signal:c.signal}),reader=r.body.getReader();
       const first=await reader.read();c.abort();
       return {bytes:first.value?.length??0,aborted:await reader.read().then(()=>false,e=>e.name==="AbortError")};
     },path);
     assert(record.interruptions.during.aborted);await awaitReleased();
     record.interruptions.disconnect=await new Promise((resolve,reject)=>{
       const req=http.get(origin+path,{headers:{Cookie:cookies}},res=>{
         res.once("data",chunk=>{res.destroy();req.destroy();resolve({bytes:chunk.length});});
         res.once("error",()=>{});
       });req.once("error",reject);
     });
     await awaitReleased();
     record.interruptions.afterMemory=await sample();
     record.interruptions.afterResources=await resources();
   }
   record.after=await resources();results.push(record);
   await mkdir("lab534",{recursive:true});
   await writeFile("lab534/export-final.json",JSON.stringify(results,null,2));
   console.log("EXPORT_FINAL",count,"verified");
 }
}finally{
 if(browser)await browser.close();
 chrome.kill();next.kill();
 await Promise.all([chromeExit,nextExit]);
}
