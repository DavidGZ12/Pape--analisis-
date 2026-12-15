"use client";

import { useEffect, useState } from "react";
import { workspaceCatalog, type WorkspaceCatalog, type WorkspaceFilters } from "@/lib/supabase/workspace-catalog";

export function useWorkspaceCatalog(filters: WorkspaceFilters, initial: WorkspaceCatalog | null, revision = 0) {
  const params=new URLSearchParams({query:filters.query,page:String(filters.page),mode:filters.mode});
  if(filters.category)params.set("category",filters.category);
  const query=params.toString();
  const key=query+"#"+revision;
  const isInitial=!filters.query&&!filters.category&&filters.page===0&&revision===0&&Boolean(initial);
  const [result,setResult]=useState<{key:string;data:WorkspaceCatalog|null}|null>(null);
  useEffect(()=>{
    if(isInitial)return;
    const abort=new AbortController();
    let timeout:number|undefined;
    const delay=window.setTimeout(async()=>{
      timeout=window.setTimeout(()=>{
        abort.abort();
        setResult({key,data:null});
      },10000);
      try {
        const response=await fetch("/database/catalog/results?"+query,{
          signal:abort.signal,redirect:"error",cache:"no-store",
        });
        const parsed=response.ok?workspaceCatalog.safeParse(await response.json()):null;
        if(!abort.signal.aborted)setResult({key,data:parsed?.success?parsed.data:null});
      } catch {
        if(!abort.signal.aborted)setResult({key,data:null});
      } finally {
        window.clearTimeout(timeout);
      }
    },180);
    return ()=>{window.clearTimeout(delay);window.clearTimeout(timeout);abort.abort();};
  },[key,query,isInitial]);
  const loading=!isInitial&&result?.key!==key;
  return {loading,catalog:isInitial?initial:result?.key===key?result.data:null};
}
