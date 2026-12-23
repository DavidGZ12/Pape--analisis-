import {expect,test} from "vitest";
import {reorderByDemand} from "./inventory-reorder";

test("projects demand across lead time and keeps available stock in the calculation",()=>{
  expect(reorderByDemand("100",20,"12","4","5")).toBe("13.000");
  expect(reorderByDemand("100",20,"30","4","5")).toBe("0.000");
  expect(reorderByDemand("1",3,"0","1","0")).toBe("0.334");
  expect(reorderByDemand("0",20,"0","4","5")).toBeNull();
  expect(reorderByDemand("100",20,"12","4","")).toBeNull();
});
