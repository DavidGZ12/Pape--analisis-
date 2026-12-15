import {z} from "zod";

export const posCatalogFilters=z.object({
  query:z.string().trim().max(120).default(""),
  category:z.uuid().optional(),
  favorites:z.enum(["0","1"]).default("0"),
  page:z.coerce.number().int().min(0).max(100000).default(0),
});

export const posCatalogPage=z.object({
  page:z.number().int().nonnegative(),
  total:z.number().int().nonnegative(),
  items:z.array(z.object({
    id:z.uuid(),sku:z.string(),name:z.string(),stock:z.number(),sale_price:z.number(),
    category_id:z.uuid().nullable(),image_url:z.string().nullable(),is_favorite:z.boolean(),
  })).max(30),
});

export type PosCatalogPage=z.infer<typeof posCatalogPage>;
export type PosProduct=PosCatalogPage["items"][number];
