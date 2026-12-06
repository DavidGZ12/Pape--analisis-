import { redirect } from "next/navigation";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";
import { LedgerForm,LedgerTable } from "../finance/LedgerForm";
export const dynamic="force-dynamic";
const size=25;
type Params=Promise<{page?:string}>;
function pageNum(v:string|undefined){const n=Number(v);return Number.isInteger(n)&&n>0?Math.min(n,10000):1}
export default async function CapitalPage({searchParams}:{searchParams:Params}){
 const identity=await requireDatabaseIdentity();if(identity.role==="seller")redirect("/database/sales");
 const page=pageNum((await searchParams).page);
 const {data,error,count}=await identity.supabase.from("financial_entries_effective").select("id,occurred_on,kind,category,description,amount,payment_method,reference,correction_reason,corrected_by,correction_created_at",{count:"exact"}).in("kind",["capital_contribution","owner_withdrawal"]).order("occurred_on",{ascending:false}).range((page-1)*size,page*size-1);
 if(error)return <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-900">No se pudo consultar capital en Supabase.</p>;
 return <div className="space-y-5"><header><p className="text-sm font-semibold text-[#247A57]">Movimientos de propietario · no son ventas ni gastos</p><h1 className="font-display text-3xl font-bold text-[#142B24]">Capital</h1><p className="mt-2 text-sm text-gray-600">Registro administrativo paginado. Los importes no se presentan como patrimonio contable.</p></header><div className="grid gap-4 md:grid-cols-2"><LedgerForm kind="capital_contribution" categories={["Aportación del propietario"]}/><LedgerForm kind="owner_withdrawal" categories={["Retiro personal"]}/></div><LedgerTable rows={data||[]} allowCorrections pagination={{pathname:"/database/capital",param:"page",page,pageSize:size,total:count||0}}/></div>
}
