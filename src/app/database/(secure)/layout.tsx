import Link from "next/link";
import { signOutAction } from "../auth-actions";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";

export const dynamic = "force-dynamic";

export default async function DatabaseWorkspaceLayout({
  children
}: Readonly<{ children: React.ReactNode }>) {
  const identity = await requireDatabaseIdentity();
  return (
    <div className="database-workspace min-h-screen bg-[#F7F8F4] text-[#202824]">
      <a href="#database-main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3 print:hidden">Saltar al contenido</a>
      <header className="print:hidden flex flex-wrap items-center justify-between gap-3 border-b border-[#dfe6df] bg-white px-4 py-4 md:px-8">
        <div>
          <Link
            href="/mode"
            className="text-xs font-semibold uppercase tracking-wider text-[#247A57]"
          >
            Papelería Leon Bauer · Base de pruebas
          </Link>
          <p className="mt-1 text-sm text-gray-600">
            {identity.displayName} ·{" "}
            {identity.role === "owner"
              ? "Propietario"
              : identity.role === "admin"
                ? "Administrador"
                : "Vendedor"}
          </p>
        </div>
        <nav aria-label="Módulos de pruebas" className="flex flex-wrap gap-2 text-sm">
          <Link href="/database" className="rounded-lg px-3 py-2 hover:bg-[#f5f7f4]">Operación</Link>
          <Link href="/database/sales" className="rounded-lg px-3 py-2 hover:bg-[#f5f7f4]">Punto de venta</Link><Link href="/database/cash" className="rounded-lg px-3 py-2 hover:bg-[#f5f7f4]">Caja y cortes</Link>
          <Link href="/database/catalog" className="rounded-lg px-3 py-2 hover:bg-[#f5f7f4]">Catálogo e inventario</Link>
          {identity.role !== "seller" && (
            <>
              <Link href="/database/inventory-intelligence" className="rounded-lg px-3 py-2 hover:bg-[#f5f7f4]">Inteligencia de inventario</Link>
              <Link href="/database/suppliers" className="rounded-lg px-3 py-2 hover:bg-[#f5f7f4]">Proveedores</Link>
              <Link href="/database/purchases" className="rounded-lg px-3 py-2 hover:bg-[#f5f7f4]">Compras</Link>
              <Link href="/database/services" className="rounded-lg px-3 py-2 hover:bg-[#f5f7f4]">Servicios</Link><Link href="/database/income" className="rounded-lg px-3 py-2 hover:bg-[#f5f7f4]">Ingresos</Link><Link href="/database/expenses" className="rounded-lg px-3 py-2 hover:bg-[#f5f7f4]">Gastos</Link><Link href="/database/investments" className="rounded-lg px-3 py-2 hover:bg-[#f5f7f4]">Inversiones</Link><Link href="/database/capital" className="rounded-lg px-3 py-2 hover:bg-[#f5f7f4]">Capital</Link><Link href="/database/analytics" className="rounded-lg px-3 py-2 hover:bg-[#f5f7f4]">Analítica comercial</Link><Link href="/database/reports" className="rounded-lg px-3 py-2 hover:bg-[#f5f7f4]">Reportes financieros</Link>
              {identity.role === "owner" && <Link href="/database/users" className="rounded-lg px-3 py-2 hover:bg-[#f5f7f4]">Usuarios</Link>}
            </>
          )}
        </nav>
        <form action={signOutAction}>
          <button className="rounded-lg border border-[#d5ddd7] px-4 py-2 text-sm font-semibold hover:bg-[#f5f7f4]">
            Cerrar sesión
          </button>
        </form>
      </header>
      <main id="database-main" tabIndex={-1} className="database-content mx-auto min-w-0 max-w-7xl p-4 md:p-8">{children}</main>
    </div>
  );
}
