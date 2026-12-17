import { z } from "zod";
import { posCatalogFilters, posCatalogPage } from "./pos-catalog";

const product = posCatalogPage.shape.items.element.extend({
  unit: z.string(),
  min_stock: z.number(),
  supplier_id: z.uuid().nullable(),
  is_active: z.boolean(),
  average_cost: z.number().nullable().optional(),
});
export const workspaceCatalog = posCatalogPage.extend({ items: z.array(product).max(30) });
export const workspaceFilters = posCatalogFilters.omit({favorites:true}).extend({
  mode: z.enum(["selection", "catalog", "all"]).default("selection"),
});
export type WorkspaceCatalog = z.infer<typeof workspaceCatalog>;
export type WorkspaceFilters = z.infer<typeof workspaceFilters>;
export type ProductOption = Pick<z.infer<typeof product>, "id" | "sku" | "name">;
