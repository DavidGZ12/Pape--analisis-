import {expect,test} from "@playwright/test";

test("read-only application timing baseline @supabase",async({page})=>{
  test.setTimeout(90000);
  await page.goto("/database/login");
  await page.getByLabel("Correo").fill(process.env.PLB_E2E_OWNER_EMAIL!);
  await page.getByLabel("Contraseña").fill(process.env.PLB_E2E_OWNER_PASSWORD!);
  await page.getByRole("button",{name:"Iniciar sesión"}).click();
  await expect(page).toHaveURL(/\/database$/);
  const day=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Mexico_City"}).format(new Date());
  for(const [route,heading] of [["sales","Punto de venta"],["reports","Reportes financieros"],["inventory-intelligence","Inteligencia de inventario"]]){
    let requests=0;
    const count=()=>{requests++;};
    page.on("request",count);
    const started=performance.now();
    await page.goto("/database/"+route);
    await expect(page.getByRole("heading",{name:heading,exact:true})).toBeVisible();
    const browser=await page.evaluate(()=>{
      const navigation=performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming|undefined;
      const scripts=performance.getEntriesByType("resource").filter(item=>item.name.includes("/_next/static/")&&item.name.includes(".js")) as PerformanceResourceTiming[];
      return {ttfbMs:navigation?.responseStart??null,scriptTransferBytes:scripts.reduce((total,item)=>total+item.transferSize,0)};
    });
    console.log("LAB534 "+JSON.stringify({operation:route,ms:performance.now()-started,requests,...browser}));
    page.off("request",count);
  }
  await page.goto("/database/sales");
  const query=page.getByRole("searchbox",{name:"Buscar productos para vender"});
  const searchStarted=performance.now();
  await query.fill("TEST-PURCHASE");
  await expect(page.getByLabel("Cantidad Cuaderno ficticio CI")).toBeVisible();
  console.log("LAB534 "+JSON.stringify({operation:"search",ms:performance.now()-searchStarted}));
  const exportStarted=performance.now();
  const response=await page.request.get("/database/reports/flow-export?grain=day&from="+day+"&to="+day);
  expect(response.ok()).toBe(true);
  const bytes=(await response.body()).byteLength;
  console.log("LAB534 "+JSON.stringify({operation:"flow-csv",ms:performance.now()-exportStarted,bytes}));
});
