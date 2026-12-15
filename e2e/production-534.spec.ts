import {expect,test} from "@playwright/test";
import {mkdir,writeFile} from "node:fs/promises";

test("paired production-build browser probe @supabase @production",async({browser})=>{
  test.setTimeout(180000);
  const login=await browser.newPage();
  await login.goto("/database/login");
  await login.getByLabel("Correo").fill(process.env.PLB_E2E_OWNER_EMAIL!);
  await login.getByLabel("Contraseña").fill(process.env.PLB_E2E_OWNER_PASSWORD!);
  await login.getByRole("button",{name:"Iniciar sesión"}).click();
  await expect(login).toHaveURL(/\/database$/);
  const auth=await login.context().storageState();
  await login.close();
  const samples=[];
  const exports=[];
  for(let trial=0;trial<6;trial++){
    const context=await browser.newContext({storageState:auth});
    const page=await context.newPage();
    await page.addInitScript(()=>{
      const state={lcp:null as number|null,cls:0,interaction:null as number|null};
      Object.defineProperty(window,"plbVitals",{value:state});
      for(const type of ["largest-contentful-paint","layout-shift","event"]){
        if(!PerformanceObserver.supportedEntryTypes.includes(type))continue;
        new PerformanceObserver(list=>{
          for(const entry of list.getEntries()){
            const data=entry as PerformanceEntry&{hadRecentInput?:boolean;value?:number;interactionId?:number};
            if(type==="largest-contentful-paint")state.lcp=entry.startTime;
            if(type==="layout-shift"&&!data.hadRecentInput)state.cls+=data.value??0;
            if(type==="event"&&data.interactionId)state.interaction=Math.max(state.interaction??0,entry.duration);
          }
        }).observe({type,buffered:true,...(type==="event"?{durationThreshold:16}:{})} as PerformanceObserverInit);
      }
    });
    for(const cache of ["cold-browser","warm-browser"]){
      let requests=0;
      const count=()=>{requests++;};
      page.on("request",count);
      const start=performance.now();
      await page.goto("/database/sales");
      await expect(page.getByRole("heading",{name:"Punto de venta",exact:true})).toBeVisible();
      const readyMs=performance.now()-start;
      const loadRequests=requests;
      const search=page.getByRole("searchbox",{name:"Buscar productos para vender"});
      const queryStart=performance.now();
      await search.pressSequentially("TEST-PURCHASE");
      await expect(page.getByLabel("Cantidad Cuaderno ficticio CI")).toBeVisible();
      await expect(page.getByLabel("Cantidad Lápiz ficticio CI")).toHaveCount(0);
      const searchMs=performance.now()-queryStart;
      const vitals=await page.evaluate(async()=>{
        await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
        const timing=performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
        const js=(performance.getEntriesByType("resource") as PerformanceResourceTiming[])
          .filter(item=>item.name.includes("/_next/static/")&&item.name.includes(".js"));
        return {...(window as unknown as {plbVitals:object}).plbVitals,ttfbMs:timing.responseStart,
          jsTransferBytes:js.reduce((sum,item)=>sum+item.transferSize,0)};
      });
      const navigationStart=performance.now();
      await page.getByRole("link",{name:"Reportes financieros",exact:true}).click();
      await expect(page.getByRole("heading",{name:"Reportes financieros",exact:true})).toBeVisible();
      samples.push({trial,cache,readyMs,searchMs,loadRequests,navigationMs:performance.now()-navigationStart,...vitals});
      page.off("request",count);
    }
    exports.push(await page.evaluate(async()=>{
      const started=performance.now();
      const response=await fetch("/database/reports/export?module=inventory&q=POS042");
      if(!response.ok||!response.body)throw new Error("Exportación de laboratorio no disponible.");
      const receivedHeaders=performance.now();
      const reader=response.body.getReader();
      let bytes=0, firstByteMs:null|number=null;
      for(;;){
        const chunk=await reader.read();
        if(chunk.done)break;
        firstByteMs??=performance.now()-started;
        bytes+=chunk.value.byteLength;
      }
      return {bytes,headersMs:receivedHeaders-started,firstByteMs,totalMs:performance.now()-started};
    }));
    await context.close();
  }
  await mkdir("lab534",{recursive:true});
  await writeFile("lab534/"+process.env.PLB_LAB_LABEL+".json",JSON.stringify({samples,exports},null,2));
});
