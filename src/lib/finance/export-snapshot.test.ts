import { describe, expect, it } from "vitest";
import { snapshotCsv } from "./export-snapshot";

describe("materialized export CSV",()=>{
  it("preserves IDs, totals, position and spreadsheet safety through three chunks",async()=>{
    const rows=Array.from({length:1051},(_,index)=>({
      id:String(index+1),amount:index===500?"-2.50":"1.25",label:index===1000?"=1+2":"fixture",
    }));
    const response=snapshotCsv(rows,["amount"],"snapshot");
    const reader=response.body!.getReader();
    const decoder=new TextDecoder();
    const parts:string[]=[];
    for(;;) {
      const chunk=await reader.read();
      if(chunk.done)break;
      parts.push(decoder.decode(chunk.value));
    }
    expect(parts).toHaveLength(3);
    const [header,...lines]=parts.join("").split("\r\n");
    expect(header).toBe('"id","amount","label"');
    expect(lines).toHaveLength(1051);
    expect(lines[500]).toBe('"501",-2.50,"fixture"');
    expect(lines[1000]).toBe('"1001",1.25,"\'=1+2"');
    const ids=lines.map(line=>line.split(",")[0]);
    expect(new Set(ids).size).toBe(lines.length);
    expect(ids).toEqual(rows.map(row=>'"'+row.id+'"'));
    expect(lines.reduce((sum,line)=>sum+Number(line.split(",")[1]),0)).toBe(1310);
  });
});

it("cancels a chunked CSV without reading the remaining rows",async()=>{
  let seen=0;
  const rows=Array.from({length:1500},(_,index)=>({
    get sku(){seen++;return "SKU"+index;},
    amount:1,
  }));
  const response=snapshotCsv(rows,["amount"],"cancelled");
  const reader=response.body!.getReader();
  const first=await reader.read();
  expect(first.done).toBe(false);
  await reader.cancel();
  expect(seen).toBeGreaterThan(0);
  expect(seen).toBeLessThan(rows.length);
  expect((await reader.read()).done).toBe(true);
});
