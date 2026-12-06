import { redirect } from "next/navigation";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";
import { LedgerForm,LedgerTable } from "../finance/LedgerForm";
export const dynamic="force-dynamic";
const size=25;
type Params=Promise<{page?:string}>;
function pageNum(v:string|undefined){const n=Number(v);return Number.isInteger(n)&&n>0?Math.min(n,10000):1}
export default async function ExpensesPage({searchParams}:{searchParams:Params}){
 const identity=await requireDatabaseIdentity();if(identity.role==="seller")redirect("/database/sales");
 const page=pageNum((await searchParams).page);
 const [entries,categories]=await Promise.all([
  identity.supabase.from("financial_entries_effective").select("id,occurred_on,kind,category,description,amount,payment_method,reference,correction_reason,corrected_by,correction_created_at",{count:"exact"}).eq("kind","operating_expense").order("occurred_on",{ascending:false}).range((page-1)*size,page*size-1),
  identity.supabase.from("financial_categories").select("name").eq("kind","operating_expense").eq("is_active",true).order("name")
 ]);
 if(entries.error||categories.error)return <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-900">No se pudieron consultar gastos de Supabase.</p>;
 return <div className="space-y-5"><header><p className="text-sm font-semibold text-[#247A57]">Base de pruebas · movimientos auditados</p><h1 className="font-display text-3xl font-bold text-[#142B24]">Gastos operativos</h1><p className="mt-2 text-sm text-gray-600">Las compras de mercancía se registran en Compras y no se duplican aquí como gasto. Las correcciones preservan originales y responsables.</p></header><LedgerForm kind="operating_expense" categories={(categories.data||[]).map(c=>c.name)}/><LedgerTable rows={entries.data||[]} allowCorrections pagination={{pathname:"/database/expenses",param:"page",page,pageSize:size,total:entries.count||0}}/></div>
}
