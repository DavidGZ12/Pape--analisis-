import { z } from "zod";

const idempotencyKey = z.string().uuid();
const positiveQuantity = z
  .string()
  .regex(/^(?:0*[1-9]\d{0,10})(?:\.\d{1,3})?$/, "Cantidad inválida");
const unitCost = z.string().regex(/^(?:0|[1-9]\d{0,9})(?:\.\d{1,4})?$/, "Costo inválido");
const cashAmount = z.string().regex(/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/, "Importe inválido");

export const paymentMethodSchema = z.enum(["cash", "card", "transfer"]);

export const saleRequestSchema = z.object({
  items: z
    .array(
      z.object({
        product_id: z.string().uuid(),
        quantity: positiveQuantity
      })
    )
    .min(1)
    .max(100)
    .superRefine((items, ctx) => {
      const ids = new Set<string>();
      for (const [index, item] of items.entries()) {
        if (ids.has(item.product_id)) {
          ctx.addIssue({
            code: "custom",
            path: [index, "product_id"],
            message: "Consolida las cantidades de cada artículo."
          });
        }
        ids.add(item.product_id);
      }
    }),
  payment_method: paymentMethodSchema,
  idempotency_key: idempotencyKey
});

export const purchaseRequestSchema = z.object({
  supplier_id: z.string().uuid(),
  product_id: z.string().uuid(),
  quantity: positiveQuantity,
  unit_cost: unitCost,
  payment_method: paymentMethodSchema,
  idempotency_key: idempotencyKey
});

export const cashOpenRequestSchema = z.object({
  opening_amount: cashAmount,
  idempotency_key: idempotencyKey
});

export const cashCloseRequestSchema = z.object({
  session_id: z.string().uuid(),
  counted_amount: cashAmount,
  idempotency_key: idempotencyKey
});

export type ActionState = {
  status: "idle" | "success" | "error";
  message: string;
  idempotencyKey?: string;
};
