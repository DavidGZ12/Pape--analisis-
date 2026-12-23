"use client";

import type { useWriteRecovery } from "./useWriteRecovery";

export function WriteRecoveryControls<T>({write,label}:{
  write:ReturnType<typeof useWriteRecovery<T>>;label:string;
}) {
  if(!write.pending)return null;
  return (
    <section aria-label={"Recuperación de "+label} className="my-3 space-y-2 rounded border p-3">
      <p role="status">
        {write.busy?"Verificando operación pendiente…":"Resultado desconocido. La solicitud original se conserva."}
      </p>
      <p className="break-all text-xs">Clave de operación {write.pending.key}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={write.busy} className="min-h-11 rounded border px-3" onClick={()=>void write.check()}>Consultar estado</button>
        <button type="button" disabled={write.busy} className="min-h-11 rounded border px-3" onClick={()=>write.replay()}>Reintentar solicitud original</button>
        <button type="button" disabled={write.busy} className="min-h-11 rounded border px-3" onClick={()=>void write.check(true)}>Descartar si no se aplicó</button>
      </div>
    </section>
  );
}
