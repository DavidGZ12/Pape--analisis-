import { redirect } from "next/navigation";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";
import { parseIncomeBreakdown } from "@/lib/finance/database-report";
import { LedgerForm,LedgerTable,type LedgerRow } from "../finance/LedgerForm";
import { PageNavigation } from "../finance/PageNavigation";
import { fetchLedgerPage,ledgerFilterParams,parseLedgerFilters,type QueryFilters } from "@/lib/supabase/ledger-filters";
export const dynamic="force-dynamic";
const size=25;
const pageNum=(v:string|undefined)=>{const n=Number(v);return Number.isInteger(n)&&n>0?Math.min(n,10000):1};
type Params=Promise<{salesPage?:string;entriesPage?:string;from?:string;to?:string;method?:string;category?:string;q?:string}>;
const today=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Mexico_City"}).format(new Date());
const firstDay=today.slice(0,8)+"01";
export default async function IncomePage({searchParams}:{searchParams:Params}){
 const identity=await requireDatabaseIdentity();if(identity.role==="seller")redirect("/database/sales");
 const p=await searchParams,sp=pageNum(p.salesPage),ep=pageNum(p.entriesPage),parsedFilters=parseLedgerFilters(p),from=parsedFilters.from||firstDay,to=parsedFilters.to||today,filters={...parsedFilters,from,to};
 const entriesQuery=identity.supabase.from("financial_entry_history").select("id,occurred_on,kind,category,description,amount,payment_method,reference,receipt_url,created_by,created_by_name,correction_reason,corrected_by,corrected_by_name,correction_created_at,original_amount,original_category,original_description,original_occurred_on",{count:"exact"}).eq("kind","other_income").order("occurred_on",{ascending:false});const entriesPage=fetchLedgerPage<LedgerRow>(entriesQuery as unknown as QueryFilters,filters,(ep-1)*size,ep*size-1);
 let salesQuery=identity.supabase.from("sales").select("id,total,payment_method,status,created_at",{count:"exact"}).order("created_at",{ascending:false});if(filters.from)salesQuery=salesQuery.gte("created_at",`${filters.from}T00:00:00`);if(filters.to)salesQuery=salesQuery.lt("created_at",`${filters.to}T23:59:59.999`);if(filters.method)salesQuery=salesQuery.eq("payment_method",filters.method);if(filters.q)salesQuery=salesQuery.ilike("id",`%${filters.q}%`);
 const [entries,sales,categories,breakdownResult]=await Promise.all([entriesPage,salesQuery.range((sp-1)*size,sp*size-1),identity.supabase.from("financial_categories").select("name").eq("kind","other_income").eq("is_active",true).order("name"),identity.supabase.rpc("rpc_income_breakdown",{p_from:from,p_to:to})]);
 if(entries.error||sales.error||categories.error||breakdownResult.error)return <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-900">No se pudo consultar el registro financiero de Supabase.</p>;
 const parsed=parseIncomeBreakdown(breakdownResult.data);if(!parsed.success)return <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-900">El desglose de ingresos devolvió datos no válidos.</p>;
 const saleRows=(sales.data||[]).map(s=>({id:s.id,occurred_on:s.created_at.slice(0,10),kind:"sale",category:"Mercancía / servicio",description:"Folio "+s.id.slice(0,8)+(s.status==="completed"?"":" · "+s.status),amount:s.total,payment_method:s.payment_method,reference:s.id}));
 return <div className="space-y-5"><header><p className="text-sm font-semibold text-[#247A57]">Base de pruebas · ventas POS enlazadas automáticamente</p><h1 className="font-display text-3xl font-bold text-[#142B24]">Ingresos</h1><p className="mt-2 text-sm text-gray-600">Las ventas se consultan del POS, sin duplicar registros. El desglose incluye mercancía, servicios y otros ingresos; devoluciones y cancelaciones por fecha efectiva. Periodo: {from}–{to}.</p></header>
 <LedgerForm actorId={identity.user.id} kind="other_income" categories={(categories.data||[]).map(c=>c.name)}/>
 <section><h2 className="mb-3 font-display text-xl font-bold">Ingresos netos por categoría</h2><div className="overflow-x-auto rounded-2xl border bg-white"><table className="w-full text-left text-sm"><thead className="bg-[#f7f8f4]"><tr>{["Tipo","Categoría","Bruto","Cancelaciones","Devoluciones","Neto"].map(x=><th key={x} className="px-4 py-3">{x}</th>)}</tr></thead><tbody>
 {parsed.data.map((row)=> (
  <tr key={row.income_type+row.category} className="border-t">
   <td className="px-4 py-3">{row.income_type==="merchandise"?"Mercancía":row.income_type==="service"?"Servicios":"Otros ingresos"}</td>
   <td className="px-4 py-3">{row.category}</td>
   {[row.gross_amount,row.cancellation_amount,row.refund_amount,row.net_amount].map((amount,index)=>(
    <td key={index} className="px-4 py-3 tabular-nums">{Number(amount).toLocaleString("es-MX",{style:"currency",currency:"MXN"})}</td>
   ))}
  </tr>
 ))}
 {!parsed.data.length&&<tr><td colSpan={6} className="p-5 text-gray-500">Sin ingresos en el periodo seleccionado.</td></tr>}
 </tbody></table></div></section>
 <section><h2 className="mb-3 font-display text-xl font-bold">Ventas POS (solo lectura)</h2><LedgerTable rows={saleRows}/><PageNavigation pathname="/database/income" param="salesPage" page={sp} pageSize={size} total={sales.count||0} filters={ledgerFilterParams(filters)}/></section>
 <section><h2 className="mb-3 font-display text-xl font-bold">Otros ingresos</h2><LedgerTable rows={entries.data||[]} actorId={identity.user.id} allowCorrections filters={filters} categories={(categories.data||[]).map(c=>c.name)} pagination={{pathname:"/database/income",param:"entriesPage",page:ep,pageSize:size,total:entries.count||0,filters:ledgerFilterParams(filters)}}/></section></div>
}
