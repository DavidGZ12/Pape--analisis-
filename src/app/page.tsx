"use client";

import { useState } from "react";
import { Activity, ArrowDownRight, ArrowUpRight, BarChart3, Bell, BookOpen, Boxes, BriefcaseBusiness, CalendarDays, ChevronDown, CircleDollarSign, ClipboardList, CreditCard, FileText, LayoutDashboard, Menu, Package, Plus, Search, Settings, ShoppingBag, ShoppingCart, Sparkles, TrendingUp, Wallet, X } from "lucide-react";

const products = [
  { name: "Cuaderno profesional", category: "Cuadernos", price: 48, units: 32, color: "#E8F0E9" },
  { name: "Bolígrafo punto fino", category: "Escritura", price: 12, units: 86, color: "#F5EEDC" },
  { name: "Papel bond carta", category: "Papelería", price: 98, units: 14, color: "#E9EDF3" },
  { name: "Colores 12 piezas", category: "Arte", price: 64, units: 21, color: "#F3E8E3" }
];
const nav = [
  { label: "General", items: [["Dashboard", LayoutDashboard], ["Punto de venta", ShoppingCart], ["Inventario", Boxes], ["Compras y proveedores", Package]] },
  { label: "Administración", items: [["Precios y rentabilidad", TrendingUp], ["Ingresos y gastos", CircleDollarSign], ["Caja y cortes", Wallet], ["Inversiones y capital", BriefcaseBusiness]] },
  { label: "Análisis", items: [["Reportes", BarChart3], ["Leon Bauer Insights", Sparkles], ["Usuarios y configuración", Settings]] }
] as const;

