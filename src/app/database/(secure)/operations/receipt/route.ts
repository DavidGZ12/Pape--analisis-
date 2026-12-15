import { z } from "zod";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";

const input=z.object({actor:z.uuid(),operation:z.string().max(80),key:z.uuid(),retire:z.boolean()});
const receipt=z.discriminatedUnion("status",[
  z.object({status:z.literal("confirmed"),id:z.uuid()}),
  z.object({status:z.literal("rejected")}),
  z.object({status:z.literal("unknown")}),
]);

export async function POST(request:Request) {
  const headers={"Cache-Control":"private, no-store"};
  const parsed=input.safeParse(await request.json().catch(()=>null));
  if(!parsed.success)return Response.json({error:"Identificador inválido."},{status:400,headers});
  const identity=await requireDatabaseIdentity();
  if(identity.user.id!==parsed.data.actor)return Response.json({error:"Cuenta distinta."},{status:403,headers});
  const result=await identity.supabase.rpc("rpc_recover_write",{
    p_operation:parsed.data.operation,p_key:parsed.data.key,p_retire:parsed.data.retire,
  }).abortSignal(request.signal);
  const output=receipt.safeParse(result.data);
  if(result.error||!output.success)return Response.json({error:"Estado no disponible."},{
    status:result.error?.code==="42501"?403:503,headers,
  });
  return Response.json(output.data,{headers});
}
