import {describe,expect,it} from "vitest";
import {fetchLedgerPage,parseLedgerFilters} from "./ledger-filters";

describe("remote financial ledger filters",()=>{
 it("sanitizes user text before building a PostgREST OR expression",()=>{
  expect(parseLedgerFilters({q:"A%, (test) 123"}).q).toBe("A test 123");
 });
 it("applies every filter to the query builder before the caller paginates",async()=>{
  const calls:string[]=[];
  const query={
   gte(column:string,value:string){calls.push(`gte:${column}:${value}`);return this},
   lte(column:string,value:string){calls.push(`lte:${column}:${value}`);return this},
   eq(column:string,value:string){calls.push(`eq:${column}:${value}`);return this},
   or(value:string){calls.push(`or:${value}`);return this},
   range(){calls.push("range");return Promise.resolve({data:[],error:null,count:0})}
  };
  const filters=parseLedgerFilters({from:"2026-12-01",to:"2026-12-06",method:"cash",category:"Electricidad",q:"BULK-0300"});
  await fetchLedgerPage(query,filters,0,24);
  expect(calls.slice(0,-1)).toEqual([
   "gte:occurred_on:2026-12-01","lte:occurred_on:2026-12-06","eq:payment_method:cash",
   "eq:category:Electricidad","or:category.ilike.*BULK-0300*,description.ilike.*BULK-0300*,reference.ilike.*BULK-0300*"
  ]);
  expect(calls.at(-1)).toBe("range");
 });
 it("drops reversed or malformed dates and unsupported payment methods",()=>{
  expect(parseLedgerFilters({from:"2026-12-07",to:"2026-12-06",method:"bitcoin"})).toEqual({from:"",to:"",method:"",category:"",q:""});
 });
});
