import {describe,expect,it,vi} from "vitest";
import {isRetryableAuthError,retryAuthOperation} from "./auth-retry";
describe("safe Supabase Auth retries",()=>{
 it("retries transient network failures with bounded attempts",async()=>{
  const call=vi.fn().mockResolvedValueOnce({error:{status:503}}).mockResolvedValueOnce({error:{status:429}}).mockResolvedValueOnce({error:null,user:{id:"test"}});
  const result=await retryAuthOperation(call,async()=>{});
  expect(call).toHaveBeenCalledTimes(3);expect(result.error).toBeNull();
 });
 it("does not retry permanent authorization errors",async()=>{
  const call=vi.fn().mockResolvedValue({error:{status:403}});
  await retryAuthOperation(call,async()=>{});expect(call).toHaveBeenCalledTimes(1);
  expect(isRetryableAuthError({status:500})).toBe(true);expect(isRetryableAuthError({status:403})).toBe(false);
 });
});
