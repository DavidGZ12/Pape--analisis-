"use client";

import { startTransition, useActionState, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import type { ActionState } from "@/lib/supabase/contracts";

type Draft<T>={key:string;fields:[string,string][];display:T};
type WriteAction=(previous:ActionState,body:FormData)=>Promise<ActionState>;
const idle:ActionState={status:"idle",message:""};
const eventName="plb-pending-write";

function subscribe(callback:()=>void) {
  window.addEventListener(eventName,callback);
  return ()=>window.removeEventListener(eventName,callback);
}

export function useWriteRecovery<T>({
  actor,operation,slot=operation,action,onConfirmed,onSettled,legacy,
}:{
  actor:string;operation:string;slot?:string;action:WriteAction;
  onConfirmed?:(via:"write"|"receipt")=>void;onSettled?:()=>void;legacy?:()=>Draft<T>|null;
}) {
  const key="plb.supabase-test.recovery."+actor+"."+slot;
  const lock=useRef(false);
  const [status,setStatus]=useState<"idle"|"sending"|"checking"|"unknown"|"confirmed"|"rejected">("idle");
  const [feedback,setFeedback]=useState<ActionState>(idle);
  const raw=useSyncExternalStore(subscribe,()=>{
    try {
      return sessionStorage.getItem(key)??JSON.stringify(legacy?.()??null);
    } catch {
      return "";
    }
  },()=>"");
  let pending:Draft<T>|null=null;
  try { pending=JSON.parse(raw) as Draft<T>|null; } catch { /* no local draft */ }

  function clear() {
    sessionStorage.removeItem(key);
    onSettled?.();
    window.dispatchEvent(new Event(eventName));
  }
  const [,dispatch,busy]=useActionState(async(previous:ActionState,body:FormData)=>{
    try {
      const result=await action(previous,body);
      if(result.status==="success"){
        clear();
        onConfirmed?.("write");
        setStatus("confirmed");
      } else {
        setStatus("unknown");
      }
      setFeedback(result);
      return result;
    } catch {
      const result:ActionState={status:"error",message:operation==="rpc_create_sale"?"No se recibió confirmación. Reintenta con el mismo carrito y método de pago.":"No se recibió confirmación. Conserva la solicitud original."};
      setFeedback(result);
      setStatus("unknown");
      return result;
    } finally {
      lock.current=false;
    }
  },idle);

  function submit(event:FormEvent<HTMLFormElement>,display:T,override?:Record<string,string>) {
    event.preventDefault();
    if(lock.current||pending)return;
    const fields:[string,string][]=[];
    const form=new FormData(event.currentTarget);
    for(const [name,value] of Object.entries(override??{}))form.set(name,value);
    for(const [name,value] of form){
      if(name!=="idempotency_key"&&name!=="recovery_actor"&&!name.startsWith("$ACTION")&&typeof value==="string"){
        fields.push([name,value]);
      }
    }
    replay({key:crypto.randomUUID(),fields,display});
  }
  function replay(draft=pending) {
    if(!draft||lock.current)return;
    try {
      sessionStorage.setItem(key,JSON.stringify(draft));
      window.dispatchEvent(new Event(eventName));
    } catch {
      setFeedback({status:"error",message:"Activa el almacenamiento de sesión para identificar reintentos."});
      return;
    }
    lock.current=true;
    setStatus("sending");
    setFeedback(idle);
    const body=new FormData();
    for(const [name,value] of draft.fields)body.append(name,value);
    body.set("idempotency_key",draft.key);
    body.set("recovery_actor",actor);
    startTransition(()=>dispatch(body));
  }

  async function check(retire=false) {
    if(!pending||lock.current)return;
    lock.current=true;
    setStatus("checking");
    setFeedback(idle);
    try {
      const response=await fetch("/database/operations/receipt",{
        method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",redirect:"error",
        body:JSON.stringify({actor,operation,key:pending.key,retire}),signal:AbortSignal.timeout(10000),
      });
      if(!response.ok)throw new Error("receipt unavailable");
      const result=await response.json();
      if(result.status==="confirmed"){
        clear();
        onConfirmed?.("receipt");
        setStatus("confirmed");
        setFeedback({status:"success",message:"Operación confirmada en Supabase. Identificador: "+result.id});
      } else if(result.status==="rejected") {
        clear();
        setStatus("rejected");
        setFeedback({status:"success",message:"Operación descartada sin efectos. Ya puedes editar una nueva solicitud."});
      } else {
        setStatus("unknown");
        setFeedback({status:"error",message:"No hay confirmación publicada. Reintenta la solicitud original o descártala de forma segura."});
      }
    } catch {
      setStatus("unknown");
      setFeedback({status:"error",message:"No se pudo comprobar el resultado. Verifica la conexión o vuelve a iniciar sesión con la misma cuenta."});
    } finally {
      lock.current=false;
    }
  }
  return {pending,busy:busy||status==="sending"||status==="checking",status,feedback,submit,replay,check};
}
