import {expect,test} from "vitest";
import {inventoryInsights} from "./inventory-insights";
test("uses only available evidence and flags loss independently of margin",()=>{
  const row={profit:"-7.50",margin_pct:null,coverage_days:null,immobilized:null,replenishment:"0"};
  expect(inventoryInsights(row,"15").map(item=>item.title)).toEqual(["Pérdida bruta"]);
  expect(inventoryInsights({...row,profit:"0",replenishment:"2",immobilized:"100"},"15")
    .map(item=>item.title)).toEqual(["Capital inmovilizado","Reposición al mínimo"]);
});
