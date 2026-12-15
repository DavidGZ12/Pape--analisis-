import { redirect } from "next/navigation";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";
import { fetchLedgerPage, ledgerFilterParams, parseLedgerFilters, type QueryFilters } from "@/lib/supabase/ledger-filters";
import { LedgerForm, LedgerTable, type LedgerRow } from "../finance/LedgerForm";
export const dynamic="force-dynamic";
const size=25;
type Params=Promise<{page?:string;from?:string;to?:string;method?:string;category?:string;q?:string}>;
function pageNum(v:string|undefined){const n=Number(v);return Number.isInteger(n)&&n>0?Math.min(n,10000):1}
export default async function ExpensesPage({searchParams}:{searchParams:Params}){
 const identity=await requireDatabaseIdentity();if(identity.role==="seller")redirect("/database/sales");
 const params=await searchParams,page=pageNum(params.page),filters=parseLedgerFilters(params);
 const query=identity.supabase.from("financial_entry_history").select("id,occurred_on,kind,category,description,amount,payment_method,reference,receipt_url,created_by,created_by_name,correction_reason,corrected_by,corrected_by_name,correction_created_at,original_amount,original_category,original_description,original_occurred_on",{count:"exact"}).eq("kind","operating_expense").order("occurred_on",{ascending:false});
 const entriesPage=fetchLedgerPage<LedgerRow>(query as unknown as QueryFilters,filters,(page-1)*size,page*size-1);
 const [entries,categories]=await Promise.all([entriesPage,identity.supabase.from("financial_categories").select("name").eq("kind","operating_expense").eq("is_active",true).order("name")]);
 if(entries.error||categories.error)return <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-900">No se pudieron consultar gastos de Supabase.</p>;
 return <div className="space-y-5"><header><p className="text-sm font-semibold text-[#247A57]">Base de pruebas · movimientos auditados</p><h1 className="font-display text-3xl font-bold text-[#142B24]">Gastos operativos</h1><p className="mt-2 text-sm text-gray-600">Las compras de mercancía se registran en Compras y no se duplican aquí como gasto. Las correcciones preservan originales y responsables.</p></header><LedgerForm actorId={identity.user.id} kind="operating_expense" categories={(categories.data||[]).map(c=>c.name)}/><LedgerTable rows={entries.data||[]} actorId={identity.user.id} allowCorrections filters={filters} categories={(categories.data||[]).map(c=>c.name)} pagination={{pathname:"/database/expenses",param:"page",page,pageSize:size,total:entries.count||0,filters:ledgerFilterParams(filters)}}/></div>
}
