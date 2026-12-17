import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";

test("Supabase browser purchase, sale, cancellation and stock sync @supabase", async ({ page }) => {
  test.setTimeout(90000);
  const email = process.env.PLB_E2E_OWNER_EMAIL;
  const password = process.env.PLB_E2E_OWNER_PASSWORD;
  expect(email, "CI must provide an ephemeral local Supabase owner").toBeTruthy();
  expect(password, "CI must provide an ephemeral local Supabase password").toBeTruthy();

  await page.goto("/database/login");
  await page.getByLabel("Correo").fill(email!);
  await page.getByLabel("Contraseña").fill(password!);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await expect(page).toHaveURL(/\/database$/);
  await expect(page.getByRole("heading", { name: "Operación" })).toBeVisible();

  await page.goto("/database");
  await page.getByLabel(/Fondo inicial MXN/).fill("100");
  await page.getByRole("button", { name: "Abrir caja" }).click();
  const cashSuccess = page.getByText("Caja abierta en Supabase.", { exact: true });
  const cashAlert = page.getByRole("alert");
  await expect.poll(async () => {
    if (await cashSuccess.isVisible().catch(() => false)) return "success";
    const alerts = (await cashAlert.allTextContents()).map((text) => text.trim()).filter(Boolean);
    return alerts[0] || "";
  }, { message: "Supabase cash must return a success or a visible error" }).not.toBe("");
  await expect(cashSuccess).toBeVisible();

  await page.goto("/database/catalog");
  const purchaseSku=page.getByText(/^TEST-PURCHASE · pieza · \d+(?:\.\d+)? disponibles$/);
  const stockBefore=Number((await purchaseSku.innerText()).split(" · ").at(-1)?.split(" ")[0]);
  expect(Number.isFinite(stockBefore)).toBe(true);

  await page.goto("/database/purchases");
  await page.getByLabel("Proveedor").selectOption({ label: "Proveedor ficticio CI" });
  await page.getByLabel("Producto").selectOption({ label: "Cuaderno ficticio CI · TEST-PURCHASE" });
  await page.getByLabel("Presentación", { exact: true }).fill("Paquete");
  await page.getByLabel("Unidades por presentación").fill("2");
  await page.getByLabel("Cantidad de paquetes").fill("1");
  await page.getByLabel("Costo por presentación MXN").fill("20");
  await page.getByRole("button", { name: "Confirmar compra" }).click();
  await expect(page.getByText(/Compra recibida y existencias\/costo promedio actualizados/)).toBeVisible();

  await page.goto("/database/services");
  await page.locator("form").filter({hasText:"Agregar servicio"}).getByLabel("Clave interna").fill("SERVICE-COPY");
  await page.getByPlaceholder("Impresión blanco y negro").fill("Fotocopia demo");
  await page.getByPlaceholder("2.00").fill("2.00");
  await page.getByLabel("Costo directo unitario MXN (opcional)").fill("0.50");
  await page.getByRole("button", { name: "Crear servicio" }).click();
  await expect(page.locator("form").filter({hasText:"Agregar servicio"}).getByRole("status").filter({hasText:"Servicio y costo directo actualizados."})).toBeVisible();

  await page.goto("/database/sales");
  await page.getByLabel("Cantidad Cuaderno ficticio CI").fill("1");
  const saleStarted=performance.now();
  await page.getByRole("button", { name: "Confirmar venta" }).click();
  await expect(page.getByText(/Venta confirmada en Supabase/)).toBeVisible();
  console.log("LAB534 "+JSON.stringify({operation:"pos-confirmation",ms:performance.now()-saleStarted}));

  const saleCard = page.locator("article").filter({ hasText: "Cuaderno ficticio CI" }).first();
  await saleCard.getByLabel("Motivo de cancelación").fill("Prueba de cancelación ficticia");
  await saleCard.getByRole("button", { name: "Cancelar y reembolsar" }).click();
  await expect(saleCard.getByText(/Venta cancelada y auditada/)).toBeVisible();

  await page.goto("/database/sales");
  await page.waitForLoadState("networkidle",{timeout:15000});
  await page.getByLabel("Servicio").selectOption({ label: "Fotocopia demo · SERVICE-COPY" });
  await expect(page.getByText(/Precio unitario:/)).toBeVisible({timeout:15000});
  const serviceCard = page.locator("article").filter({ hasText: "Fotocopia demo" }).first();
  await page.getByLabel("Cantidad", { exact: true }).fill("2");
  const serviceCharge=page.getByRole("button", { name: "Cobrar servicio" });
  await expect(serviceCharge).toBeEnabled({timeout:15000});
  await serviceCharge.click();
  await expect(page.getByText(/Servicio cobrado en Supabase/)).toBeVisible();
  await serviceCard.getByLabel("Cantidad", { exact: true }).fill("1");
  await serviceCard.getByLabel("Motivo", { exact: true }).fill("Devolución parcial de prueba");
  await serviceCard.getByRole("button", { name: "Devolver servicio" }).click();
  await expect(serviceCard.getByText(/Devolución parcial de servicio registrada sin movimiento de stock/)).toBeVisible();

  await page.goto("/database/catalog");
  await expect(purchaseSku).toHaveText("TEST-PURCHASE · pieza · "+(stockBefore+2)+" disponibles");
});

