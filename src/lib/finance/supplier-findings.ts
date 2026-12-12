import {z} from "zod";

export const supplierFindingsSchema=z.object({total:z.number(),rows:z.array(z.object({
 id:z.string(),product_id:z.string(),sku:z.string(),supplier:z.string(),observed_at:z.string(),prior_at:z.string(),
 latest_cost:z.string(),prior_cost:z.string(),increase_pct:z.string(),impact:z.string(),
}))});
