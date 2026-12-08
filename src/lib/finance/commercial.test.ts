import {describe,it,expect} from "vitest";
import {previousPeriod,changePercent} from "./commercial";
describe("Commercial analytics",()=>{
 it("compares an equally long preceding interval",()=>expect(previousPeriod("2026-12-01","2026-12-07")).toEqual({from:"2026-11-24",to:"2026-11-30"}));
 it("rejects invalid dates",()=>expect(previousPeriod("2026-02-30","2026-03-01")).toBeNull());
 it("does not invent growth from zero or negative baselines",()=>{
  expect(changePercent("100","0")).toBeNull();expect(changePercent("100","-10")).toBeNull();
  expect(changePercent("150","100")).toBe("50.00");
 });
});
