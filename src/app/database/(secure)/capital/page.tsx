import { redirect } from "next/navigation";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";
import { fetchLedgerPage, ledgerFilterParams, parseLedgerFilters, type QueryFilters } from "@/lib/supabase/ledger-filters";
import { LedgerForm,LedgerTable,type LedgerRow } from "../finance/LedgerForm";
export const dynamic="force-dynamic";
const size=25;
type Params=Promise<{page?:string;from?:string;to?:string;method?:string;category?:string;q?:string}>;
function pageNum(v:string|undefined){const n=Number(v);return Number.isInteger(n)&&n>0?Math.min(n,10000):1}
export default async function CapitalPage({searchParams}:{searchParams:Params}){
 const identity=await requireDatabaseIdentity();if(identity.role==="seller")redirect("/database/sales");
 const params=await searchParams,page=pageNum(params.page),filters=parseLedgerFilters(params);
 const query=identity.supabase.from("financial_entry_history").select("id,occurred_on,kind,category,description,amount,payment_method,reference,receipt_url,created_by,created_by_name,correction_reason,corrected_by,corrected_by_name,correction_created_at,original_amount,original_category,original_description,original_occurred_on",{count:"exact"}).in("kind",["capital_contribution","owner_withdrawal"]).order("occurred_on",{ascending:false});
 const {data,error,count}=await fetchLedgerPage<LedgerRow>(query as unknown as QueryFilters,filters,(page-1)*size,page*size-1);
 if(error)return <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-900">No se pudo consultar capital en Supabase.</p>;
 return <div className="space-y-5"><header><p className="text-sm font-semibold text-[#247A57]">Movimientos de propietario · no son ventas ni gastos</p><h1 className="font-display text-3xl font-bold text-[#142B24]">Capital</h1><p className="mt-2 text-sm text-gray-600">Registro administrativo paginado. Los importes no se presentan como patrimonio contable.</p></header><div className="grid gap-4 md:grid-cols-2"><LedgerForm actorId={identity.user.id} kind="capital_contribution" categories={["Aportación del propietario"]}/><LedgerForm actorId={identity.user.id} kind="owner_withdrawal" categories={["Retiro personal"]}/></div><LedgerTable rows={data||[]} actorId={identity.user.id} allowCorrections filters={filters} categories={["Aportación del propietario","Retiro personal"]} pagination={{pathname:"/database/capital",param:"page",page,pageSize:size,total:count||0,filters:ledgerFilterParams(filters)}}/></div>
}
