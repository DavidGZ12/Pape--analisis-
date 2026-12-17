import {describe,expect,it,vi} from "vitest";
import {reportExportStream} from "./report-export-stream";

const run={id:"00000000-0000-4000-8000-000000000001",count:2,amount_column:"amount",amount_total:"0.30"};
function setup(pages:unknown[],signal=new AbortController().signal){
  const release=vi.fn(async()=>{});
  const read=vi.fn(async()=>pages.shift());
  return {response:reportExportStream(run,{read,release},["amount"],"report",signal),read,release};
}
describe("report export stream",()=>{
  it("streams fixed pages with exact totals and protects CSV formulas",async()=>{
    const {response,release}=setup([[{id:"a",amount:"0.10",name:"=1"}],[{id:"b",amount:"0.20",name:"ok"}]]);
    const csv=await response.text();
    expect(csv).toContain("'=1");
    expect(csv.match(/"id"/g)).toHaveLength(1);
    expect(release).toHaveBeenCalledTimes(1);
  });
  it.each([
    [[{id:"a",amount:"0.1"}],[]],
    [[{id:"a",amount:"0.1"}],[{id:"a",amount:"0.2"}]],
    [[{id:"a",amount:"0.1"}],[{id:"b",amount:"0.3"}]]
  ])("rejects incomplete, duplicate and mismatched data",async(...pages)=>{
    const {response,release}=setup(pages);
    await expect(response.text()).rejects.toThrow();
    expect(release).toHaveBeenCalledTimes(1);
  });
  it("releases on reader cancellation",async()=>{
    const {response,release}=setup([[{id:"a",amount:"0.1"}]]);
    await response.body!.cancel();
    expect(release).toHaveBeenCalledTimes(1);
  });
  it("releases on request abort",async()=>{
    const controller=new AbortController();
    const {response,release}=setup([],controller.signal);
    controller.abort();
    await expect(response.text()).rejects.toThrow();
    expect(release).toHaveBeenCalledTimes(1);
  });
});