function phase533ExportRoutes(){
 const day=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Mexico_City"}).format(new Date());
 const dates="from="+day+"&to="+day;
 return [
  "/database/analytics/export?module=indicators&"+dates,
  "/database/inventory-intelligence/export?kind=abc&"+dates,
  "/database/planning/export?kind=goals&month=2099-05",
  "/database/reports/export?module=expenses&category=CI%20Bulk%20Movements",
  "/database/reports/flow-export?grain=day&"+dates,
  "/database/reports/summary-export?kind=summary&"+dates,
  "/database/reports/supplier-insights/export?"+dates,
 ];
}

test("owner, administrator and seller routes and cost isolation @supabase",async({browser})=>{
 test.setTimeout(90_000);
 const exportRoutes=phase533ExportRoutes();
 const anon=await browser.newContext();
 for(const route of exportRoutes){
  const response=await anon.request.get(route,{maxRedirects:0});
  expect(response.status(),route).toBeGreaterThanOrEqual(300);
  expect(response.status(),route).toBeLessThan(500);
  expect(response.headers()["content-type"]??"",route).not.toContain("text/csv");
 }
 await anon.close();
 const accounts=[
  {role:"owner",email:process.env.PLB_E2E_OWNER_EMAIL,password:process.env.PLB_E2E_OWNER_PASSWORD},
  {role:"admin",email:process.env.PLB_E2E_ADMIN_EMAIL,password:process.env.PLB_E2E_ADMIN_PASSWORD},
  {role:"seller",email:process.env.PLB_E2E_SELLER_EMAIL,password:process.env.PLB_E2E_SELLER_PASSWORD}
 ];
 for(const account of accounts){
  expect(account.email).toBeTruthy();expect(account.password).toBeTruthy();
  const context=await browser.newContext();const page=await context.newPage();
  await page.goto("/database/login");await page.getByLabel("Correo").fill(account.email!);await page.getByLabel("Contraseña").fill(account.password!);await page.getByRole("button",{name:"Iniciar sesión"}).click();
  await expect(page).toHaveURL(/\/database$/);
  for(const route of exportRoutes){
   const response=await page.request.get(route);
   if(account.role==="seller")expect(response.status(),route).toBe(403);
   else if(route.includes("supplier-insights"))expect([200,404],route).toContain(response.status());
   else expect(response.status(),route).toBe(200);
  }
  if(account.role==="seller"){
   await page.goto("/database/expenses");await expect(page).toHaveURL(/\/database\/sales$/);
   await page.goto("/database/catalog");await expect(page.getByText(/Costo promedio|Costo unitario/)).toHaveCount(0);
   expect((await page.request.get("/database/planning/export?kind=goals&month=2099-03")).status()).toBe(403);
   expect((await page.request.get("/database/reports/export?module=expenses")).status()).toBe(403);
   await page.goto("/database/reports");await expect(page.getByText("No tienes permiso para consultar reportes financieros.")).toBeVisible();await expect(page.getByText("Ventas netas",{exact:true})).toHaveCount(0);
   const token=await page.evaluate(()=>{const cookies=document.cookie.split(";").map(x=>x.trim()).filter(x=>x.includes("auth-token"));if(!cookies.length)return "";const groups=new Map<string,string[]>();for(const item of cookies){const i=item.indexOf("=");const name=item.slice(0,i),value=item.slice(i+1),base=name.replace(/\.\d+$/,"");groups.set(base,[...(groups.get(base)||[]),value])}for(const chunks of groups.values()){try{const joined=chunks.join("");const decoded=joined.startsWith("base64-")?atob(joined.slice(7)):decodeURIComponent(joined);const session=JSON.parse(decoded);if(session.access_token)return session.access_token}catch{}}return ""});
   const response=await page.request.get(process.env.NEXT_PUBLIC_SUPABASE_URL+"/rest/v1/service_cost_settings?select=service_id,unit_cost",{headers:{apikey:process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,Authorization:"Bearer "+token}});
   expect(response.status(),"PostgREST debe responder al vendedor con RLS aplicada (sin error de autenticación).").toBe(200);expect(await response.json()).toEqual([]);
  }else{
   await page.goto("/database/expenses");await expect(page.getByRole("heading",{name:"Gastos operativos"})).toBeVisible();
   await page.goto("/database/users");
   if(account.role==="owner")await expect(page.getByRole("heading",{name:"Usuarios y cuentas"})).toBeVisible();
   else await expect(page).toHaveURL(/\/database$/);
  }
  await context.close();
 }
});


