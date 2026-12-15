import { redirect } from "next/navigation";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";
import { fetchLedgerPage, ledgerFilterParams, parseLedgerFilters, type QueryFilters } from "@/lib/supabase/ledger-filters";
import { LedgerForm,LedgerTable,type LedgerRow } from "../finance/LedgerForm";
const size=25;
type Params=Promise<{purchasesPage?:string;equipmentPage?:string;from?:string;to?:string;method?:string;category?:string;q?:string}>;
function pageNum(v:string|undefined){const n=Number(v);return Number.isInteger(n)&&n>0?Math.min(n,10000):1}
export const dynamic="force-dynamic";
export default async function InvestmentsPage({searchParams}:{searchParams:Params}){
 const identity=await requireDatabaseIdentity();if(identity.role==="seller")redirect("/database/sales");
 const p=await searchParams,pp=pageNum(p.purchasesPage),ep=pageNum(p.equipmentPage),filters=parseLedgerFilters(p);
 const entriesQuery=identity.supabase.from("financial_entry_history").select("id,occurred_on,kind,category,description,amount,payment_method,reference,receipt_url,created_by,created_by_name,correction_reason,corrected_by,corrected_by_name,correction_created_at,original_amount,original_category,original_description,original_occurred_on",{count:"exact"}).eq("kind","equipment_investment").order("occurred_on",{ascending:false});
 const entriesPage=fetchLedgerPage<LedgerRow>(entriesQuery as unknown as QueryFilters,filters,(ep-1)*size,ep*size-1);
 let purchaseQuery=identity.supabase.from("purchase_orders").select("id,reference,subtotal,created_at,status,payment_method",{count:"exact"}).order("created_at",{ascending:false});
 if(filters.from)purchaseQuery=purchaseQuery.gte("created_at",`${filters.from}T00:00:00`);if(filters.to)purchaseQuery=purchaseQuery.lt("created_at",`${filters.to}T23:59:59.999`);if(filters.method)purchaseQuery=purchaseQuery.eq("payment_method",filters.method);if(filters.q)purchaseQuery=purchaseQuery.or(`reference.ilike.*${filters.q}*`);
 if(filters.category&&filters.category!=="Mercancía")purchaseQuery=purchaseQuery.eq("status","__no_matching_category__");
 const [entries,purchases,categories]=await Promise.all([entriesPage,purchaseQuery.range((pp-1)*size,pp*size-1),identity.supabase.from("financial_categories").select("name").eq("kind","equipment_investment").eq("is_active",true).order("name")]);
 if(entries.error||purchases.error||categories.error)return <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-900">No se pudieron consultar inversiones en Supabase.</p>;
 const purchaseRows=(purchases.data||[]).map(x=>({id:x.id,occurred_on:x.created_at.slice(0,10),kind:"inventory_purchase",category:"Mercancía",description:"Compra "+(x.reference||x.id.slice(0,8))+" · "+x.status,amount:x.subtotal,payment_method:x.payment_method,reference:x.id}));
 const categoriesList=(categories.data||[]).map(c=>c.name);
 return <div className="space-y-5"><header><p className="text-sm font-semibold text-[#247A57]">Mercancía y activos separados</p><h1 className="font-display text-3xl font-bold text-[#142B24]">Inversiones</h1><p className="mt-2 text-sm text-gray-600">Las compras aparecen como inversión en inventario y no como gasto. El equipo se separa para tratamiento administrativo; no se calcula depreciación.</p></header><LedgerForm actorId={identity.user.id} kind="equipment_investment" categories={categoriesList}/><section><h2 className="mb-3 font-display text-xl font-bold">Compras de mercancía (referencia al inventario)</h2><LedgerTable rows={purchaseRows} filters={filters} pagination={{pathname:"/database/investments",param:"purchasesPage",page:pp,pageSize:size,total:purchases.count||0,filters:ledgerFilterParams(filters)}}/></section><section><h2 className="mb-3 font-display text-xl font-bold">Inversión en equipo</h2><LedgerTable rows={entries.data||[]} actorId={identity.user.id} allowCorrections filters={filters} categories={categoriesList} pagination={{pathname:"/database/investments",param:"equipmentPage",page:ep,pageSize:size,total:entries.count||0,filters:ledgerFilterParams(filters)}}/></section></div>
}
