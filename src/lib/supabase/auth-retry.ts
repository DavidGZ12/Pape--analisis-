type AuthError={status?:number;message?:string}|null|undefined;
export function isRetryableAuthError(error:AuthError){
 return Boolean(error&&(error.status===0||error.status===408||error.status===425||error.status===429||(error.status||0)>=500||/fetch failed|network|timeout|temporar/i.test(error.message||"")));
}
export async function retryAuthOperation<T extends {error:AuthError}>(operation:()=>Promise<T>,wait=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms))){
 for(let attempt=0;attempt<3;attempt++){
  const result=await operation();
  if(!result.error||!isRetryableAuthError(result.error)||attempt===2)return result;
  await wait(120*(2**attempt));
 }
 throw new Error("Unreachable retry state");
}