test("owner reviews database financial report, paginated history and printable immutable cut @supabase",async({page})=>{
 const email=process.env.PLB_E2E_OWNER_EMAIL,password=process.env.PLB_E2E_OWNER_PASSWORD;
 expect(email).toBeTruthy();expect(password).toBeTruthy();
 await page.goto("/database/login");
 await page.getByLabel("Correo").fill(email!);await page.getByLabel("Contraseña").fill(password!);
 await page.getByRole("button",{name:"Iniciar sesión"}).click();
 await expect(page).toHaveURL(/\/database$/);
 await page.goto("/database/analytics?grain=day&kind=merchandise&payment=transfer");
 const csvLink=page.getByRole("link",{name:"Descargar indicadores CSV"});
 await expect(csvLink).toBeVisible();
 const csvHref=(await csvLink.getAttribute("href"))??"";
 expect(csvHref).toContain("/database/analytics/export?");
 expect(csvHref).toContain("kind=merchandise");
 expect(csvHref).toContain("payment=transfer");
 const downloadPromise=page.waitForEvent("download");
 await csvLink.click();
 const download=await downloadPromise;
 expect(download.suggestedFilename()).toBe("indicadores-comerciales.csv");
 const stream=await download.createReadStream();
 const chunks:Buffer[]=[];
 for await(const chunk of stream) chunks.push(Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk));
 const csv=Buffer.concat(chunks).toString("utf8");
 expect(csv).toContain('"merchandise","transfer"');
 expect(csv).toContain('"Ventas netas"');
 await page.goto("/database/reports");
 await expect(page.getByRole("heading",{name:"Reportes financieros"})).toBeVisible();
 await expect(page.getByText("Ventas netas",{exact:true})).toBeVisible();
 await expect(page.getByText(/Resultados reales del periodo consultado/)).toBeVisible();
 await expect(page.getByRole("heading",{name:"Ingresos netos por mercancía"})).toBeVisible();
 await expect(page.getByRole("heading",{name:"Ingresos netos por servicios"})).toBeVisible();
 const lowStock=page.getByRole("article").filter({has:page.getByRole("heading",{name:"Stock bajo",exact:true})});
 await expect(lowStock).toContainText(/Productos activos/);
 await expect(lowStock).not.toContainText("No disponible");
 await expect(page.getByRole("heading",{name:"Flujo neto por método de pago"})).toBeVisible();
 await page.goto("/database/inventory-intelligence");
 await expect(page.getByRole("heading",{name:"Inteligencia de inventario"})).toBeVisible();
 await expect(page.getByRole("columnheader",{name:"Cobertura (días)"})).toBeVisible();
 await expect(page.getByRole("columnheader",{name:"ABC",exact:true})).toBeVisible();
 await expect(page.getByRole("columnheader",{name:"Reposición proyectada"})).toBeVisible();
 await page.getByLabel("Criterio ABC").selectOption("profit");
 await page.getByRole("button",{name:"Aplicar",exact:true}).click();
 await expect(page).toHaveURL(/metric=profit/);
 await expect(page.getByRole("columnheader",{name:"Utilidad bruta",exact:true})).toBeVisible();
 const abcHref=await page.getByRole("link",{name:"Descargar ABC, Pareto y valuación CSV"}).getAttribute("href");
 expect(abcHref).toContain("metric=profit");
 const abcExport=await page.request.get(abcHref!);
 expect(abcExport.status()).toBe(200);
 expect(abcExport.headers()["content-disposition"]).toContain("inventario-abc.csv");
 expect(await abcExport.text()).toContain('"pareto_pct"');
 const ledgerExport=await page.request.get("/database/reports/export?module=expenses&category=CI%20Bulk%20Movements&q=REMOTE-FILTER-HIT-0305");
 expect(ledgerExport.status()).toBe(200);
 expect(ledgerExport.headers()["content-disposition"]).toContain("expenses.csv");
 expect(await ledgerExport.text()).toContain("REMOTE-FILTER-HIT-0305");
 const completeExport=await page.request.get("/database/reports/export?module=expenses&category=CI%20Bulk%20Movements");
 expect(completeExport.status()).toBe(200);
 const lines=(await completeExport.text()).trim().split(/\r?\n/).slice(1);
 const ids=lines.map(line=>line.match(/^"([0-9a-f-]+)"/i)?.[1]);
 expect(lines).toHaveLength(1051);
 expect(ids.every(Boolean)).toBeTruthy();
 expect(new Set(ids).size).toBe(1051);
 await page.goto("/database/expenses?category=CI%20Bulk%20Movements&q=REMOTE-FILTER-HIT-0305");
 const bulkRow=page.locator("tr").filter({hasText:"REMOTE-FILTER-HIT-0305"});await expect(bulkRow).toBeVisible();
 await expect(page.getByRole("navigation",{name:"Paginación de historial"})).toContainText("Mostrando 1–1 de 1");
 await page.goto("/database/expenses");
 await expect(page.getByRole("navigation",{name:"Paginación de historial"})).toBeVisible();
 await page.goto("/database/cash");
 await expect(page.getByRole("heading",{name:"Caja y cortes"})).toBeVisible();
 await expect(page.getByText(/Comprobante de corte/).first()).toBeVisible();
 const printButton=page.getByRole("button",{name:"Imprimir corte"}).first();
 await page.evaluate(()=>{window.print=()=>{}});
 await printButton.click();
 await page.emulateMedia({media:"print"});
 await expect(page.locator(".print-target .cash-snapshot")).toBeVisible();
 const screenOnly=page.locator(".print-target .screen-only");
 expect(await screenOnly.count()).toBeGreaterThan(0);
 for(const element of await screenOnly.all())await expect(element).toBeHidden();
});

