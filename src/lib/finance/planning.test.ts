import { expect,test } from "vitest";
import { financialPlan } from "./planning";

test("break even and target use contribution rather than gross revenue",()=>{
  const plan=financialPlan({sales:"1000",variable:"600",fixed:"200",target:"100",goalSales:"1250"});
  expect(plan?.breakEven).toBe("500.00");
  expect(plan?.salesNeeded).toBe("750.00");
  expect(plan?.projected[0]).toEqual({label:"Conservador",revenue:"900.00",cost:"740.00",profit:"160.00",goalPercent:"72.00"});
});

test("missing data, no sales and negative contribution never invent break even",()=>{
  expect(financialPlan({sales:"100"})).toBeNull();
  const input={sales:"0",variable:"100",fixed:"200",target:"0",goalSales:"0"};
  expect(financialPlan(input)).toBeNull();
  expect(financialPlan({...input,sales:"50"})?.breakEven).toBeNull();
});
