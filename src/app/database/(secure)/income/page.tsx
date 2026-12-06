import { redirect } from "next/navigation";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";
import { LedgerForm, LedgerTable } from "../finance/LedgerForm";

export const dynamic="force-dynamic";
export default async function IncomePage(){
 const identity=await requireDatabaseIdentity();if(identity.role==="seller")redirect("/database/sales");
 const [entries,sales,categories]=await Promise.all([
  identity.supabase.from("financial_entries_effective").select("id,occurred_on,kind,category,description,amount,payment_method,reference").eq("kind","other_income").order("occurred_on",{ascending:false}).limit(200),
  identity.supabase.from("sales").select("id,total,payment_method,status,created_at").order("created_at",{ascending:false}).limit(200),
  identity.supabase.from("financial_categories").select("name").eq("kind","other_income").eq("is_active",true).order("name")
 ]);
 if(entries.error||sales.error||categories.error)return <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-900">No se pudo consultar el registro financiero de Supabase.</p>;
 const total=(sales.data||[]).filter(s=>s.status==="completed").reduce((n,s)=>n+Number(s.total),0);
 return <div className="space-y-5"><header><p className="text-sm font-semibold text-[#247A57]">Base de pruebas · ventas POS enlazadas automáticamente</p><h1 className="font-display text-3xl font-bold text-[#142B24]">Ingresos</h1><p className="mt-2 text-sm text-gray-600">Las ventas de mercancía y servicios se leen del registro POS, sin crear otra entrada de ingreso. Los demás ingresos se registran aparte.</p></header>
 <div className="rounded-xl bg-white p-4">Ventas completadas del historial consultado: <strong>{total.toLocaleString("es-MX",{style:"currency",currency:"MXN"})}</strong></div>
 <LedgerForm kind="other_income" categories={(categories.data||[]).map(c=>c.name)}/>
 <section><h2 className="mb-3 font-display text-xl font-bold">Ventas POS recientes</h2><LedgerTable rows={(sales.data||[]).map(s=>({id:s.id,occurred_on:s.created_at.slice(0,10),kind:"sale",category:"Mercancía / servicio",description:"Folio "+s.id.slice(0,8)+(s.status==="completed"?"":" · "+s.status),amount:s.total,payment_method:s.payment_method,reference:s.id}))}/></section>
 <section><h2 className="mb-3 font-display text-xl font-bold">Otros ingresos</h2><LedgerTable rows={entries.data||[]} allowCorrections/></section></div>
}