test("administrator records finance, closes cash, and preserves correction history after cut @supabase",async({page})=>{
 const email=process.env.PLB_E2E_ADMIN_EMAIL,password=process.env.PLB_E2E_ADMIN_PASSWORD;
 expect(email).toBeTruthy();expect(password).toBeTruthy();
 await page.goto("/database/login");await page.getByLabel("Correo").fill(email!);await page.getByLabel("Contraseña").fill(password!);await page.getByRole("button",{name:"Iniciar sesión"}).click();await expect(page).toHaveURL(/\/database$/);
 const today=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Mexico_City"}).format(new Date());
 await page.goto("/database/income");await expect(page.getByRole("heading",{name:"Ingresos netos por categoría"})).toBeVisible();
 const otherIncome=page.locator("form").filter({has:page.getByRole("heading",{name:"Registrar otro ingreso"})});
 await otherIncome.getByLabel("Categoría").fill("Venta de material reciclable");await otherIncome.getByLabel("Importe MXN").fill("12.50");await otherIncome.getByLabel("Concepto").fill("Ingreso adicional de prueba");await otherIncome.getByLabel("Método de pago").selectOption("transfer");await otherIncome.getByRole("button",{name:"Guardar movimiento"}).click();await expect(otherIncome.getByRole("status")).toContainText("guardado y auditado");
 await page.goto("/database/expenses");
 const expense=page.locator("form").filter({has:page.getByRole("heading",{name:"Registrar gasto"})});
 await expense.getByLabel("Categoría").fill("CI E2E Servicios");await expense.getByLabel("Importe MXN").fill("8.00");await expense.getByLabel("Concepto").fill("Gasto que será corregido después del corte");await expense.getByLabel("Método de pago").selectOption("transfer");await expense.getByLabel("Referencia").fill("CI-E2E-CORRECT");await expense.getByRole("button",{name:"Guardar movimiento"}).click();await expect(expense.getByRole("status")).toContainText("guardado y auditado");
 await page.goto("/database/investments");
 const equipment=page.locator("form").filter({has:page.getByRole("heading",{name:"Registrar inversión en equipo"})});
 await equipment.getByLabel("Categoría").fill("Equipamiento general");await equipment.getByLabel("Importe MXN").fill("20.00");await equipment.getByLabel("Concepto").fill("Inversión administrativa E2E");await equipment.getByLabel("Método de pago").selectOption("transfer");await equipment.getByRole("button",{name:"Guardar movimiento"}).click();await expect(equipment.getByRole("status")).toContainText("guardado y auditado");
 await page.goto("/database/capital");
 for(const heading of ["Registrar aportación","Registrar retiro personal"]){const form=page.locator("form").filter({has:page.getByRole("heading",{name:heading})});await form.getByLabel("Categoría").fill(heading.includes("aportación")?"Aportación del propietario":"Retiro personal");await form.getByLabel("Importe MXN").fill("5.00");await form.getByLabel("Concepto").fill("Movimiento ficticio "+heading);await form.getByLabel("Método de pago").selectOption("transfer");await form.getByRole("button",{name:"Guardar movimiento"}).click();await expect(form.getByRole("status")).toContainText("guardado y auditado");}
 await page.goto("/database");
 const cash=page.locator("section").filter({has:page.getByRole("heading",{name:"Caja de esta sesión"})});
 await cash.getByLabel("Fondo inicial MXN").fill("0");await cash.getByRole("button",{name:"Abrir caja"}).click();await expect(cash.getByText("Caja abierta en Supabase.",{exact:true})).toBeVisible();
 await cash.getByLabel("Efectivo contado").fill("0");await cash.getByRole("button",{name:"Cerrar caja"}).click();await expect(cash.getByText("Corte guardado. El snapshot de caja queda cerrado.",{exact:true})).toBeVisible();
 await page.goto("/database/cash");const historical=page.locator("article[data-cash-session]").filter({hasText:"Comprobante de corte"}).first();await expect(historical.getByText(/Efectivo esperado/)).toBeVisible();
 await page.goto("/database/expenses?q=CI-E2E-CORRECT");const row=page.locator("tr").filter({hasText:"Gasto que será corregido después del corte"});await expect(row).toBeVisible();
 await row.getByText("Corregir",{exact:true}).click();const correction=row.locator("details form");await correction.getByLabel("Importe").fill("9.00");await correction.getByLabel("Motivo").fill("Ajuste documental posterior al corte");await correction.getByRole("button",{name:"Guardar corrección"}).click();
 await expect.poll(async()=>row.innerText()).toContain("$9.00");
 const historyButton=row.getByRole("button",{name:"Ver historial"});await expect(historyButton).toBeVisible();await historyButton.click();const expandedHistory=row.getByRole("button",{name:"Ocultar historial"});await expect(expandedHistory).toHaveAttribute("aria-expanded","true");await expect(row.getByText(/Original: 8.00 MXN/)).toBeVisible();await expect(row.getByText(/Corregido: 9.00 MXN/)).toBeVisible();
 await page.goto("/database/cash");await expect(page.locator("article[data-cash-session]").filter({hasText:"Comprobante de corte"}).first()).toBeVisible();
 expect(today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
});

test("owner creates account and issues an audited recovery link @supabase",async({page})=>{
 const email=process.env.PLB_E2E_OWNER_EMAIL,password=process.env.PLB_E2E_OWNER_PASSWORD;
 expect(email).toBeTruthy();expect(password).toBeTruthy();
 await page.goto("/database/login");await page.getByLabel("Correo").fill(email!);await page.getByLabel("Contraseña").fill(password!);await page.getByRole("button",{name:"Iniciar sesión"}).click();await expect(page).toHaveURL(/\/database$/);
 await page.goto("/database/users");await expect(page.getByRole("heading",{name:"Usuarios y cuentas"})).toBeVisible();
 const userEmail="plb-ui-"+crypto.randomUUID()+"@example.test";
 const form=page.locator("form").filter({has:page.getByRole("heading",{name:"Alta administrativa"})});
 await form.getByLabel("Nombre").fill("Colaborador E2E");await form.getByLabel("Correo").fill(userEmail);await form.getByLabel("Rol").selectOption("seller");await form.getByRole("button",{name:"Crear cuenta e invitar"}).click();await expect(form.getByRole("status")).toContainText(/Cuenta creada y auditada/);
 await page.reload();const row=page.locator("tr").filter({hasText:userEmail});await expect(row).toBeVisible();await row.getByRole("button",{name:"Restablecer acceso"}).click();await expect(page.getByRole("status").filter({hasText:/Enlace de recuperación temporal/})).toBeVisible();
 await page.getByRole("button",{name:"Desactivar"}).last().click();
});

test("owner saves successive monthly goals and sees the audit trail @supabase",async({page})=>{
 const email=process.env.PLB_E2E_OWNER_EMAIL,password=process.env.PLB_E2E_OWNER_PASSWORD;
 expect(email).toBeTruthy();expect(password).toBeTruthy();
 await page.goto("/database/login");
 await page.getByLabel("Correo").fill(email!);await page.getByLabel("Contraseña").fill(password!);
 await page.getByRole("button",{name:"Iniciar sesión"}).click();await expect(page).toHaveURL(/\/database$/);
 await page.goto("/database/planning?month=2099-03");
 for (const [sales,reason] of [["1000","Meta E2E inicial"],["1200","Meta E2E revisada"]]) {
  await page.getByLabel("Meta de ventas MXN").fill(sales);
  await page.getByLabel("Meta de utilidad MXN").fill("100");
  await page.getByLabel("Meta de margen %").fill("10");
  await page.getByLabel("Motivo del cambio").fill(reason);
  await page.getByRole("button",{name:"Guardar metas del mes"}).click();
  await expect(page.getByRole("status").filter({hasText:"Metas guardadas."})).toBeVisible();
  await expect(page.getByText(reason,{exact:false})).toBeVisible();
 }
 await expect(page.getByText("Meta E2E inicial",{exact:false})).toBeVisible();
 await expect(page.getByRole("row").filter({hasText:"Ventas netas"})).toContainText("1,200.00");
 const response=await page.request.get("/database/planning/export?kind=goals&month=2099-03");
 expect(response.status()).toBe(200);
 expect(response.headers()["content-disposition"]).toContain("metas-2099-03.csv");
 const csv=await response.text();
 expect(csv).toContain("1200");
 expect(csv).toContain("Meta E2E inicial");
 expect(csv).toContain("Meta E2E revisada");
});

test("analytics viewport, theme and print evidence @supabase",async({page},testInfo)=>{
 test.setTimeout(180_000);
 await page.goto("/database/login");
 await page.getByLabel("Correo").fill(process.env.PLB_E2E_OWNER_EMAIL!);
 await page.getByLabel("Contraseña").fill(process.env.PLB_E2E_OWNER_PASSWORD!);
 await page.getByRole("button",{name:"Iniciar sesión"}).click();
 await expect(page).toHaveURL(/\/database$/);
 const panels=[
  ["reports","Reportes financieros"],["analytics","Analítica comercial"],
  ["inventory-intelligence","Inteligencia de inventario"],["planning","Planeación financiera"],
  ["reports/supplier-insights","Insights de costos de proveedores"],["reports/downloads","Exportaciones administrativas"],
 ] as const;
 const views=[["desktop",1440,900],["tablet",820,1180],["mobile",390,844]] as const;
 for(const [name,width,height] of views) {
  await page.setViewportSize({width,height});
  for(const [path,heading] of panels) {
   await page.goto("/database/"+path);
   await page.addStyleTag({content:"nextjs-portal{display:none!important}"});
   await expect(page.getByRole("heading",{name:heading,exact:true})).toBeVisible();
   for(const mode of ["light","dark"]){
    await page.evaluate(theme=>document.documentElement.dataset.theme=theme,mode);
    if(path==="inventory-intelligence"&&name==="mobile"){
     const table=page.getByRole("table").first();
     const canScroll=await table.evaluate(node=>{
      const region=node.parentElement!;
      region.scrollLeft=120;
      const moved=region.scrollLeft>0;
      region.scrollLeft=0;
      return moved;
     });
     expect(canScroll,"La tabla debe desplazarse sin comprimir sus columnas").toBe(true);
    }
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
    expect.soft(overflow,path+" "+name+" "+mode).toBeLessThanOrEqual(1);
    await page.screenshot({path:testInfo.outputPath(path.replaceAll("/","-")+"-"+name+"-"+mode+".png"),fullPage:true,animations:"disabled"});
   }
  }
 }
 await page.setViewportSize({width:1024,height:768});
 await page.emulateMedia({media:"print"});
 for(const [path,heading] of panels) {
  await page.goto("/database/"+path);
  await page.addStyleTag({content:"nextjs-portal{display:none!important}"});
  await expect(page.getByRole("heading",{name:heading,exact:true})).toBeVisible();
  await expect(page.locator(".database-workspace > header")).toBeHidden();
  await page.pdf({path:testInfo.outputPath(path.replaceAll("/","-")+"-print.pdf"),format:"A4",landscape:true});
 }
});

test("an inactive browser account loses export access with its existing session @supabase",async({browser})=>{
 test.setTimeout(60_000);
 const owner=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,{
  auth:{persistSession:false,autoRefreshToken:false},
 });
 const ownerLogin=await owner.auth.signInWithPassword({email:process.env.PLB_E2E_OWNER_EMAIL!,password:process.env.PLB_E2E_OWNER_PASSWORD!});
 expect(ownerLogin.error).toBeNull();
 const target=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,{
  auth:{persistSession:false,autoRefreshToken:false},
 });
 const email=process.env.PLB_E2E_INACTIVE_EMAIL!,password=process.env.PLB_E2E_INACTIVE_PASSWORD!;
 const targetLogin=await target.auth.signInWithPassword({email,password});
 expect(targetLogin.error).toBeNull();
 const context=await browser.newContext();
 const page=await context.newPage();
 await page.goto("/database/login");
 await page.getByLabel("Correo").fill(email);
 await page.getByLabel("Contraseña").fill(password);
 await page.getByRole("button",{name:"Iniciar sesión"}).click();
 await expect(page).toHaveURL(/\/database$/);
 const routes=phase533ExportRoutes();
 expect((await page.request.get(routes[0])).status()).toBe(200);
 const blocked=await owner.rpc("rpc_set_profile_active",{
  p_profile_id:targetLogin.data.user!.id,p_is_active:false,p_idempotency_key:crypto.randomUUID()
 });
 expect(blocked.error).toBeNull();
 for(const route of routes){
  const response=await page.request.get(route,{maxRedirects:0});
  expect([302,303,307,308,401,403],route).toContain(response.status());
  expect(response.headers()["content-type"]??"",route).not.toContain("text/csv");
 }
 const fresh=await browser.newContext();
 const freshPage=await fresh.newPage();
 await freshPage.goto("/database/login");
 await freshPage.getByLabel("Correo").fill(email);
 await freshPage.getByLabel("Contraseña").fill(password);
 await freshPage.getByRole("button",{name:"Iniciar sesión"}).click();
 await expect(freshPage).toHaveURL(/\/database\/login\?reason=(role|profile)/);
 for(const route of routes){
  const response=await freshPage.request.get(route,{maxRedirects:0});
  expect([302,303,307,308,401,403],route).toContain(response.status());
  expect(response.headers()["content-type"]??"",route).not.toContain("text/csv");
 }
 await fresh.close();
 await context.close();
});

