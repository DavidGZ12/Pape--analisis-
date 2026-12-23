import {expect,test} from "@playwright/test";

test("authenticated writes with independent data per engine @supabase @compat",async({page},info)=>{
  test.setTimeout(120000);
  page.setDefaultTimeout(15000);
  const engine=info.project.name;
  const env="PLB_E2E_"+engine.toUpperCase();
  const label="AA Compatibilidad "+engine;
  const serviceSku="SERV534-"+engine.toUpperCase();
  await page.goto("/database/login");
  await page.getByLabel("Correo").fill(process.env[env+"_EMAIL"]!);
  await page.getByLabel("Contraseña").fill(process.env[env+"_PASSWORD"]!);
  await page.getByRole("button",{name:"Iniciar sesión"}).click();
  await expect(page).toHaveURL(/\/database$/);
  await page.getByLabel(/Fondo inicial MXN/).fill("0");
  await page.getByRole("button",{name:"Abrir caja"}).click();
  await expect(page.getByText("Caja abierta en Supabase.",{exact:true})).toBeVisible();

  await page.goto("/database/purchases");
  await page.getByLabel("Proveedor").selectOption({label:"Proveedor ficticio CI"});
  await page.getByLabel("Producto").selectOption({label:label+" · WRITE534-"+engine});
  await page.getByLabel("Presentación",{exact:true}).fill("Pieza");
  await page.getByLabel("Unidades por presentación").fill("1");
  await page.getByLabel("Cantidad de paquetes").fill("2");
  await page.getByLabel("Costo por presentación MXN").fill("5");
  const purchaseButton=page.getByRole("button",{name:"Confirmar compra"});
  await expect(purchaseButton).toBeEnabled();
  const invalid=await purchaseButton.evaluate(button=>{
    const form=(button as HTMLButtonElement).form;
    return form?Array.from(form.querySelectorAll<HTMLInputElement>(":invalid"))
      .map(input=>({name:input.name,message:input.validationMessage})):["Formulario ausente"];
  });
  expect(invalid,"Campos inválidos antes de confirmar compra").toEqual([]);
  await purchaseButton.click();
  const purchaseSuccess=page.getByText(/Compra recibida y existencias/);
  await expect.poll(async()=>{
    if(await purchaseSuccess.isVisible().catch(()=>false))return "success";
    const messages=(await page.getByRole("alert").allTextContents()).map(text=>text.trim()).filter(Boolean);
    return messages.length?"error: "+messages.join(" | "):"pending";
  },{timeout:45000}).toBe("success");

  await page.goto("/database/services");
  const newService=page.locator("form").filter({hasText:"Agregar servicio"});
  await newService.getByLabel("Clave interna").fill(serviceSku);
  await page.getByPlaceholder("Impresión blanco y negro").fill("Servicio 534 "+engine);
  await page.getByPlaceholder("2.00").fill("2.00");
  await page.getByRole("button",{name:"Crear servicio"}).click();
  await expect(newService.getByRole("status")).toContainText("Servicio y costo directo actualizados.",{timeout:15000});

  await page.goto("/database/sales");
  await page.waitForLoadState("networkidle",{timeout:15000});
  await page.getByRole("searchbox",{name:"Buscar productos para vender"}).fill("WRITE534-"+engine);
  await page.getByLabel("Cantidad "+label,{exact:true}).fill("2");
  await page.getByRole("button",{name:"Confirmar venta"}).click();
  await expect(page.getByText(/Venta confirmada en Supabase/)).toBeVisible({timeout:15000});
  const sale=page.getByRole("article").filter({hasText:label});
  const reverse=sale.locator("form").filter({hasText:"Devolución de mercancía"});
  await reverse.getByLabel(new RegExp(label)).fill("1");
  await reverse.getByLabel("Motivo",{exact:true}).fill("Devolución parcial de prueba");
  await reverse.getByRole("button",{name:"Registrar devolución"}).click();
  await expect(sale.getByText(/devuelta 1 · disponible 1/)).toBeVisible({timeout:15000});
  await sale.getByLabel("Motivo de cancelación").fill("Reversa de saldo de prueba");
  await sale.getByRole("button",{name:"Cancelar y reembolsar"}).click();
  await expect(sale.getByText(/Venta cancelada y auditada/)).toBeVisible({timeout:15000});

  await page.getByRole("combobox",{name:/^Servicio/}).selectOption({label:"Servicio 534 "+engine+" · "+serviceSku});
  const servicePrice=page.getByText(/Precio unitario:/);
  const serviceCharge=page.getByRole("button",{name:"Cobrar servicio"});
  await expect(servicePrice).toBeVisible({timeout:15000});
  await expect(serviceCharge).toBeEnabled({timeout:15000});
  await serviceCharge.click();
  await expect(page.getByText(/Servicio cobrado en Supabase/)).toBeVisible({timeout:30000});
  await page.goto("/database");
  await page.getByLabel("Efectivo contado",{exact:true}).fill("2");
  await page.getByRole("button",{name:"Cerrar caja",exact:true}).click();
  await expect(page.getByRole("status").filter({hasText:/[Cc]orte|[Cc]aja cerrada/})).toBeVisible({timeout:15000});
});
