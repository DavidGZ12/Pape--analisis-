import { redirect } from "next/navigation";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";
import { LedgerForm,LedgerTable } from "../finance/LedgerForm";
const size=25;
type Params=Promise<{purchasesPage?:string;equipmentPage?:string}>;
function pageNum(v:string|undefined){const n=Number(v);return Number.isInteger(n)&&n>0?Math.min(n,10000):1}
export const dynamic="force-dynamic";
export default async function InvestmentsPage({searchParams}:{searchParams:Params}){
 const identity=await requireDatabaseIdentity();if(identity.role==="seller")redirect("/database/sales");
 const p=await searchParams,pp=pageNum(p.purchasesPage),ep=pageNum(p.equipmentPage);
 const [entries,purchases,categories]=await Promise.all([
  identity.supabase.from("financial_entries_effective").select("id,occurred_on,kind,category,description,amount,payment_method,reference,correction_reason,corrected_by,correction_created_at",{count:"exact"}).eq("kind","equipment_investment").order("occurred_on",{ascending:false}).range((ep-1)*size,ep*size-1),
  identity.supabase.from("purchase_orders").select("id,reference,subtotal,created_at,status,payment_method",{count:"exact"}).order("created_at",{ascending:false}).range((pp-1)*size,pp*size-1),
  identity.supabase.from("financial_categories").select("name").eq("kind","equipment_investment").eq("is_active",true).order("name")
 ]);
 if(entries.error||purchases.error||categories.error)return <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-900">No se pudieron consultar inversiones en Supabase.</p>;
 const purchaseRows=(purchases.data||[]).map(x=>({id:x.id,occurred_on:x.created_at.slice(0,10),kind:"inventory_purchase",category:"Mercancía",description:"Compra "+(x.reference||x.id.slice(0,8))+" · "+x.status,amount:x.subtotal,payment_method:x.payment_method,reference:x.id}));
 return <div className="space-y-5"><header><p className="text-sm font-semibold text-[#247A57]">Mercancía y activos separados</p><h1 className="font-display text-3xl font-bold text-[#142B24]">Inversiones</h1><p className="mt-2 text-sm text-gray-600">Las compras aparecen como inversión en inventario y no como gasto. El equipo se separa para tratamiento administrativo; no se calcula depreciación.</p></header><LedgerForm kind="equipment_investment" categories={(categories.data||[]).map(c=>c.name)}/><section><h2 className="mb-3 font-display text-xl font-bold">Compras de mercancía (referencia al inventario)</h2><LedgerTable rows={purchaseRows} pagination={{pathname:"/database/investments",param:"purchasesPage",page:pp,pageSize:size,total:purchases.count||0}}/></section><section><h2 className="mb-3 font-display text-xl font-bold">Inversión en equipo</h2><LedgerTable rows={entries.data||[]} allowCorrections pagination={{pathname:"/database/investments",param:"equipmentPage",page:ep,pageSize:size,total:entries.count||0}}/></section></div>
}