test("analytical CSV families preserve filters, amounts and controlled errors @supabase",async({page})=>{
 test.setTimeout(90_000);
 await page.goto("/database/login");
 await page.getByLabel("Correo").fill(process.env.PLB_E2E_OWNER_EMAIL!);
 await page.getByLabel("Contraseña").fill(process.env.PLB_E2E_OWNER_PASSWORD!);
 await page.getByRole("button",{name:"Iniciar sesión"}).click();
 await expect(page).toHaveURL(/\/database$/);
 const day=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Mexico_City"}).format(new Date());
 const previousMonth=new Date(Date.parse(day.slice(0,7)+"-01T00:00:00Z")-86400000).toISOString().slice(0,7);
 // Test setup can complete before local midnight and the browser can run after it.
 const yesterday=new Date(Date.parse(day+"T00:00:00Z")-86400000).toISOString().slice(0,10);
 const dates="from="+yesterday+"&to="+day;
 const base="/database";
 async function csv(path:string){
  const response=await page.request.get(base+path);
  expect(response.status(),path).toBe(200);
  expect(response.headers()["content-type"],path).toContain("text/csv");
  expect(response.headers()["cache-control"],path).toContain("no-store");
  const data=(await response.text()).replace(/^\uFEFF/,"");
  const [header,...records]=data.split("\r\n");
  expect(records.length,path).toBeGreaterThan(0);
  expect(new Set(records).size,path).toBe(records.length);
  return {header,records,data};
 }
 const filtered=await csv("/reports/export?module=inventory&q=CI-ACCEPT-EXPORT");
 expect(filtered.records).toHaveLength(1);
 expect(filtered.records[0]).toContain('"\'=2+2"');
 const id=filtered.records[0].match(/^"([0-9a-f-]{36})"/)?.[1];
 expect(id).toBeTruthy();
 const history=await csv("/inventory-intelligence/export?kind=movements&product="+id+"&"+dates);
 expect(history.records).toHaveLength(2);
 const valuation=await csv("/inventory-intelligence/export?kind=history&product="+id+"&"+dates);
 expect(valuation.records).toHaveLength(2);
 expect(valuation.header).toContain('"value"');
 const inventoryFindings=await page.request.get(base+"/inventory-intelligence/export?kind=insights&"+dates);
 expect([200,404]).toContain(inventoryFindings.status());
 if(inventoryFindings.ok())expect(await inventoryFindings.text()).toContain('"fuente"');
 const abc=await csv("/inventory-intelligence/export?kind=abc&metric=profit&"+dates);
 expect(abc.header).toContain('"pareto_pct"');
 expect(abc.records.some(row=>row.includes("CI-ACCEPT-EXPORT"))).toBe(true);
 const supplier=await csv("/reports/supplier-insights/export?"+dates);
 expect(supplier.header).toContain('"impacto_mxn"');
 expect(supplier.records.filter(row=>row.includes("CI-ACCEPT-EXPORT"))).toHaveLength(1);
 expect(supplier.records.find(row=>row.includes("CI-ACCEPT-EXPORT"))).toMatch(/,2(?:\.0+)?,4(?:\.0+)?,100(?:\.0+)?,2(?:\.0+)?,/);
 const projection=await csv("/planning/export?kind=projection&month=2099-05&sales=100&variable=40&fixed=20&target=10&goalSales=100");
 expect(projection.records).toHaveLength(3);
 expect(projection.records.some(row=>row.includes('"Base",100.00,60.00,40.00'))).toBe(true);
 const goals=await csv("/planning/export?kind=goals&month=2099-05");
 expect(goals.records).toHaveLength(1);
 expect(goals.records[0]).toContain(",2000,");
 const goalInsights=await csv("/planning/export?kind=goal-insights&month="+previousMonth);
 expect(goalInsights.data).toContain("Ventas netas");
 const flow=await csv("/reports/flow-export?grain=day&"+dates);
 for(const row of flow.records){
  const cells=row.split(",");
  expect(Number(cells[2])-Number(cells[3])).toBeCloseTo(Number(cells[4]),2);
 }
 for(const exportModule of ["indicators","series","rankings","services","categories","products"]){
  const out=await csv("/analytics/export?module="+exportModule+"&"+dates);
  expect(out.data).toContain(day);
 }
 for(const exportModule of ["purchases","sales","income","expenses","investments","capital","cash","purchase-lines","sale-lines","refund-lines","cancellations"]){
  const out=await csv("/reports/export?module="+exportModule+"&"+dates);
  expect(out.header).toContain('"id"');
 }
 const totals=await csv("/reports/summary-export?kind=summary&"+dates);
 const incomes=await csv("/reports/summary-export?kind=income&"+dates);
 expect(totals.data).toContain("Ventas netas");
 expect(incomes.header).toContain("neto");
 for(const kind of ["insights","cash-insights"]){
  const response=await page.request.get(base+"/reports/summary-export?kind="+kind+"&"+dates);
  expect([200,404],kind).toContain(response.status());
  if(response.ok())expect(await response.text()).toContain('"impacto_mxn"');
 }
 const bulk=await page.request.get(base+"/reports/export?module=expenses&category=CI%20Bulk%20Movements");
 expect(bulk.status()).toBe(200);
 const bulkBytes=(await bulk.body()).byteLength;
 expect(bulkBytes).toBeLessThan(1024*1024);
 console.log("Fixture CSV de 1051 gastos: "+bulkBytes+" bytes (regresión del fixture, no tope en producción).");
 for(const [path,status] of [
  ["/analytics/export?module=unknown&"+dates,400],
  ["/reports/export?module=expenses&from=1900-01-01&to=1900-01-01",404],
  ["/reports/flow-export?grain=unknown&"+dates,400],
  ["/reports/summary-export?kind=unknown&"+dates,400],
  ["/reports/supplier-insights/export?from=invalid",400],
  ["/inventory-intelligence/export?kind=movements&"+dates,400],
  ["/planning/export?kind=projection&month=2099-05",400],
 ] as const){
  const result=await page.request.get(base+path);
  expect(result.status(),path).toBe(status);
  expect(result.headers()["content-type"]??"",path).not.toContain("text/csv");
 }
});
