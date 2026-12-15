import {expect,test} from "@playwright/test";
import {resolve} from "node:path";
import {mkdir,writeFile} from "node:fs/promises";
import type {AxeResults} from "axe-core";

const paths=["sales","catalog","purchases","cash","reports","analytics","planning","inventory-intelligence",
  "suppliers","services","users","income","expenses","investments","capital","reports/downloads"];
test.describe.configure({mode:"parallel"});
for(const path of paths)test(`axe records accessibility findings in ${path} @supabase @axe`,async({page},info)=>{
  test.setTimeout(150000);
  await page.goto("/database/login");
  await page.getByLabel("Correo").fill(process.env.PLB_E2E_OWNER_EMAIL!);
  await page.getByLabel("Contraseña").fill(process.env.PLB_E2E_OWNER_PASSWORD!);
  await page.getByRole("button",{name:"Iniciar sesión"}).click();
  await expect(page).toHaveURL(/\/database$/);
  const scans=[];
  const fileKey=path.replaceAll("/","-");
  await page.goto("/database/"+path);
  await expect(page.getByRole("main").getByRole("heading",{level:1})).toBeVisible();
  if(path==="catalog"){
    const pages=page.getByRole("navigation",{name:"Páginas del catálogo"});
    await pages.getByRole("button",{name:"Siguiente",exact:true}).click();
    await expect(pages.getByRole("status")).toContainText("Página 2 de ");
    await pages.getByRole("button",{name:"Anterior",exact:true}).click();
    await expect(pages.getByRole("status")).toContainText("Página 1 de ");
  }
  await page.addStyleTag({content:"nextjs-portal{display:none!important}"});
  await page.addScriptTag({path:resolve("node_modules/axe-core/axe.min.js")});
  for(const theme of ["light","dark"]){
    await page.evaluate(mode=>{document.documentElement.dataset.theme=mode;},theme);
    const scan=await page.evaluate(async()=>{
      const axe=(window as unknown as {axe:{run(config:object):Promise<AxeResults>}}).axe;
      const result=await axe.run({runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22a","wcag22aa"]}});
      return {
        passed:result.passes.length,
        incomplete:result.incomplete.map(rule=>rule.id),
        manualReview:result.incomplete.map(rule=>({id:rule.id,targets:rule.nodes.map(node=>node.target)})),
        violations:result.violations.map(rule=>({id:rule.id,impact:rule.impact,targets:rule.nodes.map(node=>node.target)})),
      };
    });
    expect(scan.passed,path+" "+theme).toBeGreaterThan(0);
    scans.push({path,theme,...scan});
    if(theme==="dark")await page.screenshot({path:info.outputPath(fileKey+"-dark.png")});
  }
  await mkdir("lab534",{recursive:true});
  await writeFile(`lab534/axe-${fileKey}.json`,JSON.stringify(scans,null,2));
  const regressions=scans.flatMap(scan=>scan.violations)
    .filter(rule=>["label","button-name","select-name","color-contrast"].includes(rule.id));
  if(path==="catalog"||path==="sales"){
    expect(regressions,"Nombres accesibles y contraste en POS y catálogo").toEqual([]);
  }
});

test("purchase and POS controls reflow and respect keyboard focus at narrow widths @supabase @axe",async({page})=>{
  await page.goto("/database/login");
  await page.getByLabel("Correo").fill(process.env.PLB_E2E_OWNER_EMAIL!);
  await page.getByLabel("Contraseña").fill(process.env.PLB_E2E_OWNER_PASSWORD!);
  await page.getByRole("button",{name:"Iniciar sesión"}).click();
  await expect(page).toHaveURL(/\/database$/);
  await page.emulateMedia({reducedMotion:"reduce"});
  for(const width of [640,320]){
    await page.setViewportSize({width,height:800});
    for(const path of ["sales","purchases"]){
      await page.goto("/database/"+path);
      await expect(page.getByRole("main").getByRole("heading",{level:1})).toBeVisible();
      expect(await page.evaluate(()=>document.documentElement.scrollWidth),path+" "+width).toBeLessThanOrEqual(width+1);
      await page.keyboard.press("Tab");
      await expect(page.getByRole("link",{name:"Saltar al contenido"})).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("main")).toBeFocused();
    }
  }
});