export default function Home() {
  const [active, setActive] = useState("Dashboard");
  const [query, setQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const visibleProducts = products.filter(p => p.name.toLowerCase().includes(query.toLowerCase()) || p.category.toLowerCase().includes(query.toLowerCase()));
  const amount = (n:number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN" });
  return <div className="min-h-screen bg-ivory md:flex">
    <aside className={`fixed inset-y-0 left-0 z-30 flex w-[248px] flex-col bg-forest text-white transition-transform md:static md:translate-x-0 ${menuOpen ? "translate-x-0" : "-translate-x-full"}`}>
      <div className="flex items-center gap-3 border-b border-white/10 px-6 py-6">
        <div className="grid h-11 w-11 place-items-center rounded-full border border-gold/70 text-gold"><span className="font-display text-lg font-extrabold">LB</span></div>
        <div><div className="font-display text-sm font-bold tracking-wide">LEON BAUER</div><div className="mt-0.5 text-[10px] uppercase tracking-[.22em] text-white/55">Papelería</div></div>
        <button aria-label="Cerrar menú" onClick={()=>setMenuOpen(false)} className="ml-auto md:hidden"><X size={18}/></button>
      </div>
      <div className="px-4 py-5">{nav.map(group=><section key={group.label} className="mb-6"><p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[.18em] text-white/40">{group.label}</p>{group.items.map(([label,Icon])=><button key={label} onClick={()=>{setActive(label);setMenuOpen(false)}} className={`mb-1 flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[13px] transition ${active===label?"bg-white/10 text-white":"text-white/65 hover:bg-white/5 hover:text-white"}`}><Icon size={17} strokeWidth={1.8}/>{label}</button>)}</section>)}</div>
      <div className="mt-auto p-4"><div className="rounded-xl border border-white/10 bg-white/5 p-4"><div className="flex items-center gap-2 text-xs font-semibold"><Activity size={15} className="text-gold"/>Modo demostración</div><p className="mt-2 text-[11px] leading-relaxed text-white/55">Datos de ejemplo. Conecta Supabase para operar con información persistente.</p></div></div>
    </aside>
    {menuOpen && <button aria-label="Cerrar menú" className="fixed inset-0 z-20 bg-black/30 md:hidden" onClick={()=>setMenuOpen(false)}/>}
    <main className="min-w-0 flex-1">
      <header className="sticky top-0 z-10 flex h-[72px] items-center justify-between border-b border-forest/5 bg-ivory/90 px-5 backdrop-blur md:px-9">
        <div className="flex items-center gap-3"><button aria-label="Abrir menú" className="md:hidden" onClick={()=>setMenuOpen(true)}><Menu size={21}/></button><div><p className="text-xs text-graphite/45">Papelería Leon Bauer / <span className="text-graphite/75">{active}</span></p><h1 className="font-display text-lg font-bold text-forest">{active}</h1></div></div>
        <div className="flex items-center gap-3"><div className="hidden items-center gap-2 rounded-full border border-forest/10 px-3 py-2 text-xs text-graphite/60 sm:flex"><CalendarDays size={14}/> Hoy · Demo <ChevronDown size={13}/></div><button aria-label="Notificaciones" className="relative rounded-full p-2 hover:bg-forest/5"><Bell size={18}/><i className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-jade"/></button><div className="grid h-9 w-9 place-items-center rounded-full bg-[#E4E9E0] text-xs font-bold text-forest">LB</div></div>
      </header>
      <div className="mx-auto max-w-[1440px] p-5 md:p-9">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><div className="mb-2 inline-flex items-center gap-2 rounded-full bg-[#EAF0E8] px-3 py-1 text-[11px] font-semibold text-jade"><span className="h-1.5 w-1.5 rounded-full bg-jade"/> DEMOSTRACIÓN · cifras ilustrativas</div><h2 className="font-display text-2xl font-bold tracking-tight text-forest md:text-[30px]">Buenos días, Leon Bauer</h2><p className="mt-1 text-sm text-graphite/55">Resumen general de tu papelería para hoy.</p></div><button onClick={()=>setActive("Punto de venta")} className="inline-flex items-center gap-2 rounded-lg bg-jade px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-forest"><Plus size={17}/> Nueva venta</button></div>
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Metric title="Ventas de hoy" value={amount(12840)} change="+12.8%" icon={ShoppingBag} up/>
          <Metric title="Utilidad bruta estimada" value={amount(4320)} change="33.6% margen" icon={TrendingUp} up/>
          <Metric title="Productos en inventario" value="1,284" change="18 por resurtir" icon={Boxes}/>
          <Metric title="Gastos del mes" value={amount(8940)} change="−4.2% vs. mes anterior" icon={CreditCard}/>
        </section>
        <div className="mt-5 grid gap-5 xl:grid-cols-[1.65fr_1fr]">
          <section className="rounded-2xl border border-forest/5 bg-white p-5 shadow-sm md:p-6"><div className="flex items-center justify-between"><div><h3 className="font-display text-base font-bold text-forest">Ritmo de ventas</h3><p className="mt-1 text-xs text-graphite/50">Comportamiento de los últimos 7 días · datos de ejemplo</p></div><button className="rounded-lg border border-forest/10 px-3 py-2 text-xs font-medium">Esta semana <ChevronDown size={13} className="ml-2 inline"/></button></div><div className="mt-7 flex h-[190px] items-end gap-3 md:gap-5">{[42,60,49,76,57,91,68].map((n,i)=><div key={i} className="flex h-full flex-1 flex-col justify-end gap-2"><div className="flex-1"/><div style={{height:n+"%"}} className={`w-full rounded-t-md ${i===5?"bg-jade":"bg-[#DDE8DF]"}`}/><span className="text-center text-[10px] text-graphite/40">{["L","M","M","J","V","S","D"][i]}</span></div>)}</div></section>
          <section className="rounded-2xl border border-forest/5 bg-forest p-5 text-white shadow-sm md:p-6"><div className="flex items-center gap-2 text-gold"><Sparkles size={17}/><h3 className="font-display text-base font-bold">Leon Bauer Insights</h3></div><p className="mt-2 text-xs text-white/50">Reglas sobre datos de demostración</p><div className="mt-5 space-y-4"><Insight title="Revisa el resurtido" text="Papel bond carta tiene 14 unidades; el mínimo de ejemplo es 16."/><Insight title="Mejor desempeño" text="Cuadernos registra el mayor ingreso de la semana en esta muestra."/><Insight title="Margen a vigilar" text="Valida costos antes de cambiar precios para mantener tu utilidad."/></div></section>
        </div>
        <div className="mt-5 grid gap-5 xl:grid-cols-[1.65fr_1fr]">
          <section className="overflow-hidden rounded-2xl border border-forest/5 bg-white shadow-sm"><div className="flex flex-wrap items-center justify-between gap-3 p-5 md:px-6"><div><h3 className="font-display text-base font-bold text-forest">Productos destacados</h3><p className="mt-1 text-xs text-graphite/50">Inventario de muestra · últimos movimientos</p></div><div className="flex items-center gap-2 rounded-lg border border-forest/10 px-3 py-2"><Search size={15} className="text-graphite/40"/><input aria-label="Buscar productos" placeholder="Buscar producto" value={query} onChange={e=>setQuery(e.target.value)} className="w-32 bg-transparent text-xs outline-none"/></div></div><div className="overflow-x-auto"><table className="w-full min-w-[480px] text-left text-xs"><thead className="bg-[#F8F9F6] text-[10px] uppercase tracking-wider text-graphite/45"><tr><th className="px-6 py-3 font-semibold">Producto</th><th className="px-4 py-3 font-semibold">Categoría</th><th className="px-4 py-3 font-semibold">Precio</th><th className="px-4 py-3 text-right font-semibold">Existencia</th></tr></thead><tbody>{visibleProducts.map(p=><tr key={p.name} className="border-t border-forest/5"><td className="px-6 py-3.5"><span className="mr-3 inline-grid h-8 w-8 place-items-center rounded-lg text-jade" style={{background:p.color}}><BookOpen size={15}/></span><span className="font-semibold text-graphite">{p.name}</span></td><td className="px-4 py-3.5 text-graphite/55">{p.category}</td><td className="px-4 py-3.5 font-semibold">{amount(p.price)}</td><td className="px-4 py-3.5 text-right">{p.units} pzas</td></tr>)}{visibleProducts.length===0&&<tr><td className="p-7 text-center text-graphite/40" colSpan={4}>Sin coincidencias</td></tr>}</tbody></table></div><button onClick={()=>setActive("Inventario")} className="border-t border-forest/5 px-6 py-3 text-xs font-semibold text-jade hover:text-forest">Ver inventario completo →</button></section>
          <section className="rounded-2xl border border-forest/5 bg-white p-5 shadow-sm md:p-6"><div className="flex items-center justify-between"><div><h3 className="font-display text-base font-bold text-forest">Actividad reciente</h3><p className="mt-1 text-xs text-graphite/50">Ejemplos, no son movimientos reales</p></div><ClipboardList size={18} className="text-jade"/></div><div className="mt-5 space-y-5"><ActivityRow title="Venta mostrador" detail="2 artículos · 12:42" value="+$246.00" positive/><ActivityRow title="Compra de mercancía" detail="Proveedor Escolar · 11:18" value="−$1,840.00"/><ActivityRow title="Venta mostrador" detail="4 artículos · 10:56" value="+$528.00" positive/><ActivityRow title="Gasto de servicios" detail="Electricidad · Ayer" value="−$630.00"/></div></section>
        </div>
        <footer className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-forest/10 pt-5 text-[11px] text-graphite/45"><span>© 2026 Papelería Leon Bauer · Aplicación en desarrollo</span><span className="inline-flex items-center gap-1"><FileText size={13}/> Las cifras mostradas son ilustrativas</span></footer>
      </div>
    </main>
  </div>;
}

function Metric({title,value,change,icon:Icon,up}:{title:string;value:string;change:string;icon:typeof Wallet;up?:boolean}) {
 return <article className="rounded-2xl border border-forest/5 bg-white p-5 shadow-sm"><div className="flex items-center justify-between"><span className="text-xs font-medium text-graphite/55">{title}</span><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#EEF3EC] text-jade"><Icon size={17}/></span></div><p className="mt-4 font-display text-[25px] font-bold tracking-tight text-forest">{value}</p><p className={`mt-1 flex items-center gap-1 text-[11px] ${up?"text-jade":"text-graphite/45"}`}>{up?<ArrowUpRight size={13}/>:<ArrowDownRight size={13}/>} {change}</p></article>
}
function Insight({title,text}:{title:string;text:string}) { return <div className="border-l border-gold/70 pl-3"><h4 className="text-xs font-semibold">{title}</h4><p className="mt-1 text-[11px] leading-relaxed text-white/60">{text}</p></div> }
function ActivityRow({title,detail,value,positive}:{title:string;detail:string;value:string;positive?:boolean}) { return <div className="flex items-center justify-between gap-3"><div><p className="text-xs font-semibold text-graphite">{title}</p><p className="mt-1 text-[10px] text-graphite/45">{detail}</p></div><span className={`text-xs font-bold ${positive?"text-jade":"text-graphite"}`}>{value}</span></div> }
