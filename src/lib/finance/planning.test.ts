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

test("models price, variable unit cost and positive attributable cash flow",()=>{
  const input={sales:"1000",variable:"600",fixed:"200",target:"100",goalSales:"1250",
    price:"10",unitCost:"-10",conservative:"-20",optimistic:"25",investment:"2000",cashFlow:"300"};
  const plan=financialPlan(input);
  expect(plan?.projected[0].revenue).toBe("880.00");
  expect(plan?.projected[1].profit).toBe("360.00");
  expect(plan?.projected[2].revenue).toBe("1375.00");
  expect(plan?.recoveryMonths).toBe("6.67");
  expect(financialPlan({...input,cashFlow:"0"})?.recoveryMonths).toBeNull();
});
