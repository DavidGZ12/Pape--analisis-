import { redirect } from "next/navigation";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";
import { LedgerForm, LedgerTable } from "../finance/LedgerForm";
export const dynamic="force-dynamic";
export default async function ExpensesPage(){
 const identity=await requireDatabaseIdentity();if(identity.role==="seller")redirect("/database/sales");
 const [entries,categories]=await Promise.all([
  identity.supabase.from("financial_entries_effective").select("id,occurred_on,kind,category,description,amount,payment_method,reference").eq("kind","operating_expense").order("occurred_on",{ascending:false}).limit(300),
  identity.supabase.from("financial_categories").select("name").eq("kind","operating_expense").eq("is_active",true).order("name")
 ]);
 if(entries.error||categories.error)return <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-900">No se pudieron consultar gastos de Supabase.</p>;
 return <div className="space-y-5"><header><p className="text-sm font-semibold text-[#247A57]">Base de pruebas · movimientos auditados</p><h1 className="font-display text-3xl font-bold text-[#142B24]">Gastos operativos</h1><p className="mt-2 text-sm text-gray-600">Las compras de mercancía se registran en Compras y no se duplican aquí como gasto. Los registros financieros históricos no se eliminan.</p></header><LedgerForm kind="operating_expense" categories={(categories.data||[]).map(c=>c.name)}/><LedgerTable rows={entries.data||[]} allowCorrections/></div>
}
