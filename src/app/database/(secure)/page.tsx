import {posCatalogPage} from "@/lib/supabase/pos-catalog";
import { requireDatabaseIdentity } from "@/lib/supabase/identity";
import { readDatabaseWorkspace } from "@/lib/supabase/repository";
import { DatabaseOperations } from "./DatabaseOperations";

export const dynamic = "force-dynamic";

export default async function DatabaseWorkspacePage() {
  const identity = await requireDatabaseIdentity();
  const [workspace,catalogResult]=await Promise.all([
    readDatabaseWorkspace(identity.supabase,identity.user.id,identity.role,{includeProducts:identity.role!=="seller"}),
    identity.supabase.rpc("rpc_pos_catalog"),
  ]);
  const catalog=posCatalogPage.safeParse(catalogResult.data);

  return (
    <div>
      <div className="mb-6">
        <p className="text-sm font-semibold text-[#247A57]">Conectado al proyecto de pruebas</p>
        <h1 className="mt-1 font-display text-3xl font-bold text-[#142B24]">Operación</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-gray-600">
          El catálogo se consulta con la sesión actual. Los precios/costos restringidos nunca se
          solicitan en esta pantalla; venta y compra usan funciones transaccionales autorizadas por
          PostgreSQL.
        </p>
      </div>
      {workspace.error && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900"
        >
          No se pudo consultar Supabase. No se guardará ninguna operación localmente. Recarga o
          vuelve a iniciar sesión cuando se restablezca la conexión.
        </div>
      )}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <DatabaseOperations
          actorId={identity.user.id}
          role={identity.role}
          products={workspace.products}
          initialCatalog={!catalogResult.error&&catalog.success?catalog.data:null}
          suppliers={workspace.suppliers}
          categories={workspace.categories}
          cashSession={workspace.cashSession}
        />
        <aside className="h-fit rounded-2xl border border-[#dfe6df] bg-white p-5 shadow-sm">
          <h2 className="font-display text-lg font-bold text-[#142B24]">Tus ventas recientes</h2>
          <p className="mt-1 text-xs text-gray-500">
            Periodo: últimos 10 folios propios. Datos del servidor.
          </p>
          <div className="mt-3 divide-y">
            {workspace.sales.map((sale) => (
              <div key={sale.id} className="py-3 text-sm">
                <strong>{sale.receipt_number}</strong>
                <span className="ml-2 text-gray-500">{sale.status}</span>
                <small className="mt-1 block text-gray-500">
                  {new Date(sale.created_at).toLocaleString("es-MX")}
                </small>
              </div>
            ))}
            {!workspace.sales.length && (
              <p className="py-4 text-sm text-gray-500">Aún no hay ventas propias.</p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
