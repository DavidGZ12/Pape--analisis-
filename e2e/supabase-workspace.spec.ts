import { expect, test } from "@playwright/test";

test("Supabase browser purchase, sale, cancellation and stock sync @supabase", async ({ page }) => {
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
  await page.getByRole("button", { name: "Confirmar venta" }).click();
  await expect(page.getByText(/Venta confirmada en Supabase/)).toBeVisible();

  await page.getByLabel("Motivo de cancelación").fill("Prueba de cancelación ficticia");
  await page.getByRole("button", { name: "Cancelar y reembolsar" }).click();
  await expect(page.getByText(/Venta cancelada y auditada/)).toBeVisible();

  await page.goto("/database/sales");
  await page.getByLabel("Servicio").selectOption({ label: "Fotocopia demo · SERVICE-COPY" });
  await page.getByLabel("Cantidad", { exact: true }).fill("2");
  await page.getByRole("button", { name: "Cobrar servicio" }).click();
  await expect(page.getByText(/Servicio cobrado en Supabase/)).toBeVisible();
  await page.getByLabel("Cantidad", { exact: true }).last().fill("1");
  await page.getByLabel("Motivo", { exact: true }).fill("Devolución parcial de prueba");
  await page.getByRole("button", { name: "Devolver servicio" }).click();
  await expect(page.getByText(/Devolución parcial de servicio registrada sin movimiento de stock/)).toBeVisible();

  await page.goto("/database/catalog");
  await expect(page.getByText(/2 disponibles/)).toBeVisible();
});

test("owner, administrator and seller routes and cost isolation @supabase",async({browser})=>{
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
  if(account.role==="seller"){
   await page.goto("/database/expenses");await expect(page).toHaveURL(/\/database\/sales$/);
   await page.goto("/database/catalog");await expect(page.getByText(/Costo promedio|Costo unitario/)).toHaveCount(0);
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
 await page.goto("/database/reports");
 await expect(page.getByRole("heading",{name:"Reportes financieros"})).toBeVisible();
 await expect(page.getByText("Ventas netas",{exact:true})).toBeVisible();
 await expect(page.getByText(/Resultados reales del periodo consultado/)).toBeVisible();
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
