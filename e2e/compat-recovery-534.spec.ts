import {createServer} from "node:http";
import {once} from "node:events";
import {expect,test} from "@playwright/test";

test("independent recovery after timeouts and authentication loss @supabase @compat",async({page,context},info)=>{
  test.setTimeout(100000);
  const actor=process.env["PLB_E2E_RECOVER"+info.project.name.toUpperCase()+"_EMAIL"]!;
  const password=process.env["PLB_E2E_RECOVER"+info.project.name.toUpperCase()+"_PASSWORD"]!;
  const login=async()=>{
    await page.goto("/database/login");
    await page.getByLabel("Correo").fill(actor);
    await page.getByLabel("Contraseña").fill(password);
    await page.getByRole("button",{name:"Iniciar sesión"}).click();
    await expect(page).toHaveURL(/\/database$/);
  };
  const sku="RECOVER534-"+info.project.name;
  await page.addInitScript((targetSku:string)=>{
    const testWindow=window as Window&{__catalogTimeout?:boolean};
    const nativeFetch=window.fetch.bind(window);
    testWindow.__catalogTimeout=false;
    window.fetch=async(input,init)=>{
      const url=typeof input==="string"?input:input instanceof URL?input.href:input.url;
      if(!testWindow.__catalogTimeout&&url.includes("/database/sales/catalog?")&&url.includes(targetSku)){
        testWindow.__catalogTimeout=true;
        return new Response(JSON.stringify({error:"timeout"}),{status:504,headers:{"Content-Type":"application/json"}});
      }
      return nativeFetch(input,init);
    };
  },sku);
  await login();
  await page.getByLabel(/Fondo inicial MXN/).fill("0");
  await page.getByRole("button",{name:"Abrir caja"}).click();
  await expect(page.getByText("Caja abierta en Supabase.",{exact:true})).toBeVisible();
  await page.goto("/database/sales");
  const search=page.getByRole("searchbox",{name:"Buscar productos para vender"});
  await page.waitForLoadState("networkidle",{timeout:15000});
  await search.fill(sku);
  await search.press("Enter");
  await expect.poll(()=>page.evaluate(()=> (window as Window&{__catalogTimeout?:boolean}).__catalogTimeout===true),{timeout:30000}).toBe(true);
  const alert=page.getByRole("alert").filter({hasText:"No se pudo consultar el catálogo"});
  await expect(alert).toBeVisible({timeout:15000});
  await page.getByRole("button",{name:"Reintentar búsqueda"}).click();
  await page.getByLabel("Cantidad AA Recuperación "+info.project.name).fill("1");
  await page.route("**/database/sales",async route=>{
    if(route.request().method()==="POST"){
      const server=await route.fetch();
      expect(server.ok()).toBe(true);
      await route.fulfill({status:504,body:"timeout"});
    } else await route.continue();
  },{times:1});
  await page.getByRole("button",{name:"Confirmar venta",exact:true}).evaluate(button=>{
    (button as HTMLButtonElement).click();
    (button as HTMLButtonElement).click();
  });
  await expect(page.getByText(/No se recibió confirmación/)).toBeVisible();
  const pending=page.getByRole("region",{name:"Recuperación de venta",exact:true});
  await expect(pending).toBeVisible();
  await context.clearCookies();
  await pending.getByRole("button",{name:"Consultar estado"}).click();
  await expect(page.getByText(/No se pudo comprobar el resultado/)).toBeVisible();
  await login();
  await page.goto("/database/sales");
  await pending.getByRole("button",{name:"Consultar estado"}).click();
  await expect(page.getByText(/Operación confirmada en Supabase/)).toBeVisible();
  await expect(page.getByRole("article").filter({hasText:sku})).toHaveCount(1);
  const csv=await page.request.get("/database/reports/export?module=inventory&q=POS042");
  expect(csv.ok()).toBe(true);
  const bytes=await csv.body();
  const proxy=createServer((_request,response)=>{
    response.writeHead(200,{"Content-Type":"text/csv","Content-Length":bytes.length,
      "Content-Disposition":'attachment; filename="prueba-truncada.csv"'});
    response.write(bytes.subarray(0,512));
    setTimeout(()=>response.destroy(),150);
  });
  proxy.listen(0,"127.0.0.1");
  await once(proxy,"listening");
  try {
    const address=proxy.address();
    if(!address||typeof address==="string")throw Error("Puerto de prueba no disponible.");
    const [download]=await Promise.all([
      page.waitForEvent("download",{timeout:15000}),
      page.evaluate(url=>{
        const link=document.createElement("a");
        link.href=url;
        document.body.append(link);
        link.click();
        link.remove();
      },"http://127.0.0.1:"+address.port+"/partial.csv"),
    ]);
    expect(await download.failure()).not.toBeNull();
  } finally {
    proxy.closeAllConnections();
    await new Promise<void>(resolve=>proxy.close(()=>resolve()));
  }
  await page.goto("/database");
  await page.getByLabel("Efectivo contado",{exact:true}).fill("10");
  await page.getByRole("button",{name:"Cerrar caja",exact:true}).click();
  await expect(page.getByText(/Corte guardado/)).toBeVisible();
});
