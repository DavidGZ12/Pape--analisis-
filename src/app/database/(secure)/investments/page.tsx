import { redirect } from "next/navigation";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";
import { LedgerForm, LedgerTable } from "../finance/LedgerForm";
export const dynamic="force-dynamic";
export default async function InvestmentsPage(){
 const identity=await requireDatabaseIdentity();if(identity.role==="seller")redirect("/database/sales");
 const [entries,purchases,categories]=await Promise.all([
  identity.supabase.from("financial_entries_effective").select("id,occurred_on,kind,category,description,amount,payment_method,reference").eq("kind","equipment_investment").order("occurred_on",{ascending:false}).limit(200),
  identity.supabase.from("purchase_orders").select("id,reference,subtotal,created_at,status").order("created_at",{ascending:false}).limit(200),
  identity.supabase.from("financial_categories").select("name").eq("kind","equipment_investment").eq("is_active",true).order("name")
 ]);
 if(entries.error||purchases.error||categories.error)return <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-900">No se pudieron consultar inversiones en Supabase.</p>;
 return <div className="space-y-5"><header><p className="text-sm font-semibold text-[#247A57]">Mercancía y activos separados</p><h1 className="font-display text-3xl font-bold text-[#142B24]">Inversiones</h1><p className="mt-2 text-sm text-gray-600">Las compras de mercancía aparecen desde el módulo de compras y reducen efectivo, pero no se registran como gasto operativo. El equipo se separa para tratamiento administrativo; no se calcula depreciación.</p></header><LedgerForm kind="equipment_investment" categories={(categories.data||[]).map(c=>c.name)}/><section><h2 className="mb-3 font-display text-xl font-bold">Compras de mercancía (referencia al inventario)</h2><LedgerTable rows={(purchases.data||[]).map(p=>({id:p.id,occurred_on:p.created_at.slice(0,10),kind:"inventory_purchase",category:"Mercancía",description:"Compra "+(p.reference||p.id.slice(0,8))+" · "+p.status,amount:p.subtotal,payment_method:"—",reference:p.id}))}/></section><section><h2 className="mb-3 font-display text-xl font-bold">Inversión en equipo</h2><LedgerTable rows={entries.data||[]} allowCorrections/></section></div>
}
