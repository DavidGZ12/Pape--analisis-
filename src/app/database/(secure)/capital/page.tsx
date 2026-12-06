import { redirect } from "next/navigation";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";
import { LedgerForm, LedgerTable } from "../finance/LedgerForm";
export const dynamic="force-dynamic";
export default async function CapitalPage(){
 const identity=await requireDatabaseIdentity();if(identity.role==="seller")redirect("/database/sales");
 const {data,error}=await identity.supabase.from("financial_entries_effective").select("id,occurred_on,kind,category,description,amount,payment_method,reference").in("kind",["capital_contribution","owner_withdrawal"]).order("occurred_on",{ascending:false}).limit(300);
 if(error)return <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-900">No se pudo consultar capital en Supabase.</p>;
 const rows=data||[];const contributions=rows.filter(x=>x.kind==="capital_contribution").reduce((n,x)=>n+Number(x.amount),0);const withdrawals=rows.filter(x=>x.kind==="owner_withdrawal").reduce((n,x)=>n+Number(x.amount),0);
 return <div className="space-y-5"><header><p className="text-sm font-semibold text-[#247A57]">Movimientos de propietario · no son ventas ni gastos</p><h1 className="font-display text-3xl font-bold text-[#142B24]">Capital</h1><p className="mt-2 text-sm text-gray-600">El acumulado mostrado es un registro administrativo y no representa patrimonio contable sin los datos y criterios contables requeridos.</p></header><div className="grid gap-3 sm:grid-cols-2"><div className="rounded-xl bg-white p-4">Aportaciones registradas: <strong>{contributions.toLocaleString("es-MX",{style:"currency",currency:"MXN"})}</strong></div><div className="rounded-xl bg-white p-4">Flujo neto de aportaciones y retiros: <strong>{(contributions-withdrawals).toLocaleString("es-MX",{style:"currency",currency:"MXN"})}</strong></div></div><div className="grid gap-4 md:grid-cols-2"><LedgerForm kind="capital_contribution" categories={["Aportación del propietario"]}/><LedgerForm kind="owner_withdrawal" categories={["Retiro personal"]}/></div><LedgerTable rows={rows} allowCorrections/></div>
}
