import {expect,test} from "@playwright/test";
import {createRequire} from "node:module";
import {mkdir,writeFile} from "node:fs/promises";
import type {AxeResults} from "axe-core";

const require=createRequire(import.meta.url);

test("axe records operational and administrative accessibility findings @supabase",async({page})=>{
  test.setTimeout(120000);
  await page.goto("/database/login");
  await page.getByLabel("Correo").fill(process.env.PLB_E2E_OWNER_EMAIL!);
  await page.getByLabel("Contraseña").fill(process.env.PLB_E2E_OWNER_PASSWORD!);
  await page.getByRole("button",{name:"Iniciar sesión"}).click();
  await expect(page).toHaveURL(/\/database$/);
  const scans=[];
  for(const path of ["sales","catalog","purchases","cash","reports","analytics","planning","inventory-intelligence"]){
    await page.goto("/database/"+path);
    await expect(page.getByRole("main").getByRole("heading",{level:1})).toBeVisible();
    await page.addStyleTag({content:"nextjs-portal{display:none!important}"});
    await page.addScriptTag({path:require.resolve("axe-core/axe.min.js")});
    for(const theme of ["light","dark"]){
      await page.evaluate(mode=>{document.documentElement.dataset.theme=mode;},theme);
      const scan=await page.evaluate(async()=>{
        const axe=(window as unknown as {axe:{run(config:object):Promise<AxeResults>}}).axe;
        const result=await axe.run({runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21aa","wcag22aa"]}});
        return {
          passed:result.passes.length,
          incomplete:result.incomplete.map(rule=>rule.id),
          violations:result.violations.map(rule=>({id:rule.id,impact:rule.impact,targets:rule.nodes.map(node=>node.target)})),
        };
      });
      expect(scan.passed,path+" "+theme).toBeGreaterThan(0);
      scans.push({path,theme,...scan});
    }
  }
  await mkdir("lab534",{recursive:true});
  await writeFile("lab534/axe.json",JSON.stringify(scans,null,2));
  const salesNames=scans.filter(scan=>scan.path==="sales").flatMap(scan=>scan.violations)
    .filter(rule=>["label","button-name","select-name"].includes(rule.id));
  expect(salesNames,"El POS conserva nombres accesibles en controles").toEqual([]);
});
