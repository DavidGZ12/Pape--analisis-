import {spawn} from "node:child_process";
import {once} from "node:events";
import {writeFile} from "node:fs/promises";
import {join} from "node:path";

const app=process.env.PLB_APP_DIR;
const label=process.env.PLB_LAB_LABEL;
const url="http://127.0.0.1:3117/mode";
const samples=[];
for(let iteration=0;iteration<6;iteration++){
  const started=performance.now();
  const next=spawn(process.execPath,[join(app,"node_modules/next/dist/bin/next"),"start","-H","127.0.0.1","-p","3117"],{
    cwd:app,stdio:"ignore",
  });
  const stopped=once(next,"exit");
  let firstMs=null;
  try {
    while(performance.now()-started<15000&&next.exitCode===null){
      const response=await fetch(url,{signal:AbortSignal.timeout(1100)}).catch(()=>null);
      if(response?.ok){
        await response.arrayBuffer();
        firstMs=performance.now()-started;
        break;
      }
      await new Promise(resolve=>setTimeout(resolve,20));
    }
    if(firstMs===null)throw Error("Next.js no inició en el laboratorio.");
    const warm=performance.now();
    const response=await fetch(url,{signal:AbortSignal.timeout(3000)});
    if(!response.ok)throw Error("Falló la sonda caliente.");
    await response.arrayBuffer();
    samples.push({iteration,firstMs,warmMs:performance.now()-warm});
  } finally {
    next.kill();
    await stopped;
  }
}
await writeFile("lab534/"+label+"-startup.json",JSON.stringify(samples,null,2));
