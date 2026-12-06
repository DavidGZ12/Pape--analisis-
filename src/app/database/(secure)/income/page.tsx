import { redirect } from "next/navigation";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";
import { LedgerForm,LedgerTable } from "../finance/LedgerForm";
import { PageNavigation } from "../finance/PageNavigation";
export const dynamic="force-dynamic";
const size=25;
const pageNum=(v:string|undefined)=>{const n=Number(v);return Number.isInteger(n)&&n>0?Math.min(n,10000):1};
type Params=Promise<{salesPage?:string;entriesPage?:string}>;
export default async function IncomePage({searchParams}:{searchParams:Params}){
 const identity=await requireDatabaseIdentity();if(identity.role==="seller")redirect("/database/sales");
 const p=await searchParams,sp=pageNum(p.salesPage),ep=pageNum(p.entriesPage);
 const [entries,sales,categories]=await Promise.all([
  identity.supabase.from("financial_entries_effective").select("id,occurred_on,kind,category,description,amount,payment_method,reference,correction_reason,corrected_by,correction_created_at",{count:"exact"}).eq("kind","other_income").order("occurred_on",{ascending:false}).range((ep-1)*size,ep*size-1),
  identity.supabase.from("sales").select("id,total,payment_method,status,created_at",{count:"exact"}).order("created_at",{ascending:false}).range((sp-1)*size,sp*size-1),
  identity.supabase.from("financial_categories").select("name").eq("kind","other_income").eq("is_active",true).order("name")
 ]);
 if(entries.error||sales.error||categories.error)return <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-900">No se pudo consultar el registro financiero de Supabase.</p>;
 const saleRows=(sales.data||[]).map(s=>({id:s.id,occurred_on:s.created_at.slice(0,10),kind:"sale",category:"Mercancía / servicio",description:"Folio "+s.id.slice(0,8)+(s.status==="completed"?"":" · "+s.status),amount:s.total,payment_method:s.payment_method,reference:s.id}));
 return <div className="space-y-5"><header><p className="text-sm font-semibold text-[#247A57]">Base de pruebas · ventas POS enlazadas automáticamente</p><h1 className="font-display text-3xl font-bold text-[#142B24]">Ingresos</h1><p className="mt-2 text-sm text-gray-600">Las ventas se consultan directamente desde el POS y nunca se duplican como entradas manuales. Historial paginado desde Supabase.</p></header>
 <LedgerForm kind="other_income" categories={(categories.data||[]).map(c=>c.name)}/>
 <section><h2 className="mb-3 font-display text-xl font-bold">Ventas POS</h2><LedgerTable rows={saleRows}/><PageNavigation pathname="/database/income" param="salesPage" page={sp} pageSize={size} total={sales.count||0}/></section>
 <section><h2 className="mb-3 font-display text-xl font-bold">Otros ingresos</h2><LedgerTable rows={entries.data||[]} allowCorrections pagination={{pathname:"/database/income",param:"entriesPage",page:ep,pageSize:size,total:entries.count||0}}/></section></div>
}
