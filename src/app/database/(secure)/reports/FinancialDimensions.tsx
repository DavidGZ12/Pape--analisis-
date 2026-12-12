import { z } from "zod";
import { formatMx } from "@/lib/finance/database-report";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";

const shape=z.object({
  methods:z.array(z.object({method:z.string(),net:z.string()})),
  expenses:z.array(z.object({category:z.string(),amount:z.string()})),
});
const paymentLabels:Record<string,string>={cash:"Efectivo",card:"Tarjeta",transfer:"Transferencia"};
export async function FinancialDimensions({identity,from,to}:{
  identity:Awaited<ReturnType<typeof requireDatabaseIdentity>>;from:string;to:string;
}) {
  const result=await identity.supabase.rpc("rpc_financial_dimensions",{p_from:from,p_to:to});
  const parsed=shape.safeParse(result.data);
  if(result.error||!parsed.success)return <p role="alert">Desglose financiero no disponible.</p>;
  const sections=[
    {title:"Flujo neto por método de pago",rows:parsed.data.methods.map(row=>[paymentLabels[row.method]??row.method,row.net])},
    {title:"Gastos operativos por categoría",rows:parsed.data.expenses.map(row=>[row.category,row.amount])},
  ];
  return <div className="grid gap-4 md:grid-cols-2">{sections.map(section=><section key={section.title} className="rounded-xl border bg-white p-4">
    <h2 className="font-bold">{section.title}</h2>
    <p className="text-sm">{from} a {to} · MXN</p>
    {section.rows.length?<table className="w-full text-left text-sm"><thead><tr><th scope="col">Concepto</th><th scope="col">Importe</th></tr></thead>
    <tbody>{section.rows.map(([label,value])=><tr key={label} className="border-t"><th scope="row" className="py-2">{label}</th><td>{formatMx(value)}</td></tr>)}</tbody></table>:<p>Sin movimientos en el periodo.</p>}
  </section>)}</div>;
}
