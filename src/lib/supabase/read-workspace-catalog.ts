import "server-only";
import type { requireDatabaseIdentity } from "./identity";
import { workspaceCatalog, type WorkspaceFilters } from "./workspace-catalog";

type Identity = Awaited<ReturnType<typeof requireDatabaseIdentity>>;

export async function readWorkspaceCatalog(
  identity: Identity,
  filters: WorkspaceFilters = {mode:"selection",query:"",page:0},
  signal?: AbortSignal,
) {
  const request = identity.supabase.rpc("rpc_workspace_catalog", {
    p_query: filters.query,
    p_category: filters.category ?? null,
    p_page: filters.page,
    p_active_only: filters.mode === "selection",
  });
  const result = await (signal ? request.abortSignal(signal) : request);
  const parsed = workspaceCatalog.safeParse(result.data);
  if (result.error || !parsed.success) return null;
  const catalog = parsed.data;
  if (filters.mode !== "catalog" || identity.role === "seller" || !catalog.items.length) {
    return catalog;
  }
  const costsRequest = identity.supabase.from("product_costs").select("product_id,average_cost")
    .in("product_id", catalog.items.map(row => row.id));
  const costs = await (signal ? costsRequest.abortSignal(signal) : costsRequest);
  if (costs.error) return null;
  const byProduct = new Map(costs.data.map(row => [row.product_id, Number(row.average_cost)]));
  return {...catalog,items:catalog.items.map(row => ({...row,average_cost:byProduct.get(row.id) ?? null}))};
}
