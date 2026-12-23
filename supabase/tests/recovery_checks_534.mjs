export async function verifyRecovery({owner,seller,anonymous,inactive,productId,randomUUID,assert}) {
  const catalog=await seller.rpc("rpc_workspace_catalog",{p_query:"TEST-PENCIL",p_active_only:false});
  assert(!catalog.error&&catalog.data.items.length===1&&!Object.hasOwn(catalog.data.items[0],"average_cost"),
    "El catálogo compartido debe buscar sin devolver costos al vendedor.");
  assert((await inactive.rpc("rpc_workspace_catalog")).error,"Una cuenta desactivada leyó el catálogo.");
  const key=randomUUID();
  const args={p_operation:"rpc_create_sale",p_key:key};
  const missing=await owner.rpc("rpc_recover_write",args);
  assert(!missing.error&&missing.data.status==="unknown","Una clave ausente se confundió con un rechazo.");
  const retired=await owner.rpc("rpc_recover_write",{...args,p_retire:true});
  assert(!retired.error&&retired.data.status==="rejected","No pudo reservarse una clave descartada.");
  const delayed=await owner.rpc("rpc_create_sale",{
    p_items:[{product_id:productId,quantity:"1"}],p_payment_method:"cash",p_idempotency_key:key,
  });
  assert(delayed.error?.message?.includes("Idempotency key was reused"),"La solicitud tardía no quedó bloqueada.");
  const other=await seller.rpc("rpc_recover_write",args);
  assert(!other.error&&other.data.status==="unknown","La consulta reveló el estado de otra cuenta.");
  assert((await inactive.rpc("rpc_recover_write",args)).error,"El JWT anterior leyó un comprobante.");
  assert((await anonymous.rpc("rpc_recover_write",args)).error,"Un anónimo consultó un comprobante.");
  assert((await seller.rpc("rpc_recover_write",{...args,p_operation:"rpc_receive_purchase_packages"})).error,
    "El vendedor obtuvo comprobantes administrativos.");
}
