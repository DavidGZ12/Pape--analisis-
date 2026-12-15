import {expect,test,type Page} from "@playwright/test";

async function login(page:Page,role:string) {
  await page.goto("/database/login");
  await page.getByLabel("Correo").fill(process.env["PLB_E2E_"+role+"_EMAIL"]!);
  await page.getByLabel("Contraseña").fill(process.env["PLB_E2E_"+role+"_PASSWORD"]!);
  await page.getByRole("button",{name:"Iniciar sesión"}).click();
  await expect(page).toHaveURL(/\/database$/);
}

test("committed sale with a lost response stays bound to its actor and receipt @supabase",async({page})=>{
  test.setTimeout(100000);
  await login(page,"RECOVERY");
  await page.getByLabel(/Fondo inicial MXN/).fill("0");
  await page.getByRole("button",{name:"Abrir caja"}).click();
  await expect(page.getByText("Caja abierta en Supabase.",{exact:true})).toBeVisible();
  await page.goto("/database/sales");
  await page.getByRole("searchbox",{name:"Buscar productos para vender"}).fill("POS042-1053");
  const amount=page.getByLabel("Cantidad ZZ Ficticio POS 1053");
  await amount.fill("1");
  let status=0;
  await page.route("**/database/sales",async route=>{
    if(route.request().method()!=="POST"){await route.continue();return;}
    status=(await route.fetch()).status();
    await route.abort("connectionreset");
  },{times:1});
  await page.getByRole("button",{name:"Confirmar venta"}).click();
  await expect(page.getByText(/No se recibió confirmación/)).toBeVisible();
  expect(status).toBe(200);
  await expect(amount).toBeDisabled();
  const pending=page.getByRole("region",{name:"Recuperación de venta",exact:true});
  const key=(await pending.getByText(/Clave de operación/).innerText()).split(" ").at(-1)!;
  const actor=await page.evaluate(k=>{
    const name=Object.keys(sessionStorage).find(n=>sessionStorage.getItem(n)?.includes(k));
    return name?.split(".").at(-2);
  },key);
  expect(actor).toMatch(/^[0-9a-f-]{36}$/);
  await page.reload();
  await expect(pending).toBeVisible();
  await expect(page.getByRole("combobox",{name:/Método de pago/}).first()).toBeDisabled();
  await page.getByRole("button",{name:"Cerrar sesión"}).click();
  await expect(page).toHaveURL(/login/);
  await login(page,"ADMIN");
  await page.goto("/database/sales");
  await expect(pending).toHaveCount(0);
  expect((await page.request.post("/database/operations/receipt",{
    data:{actor,operation:"rpc_create_sale",key,retire:false},
  })).status()).toBe(403);
  await page.goto("/database/catalog");
  const catalogResponse3=page.waitForResponse(response=>response.url().includes("/database/catalog/results?")&&response.url().includes("query=POS042-1053"));
  await page.getByRole("searchbox",{name:"Buscar productos",exact:true}).fill("POS042-1053");
  expect((await catalogResponse3).ok()).toBe(true);
  const catalogItem=page.getByRole("article").filter({hasText:"POS042-1053"});
  await catalogItem.getByLabel("Nuevo precio MXN").fill("13");
  await catalogItem.getByRole("button",{name:"Cambiar precio"}).click();
  await expect(catalogItem.getByText("$13.00",{exact:true})).toBeVisible();
  await catalogItem.getByLabel("Cantidad de ajuste").fill("1");
  await catalogItem.getByLabel(/Motivo del movimiento/).fill("Stock posterior al cobro de prueba");
  await catalogItem.getByRole("button",{name:"Registrar movimiento"}).click();
  await expect(page.getByText(/Stock posterior al cobro de prueba/)).toBeVisible();
  await page.getByRole("button",{name:"Cerrar sesión"}).click();
  await expect(page).toHaveURL(/login/);
  await login(page,"RECOVERY");
  await page.goto("/database/sales");
  await pending.getByRole("button",{name:"Consultar estado"}).click();
  await expect(page.getByText(/Operación confirmada en Supabase/)).toBeVisible();
  await expect(pending).toHaveCount(0);
  const ticket=page.getByRole("article").filter({hasText:"POS042-1053"});
  await expect(ticket).toHaveCount(1);
  await expect(ticket.getByText("$10.00",{exact:true}).first()).toBeVisible();
  await page.getByRole("searchbox",{name:"Buscar productos para vender"}).fill("POS042-1053");
  await expect(page.getByText(/POS042-1053 · stock 2/)).toBeVisible();
  await page.goto("/database");
  await page.getByLabel("Efectivo contado",{exact:true}).fill("10");
  await page.getByRole("button",{name:"Cerrar caja",exact:true}).click();
  await expect(page.getByText(/Corte guardado/)).toBeVisible();
});

test("administration edits, adjusts and purchases a product beyond the API cap @supabase",async({page})=>{
  test.setTimeout(90000);
  await login(page,"RECOVERY");
  await page.goto("/database/catalog");
  const catalogResponse4=page.waitForResponse(response=>response.url().includes("/database/catalog/results?")&&response.url().includes("query=POS042-1054"));
  await page.getByRole("searchbox",{name:"Buscar productos",exact:true}).fill("POS042-1054");
  expect((await catalogResponse4).ok()).toBe(true);
  const item=page.getByRole("article").filter({hasText:"POS042-1054"});
  await expect(item).toHaveCount(1);
  await expect(item.getByText(/Costo promedio/)).toBeVisible();
  await item.getByLabel("Editar ficha").fill("ZZ Ficticio POS 1054 editado");
  await item.getByRole("button",{name:"Guardar ficha"}).click();
  await expect(item.getByText("ZZ Ficticio POS 1054 editado",{exact:true})).toBeVisible();
  await item.getByLabel("Cantidad de ajuste").fill("1");
  await item.getByLabel(/Motivo del movimiento/).fill("Ajuste ficticio CI 534");
  await item.getByRole("button",{name:"Registrar movimiento"}).click();
  await expect(page.getByText(/Ajuste ficticio CI 534/)).toBeVisible();
  await page.goto("/database/purchases");
  await page.getByRole("searchbox",{name:"Buscar por nombre o SKU"}).fill("POS042-1054");
  await page.getByLabel("Producto").selectOption({label:"ZZ Ficticio POS 1054 editado · POS042-1054"});
  await page.getByLabel("Proveedor").selectOption({label:"Proveedor ficticio CI"});
  await page.getByLabel("Costo por presentación MXN").fill("4");
  await page.getByRole("button",{name:"Confirmar compra"}).click();
  await expect(page.getByText(/Compra recibida y existencias/)).toBeVisible();
});
