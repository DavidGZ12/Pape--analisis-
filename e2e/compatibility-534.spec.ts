import {expect,test} from "@playwright/test";

test("workspace compatibility and keyboard entry @supabase @compat",async({page},testInfo)=>{
  test.setTimeout(120000);
  await page.goto("/database/login");
  await page.getByLabel("Correo").fill(process.env.PLB_E2E_OWNER_EMAIL!);
  await page.getByLabel("Contraseña").fill(process.env.PLB_E2E_OWNER_PASSWORD!);
  await page.getByRole("button",{name:"Iniciar sesión"}).click();
  await expect(page).toHaveURL(/\/database$/);
  for(const [width,height] of [[1440,900],[820,1180],[390,844]]){
    await page.setViewportSize({width,height});
    for(const path of ["sales","catalog","purchases","cash","reports","analytics","planning","reports/downloads"]){
      await page.goto("/database/"+path);
      await expect(page.getByRole("main").getByRole("heading",{level:1})).toBeVisible();
      expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),path+" "+width).toBeLessThanOrEqual(1);
    }
  }
  await page.goto("/database/sales");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link",{name:"Saltar al contenido"})).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  const search=page.getByRole("searchbox",{name:"Buscar productos para vender"});
  await search.focus();
  await page.keyboard.type("TEST-PURCHASE");
  await expect(page.getByLabel("Cantidad Cuaderno ficticio CI")).toBeVisible();
  await page.screenshot({path:testInfo.outputPath("keyboard-pos.png")});
  const response=await page.request.get("/database/reports/export?module=inventory&q=TEST-PURCHASE");
  expect(response.ok()).toBe(true);
  expect((await response.text()).includes("TEST-PURCHASE")).toBe(true);
  if(testInfo.project.name==="chromium"){
    await page.goto("/database/reports");
    await page.emulateMedia({media:"print"});
    await expect(page.locator(".database-workspace > header")).toBeHidden();
    await page.pdf({path:testInfo.outputPath("reports-print.pdf"),format:"A4",landscape:true});
  }
});
