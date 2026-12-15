import { requireDatabaseIdentity } from "@/lib/supabase/identity";
import { PrintButton } from "./PrintButton";
import { PageNavigation } from "../finance/PageNavigation";
export const dynamic="force-dynamic";
const size=10;
type Params=Promise<{page?:string}>;
function pageNum(v:string|undefined){const n=Number(v);return Number.isInteger(n)&&n>0?Math.min(n,10000):1}
const mx=(v:unknown)=>Number(v||0).toLocaleString("es-MX",{style:"currency",currency:"MXN"});
export default async function CashPage({searchParams}:{searchParams:Params}){
 const identity=await requireDatabaseIdentity();const page=pageNum((await searchParams).page);
 const {data:sessions,error,count}=await identity.supabase.from("cash_sessions").select("id,opened_by,closed_by,opening_amount,expected_amount,counted_amount,opened_at,closed_at,close_snapshot",{count:"exact"}).order("opened_at",{ascending:false}).range((page-1)*size,page*size-1);
 if(error)return <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-900">No se pudieron consultar sesiones de caja en Supabase.</p>;
 const ids=(sessions||[]).map(s=>s.id);
 const [movements,sales]=await Promise.all([
  ids.length?identity.supabase.from("cash_movements").select("id,session_id,kind,flow,payment_method,amount,created_at").in("session_id",ids).order("created_at",{ascending:false}):Promise.resolve({data:[],error:null}),
  ids.length?identity.supabase.from("sales").select("id,cash_session_id,total,status,payment_method,created_at").in("cash_session_id",ids).order("created_at",{ascending:false}):Promise.resolve({data:[],error:null})
 ]);
 if(movements.error||sales.error)return <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-900">No se pudieron consultar los movimientos visibles. No se usaron datos DEMO.</p>;
 return <div className="space-y-5"><header className="screen-heading"><p className="text-sm font-semibold text-[#247A57]">Cortes históricos · zona horaria America/Mexico_City</p><h1 className="font-display text-3xl font-bold text-[#142B24]">Caja y cortes</h1><p className="mt-2 text-sm text-gray-600">Las cifras cerradas se leen de la fotografía inmutable del corte. Las operaciones posteriores no reescriben ese registro.</p></header>
  <div className="space-y-4">{(sessions||[]).map(s=>{const snap=(s.close_snapshot||null) as Record<string,unknown>|null;const ms=(movements.data||[]).filter(m=>m.session_id===s.id);const ss=(sales.data||[]).filter(v=>v.cash_session_id===s.id);const byMethod=["cash","card","transfer"].map(method=>({method,total:ss.filter(v=>v.payment_method===method&&v.status==="completed").reduce((n,v)=>n+Number(v.total),0)}));return <article data-cash-session className="cash-session space-y-4 rounded-2xl border bg-white p-5" key={s.id}>
   <div className="flex flex-wrap items-start justify-between gap-3 screen-only"><div><h2 className="font-semibold">Caja {s.id.slice(0,8)} · {s.closed_at?"Cerrada":"Abierta"}</h2><p className="text-sm text-gray-500">{new Date(s.opened_at).toLocaleString("es-MX",{timeZone:"America/Mexico_City"})} · apertura por {s.opened_by}</p></div>{s.closed_at&&snap&&<PrintButton/>}</div>
   <section className="cash-snapshot"><h2 className="font-display text-xl font-bold">Comprobante de corte {s.id.slice(0,8)}</h2>{snap?<><p className="text-sm">Cierre: {String(snap.closed_at)} · responsable {String(snap.closed_by)}</p><dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[["Fondo inicial","opening_amount"],["Entradas en efectivo","cash_inflows"],["Salidas en efectivo","cash_outflows"],["Efectivo esperado","expected_amount"],["Efectivo contado","counted_amount"],["Diferencia","difference"]].map(([label,key])=><div key={key} className="rounded-lg bg-[#F7F8F4] p-3"><dt className="text-xs text-gray-600">{label}</dt><dd className="mt-1 font-semibold tabular-nums">{mx(snap[key])}</dd></div>)}</dl><p className="text-xs text-gray-500">Snapshot guardado al cierre. No incluye ni se modifica por operaciones posteriores.</p></>:<p className="text-sm text-gray-600">Sesión abierta; no existe corte todavía. Fondo inicial: {mx(s.opening_amount)}.</p>}</section>
   <section className="screen-only"><h3 className="mb-2 font-semibold">Actividad asociada a la sesión</h3><div className="mb-3 grid gap-2 sm:grid-cols-3">{byMethod.map(x=><p key={x.method} className="rounded bg-[#f7f8f4] p-3 text-sm">Ventas {x.method}: {mx(x.total)}</p>)}</div>{ms.length>0?<div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-[#F7F8F4]"><tr>{["Fecha","Movimiento","Flujo","Método","Importe"].map(x=><th key={x} scope="col" className="px-3 py-2">{x}</th>)}</tr></thead><tbody>{ms.map(m=><tr key={m.id} className="border-t"><td className="px-3 py-2">{new Date(m.created_at).toLocaleString("es-MX",{timeZone:"America/Mexico_City"})}</td><td className="px-3 py-2">{m.kind}</td><td className="px-3 py-2">{m.flow}</td><td className="px-3 py-2">{m.payment_method}</td><td className="px-3 py-2">{mx(m.amount)}</td></tr>)}</tbody></table></div>:<p className="p-3 text-sm text-gray-600">Sin movimientos para mostrar.</p>}</section>
  </article>})}{!sessions?.length&&<p className="rounded-xl border bg-white p-5 text-sm">No hay sesiones visibles.</p>}</div>
  <PageNavigation pathname="/database/cash" param="page" page={page} pageSize={size} total={count||0}/>
 </div>
}
