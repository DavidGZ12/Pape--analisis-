import { describe, expect, it } from "vitest";
import { readSupabaseTestConfig } from "./public-config";
import {
  cashCloseRequestSchema,
  cashOpenRequestSchema,
  purchaseRequestSchema,
  saleRequestSchema
} from "./contracts";

const key = "11111111-1111-4111-8111-111111111111";
const product = "22222222-2222-4222-8222-222222222222";
const supplier = "33333333-3333-4333-8333-333333333333";
const session = "44444444-4444-4444-8444-444444444444";

describe("Supabase test-mode boundaries and RPC contracts", () => {
  it("does not enable test mode without an explicit mode value", () => {
    expect(
      readSupabaseTestConfig({
        NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "safe-anon-key-value"
      })
    ).toBeNull();
  });

  it("rejects a service_role JWT in the public key setting", () => {
    const payload = Buffer.from(JSON.stringify({ role: "service_role" })).toString("base64url");
    expect(
      readSupabaseTestConfig({
        NEXT_PUBLIC_SUPABASE_MODE: "test",
        NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "header." + payload + ".signature"
      })
    ).toBeNull();
  });

  it("accepts only valid explicit Supabase test configuration", () => {
    expect(
      readSupabaseTestConfig({
        NEXT_PUBLIC_SUPABASE_MODE: "test",
        NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "safe-anon-key-value"
      })?.url
    ).toBe("http://127.0.0.1:54321");
  });

  it("keeps hosted projects disabled until separate production authorization exists", () => {
    expect(
      readSupabaseTestConfig({
        NEXT_PUBLIC_SUPABASE_MODE: "test",
        NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "safe-anon-key-value"
      })
    ).toBeNull();
  });

  it("validates sale quantities and payment method before RPC", () => {
    expect(
      saleRequestSchema.safeParse({
        items: [{ product_id: product, quantity: "2" }],
        payment_method: "cash",
        idempotency_key: key
      }).success
    ).toBe(true);
    expect(
      saleRequestSchema.safeParse({
        items: [{ product_id: product, quantity: "-2" }],
        payment_method: "cash",
        idempotency_key: key
      }).success
    ).toBe(false);
    expect(
      saleRequestSchema.safeParse({
        items: [
          { product_id: product, quantity: "1" },
          { product_id: product, quantity: "1" }
        ],
        payment_method: "cash",
        idempotency_key: key
      }).success
    ).toBe(false);
  });

  it("validates four-decimal purchase costs and rejects negative inputs", () => {
    expect(
      purchaseRequestSchema.safeParse({
        supplier_id: supplier,
        product_id: product,
        quantity: "100",
        unit_cost: "10.1234",
        payment_method: "transfer",
        idempotency_key: key
      }).success
    ).toBe(true);
    expect(
      purchaseRequestSchema.safeParse({
        supplier_id: supplier,
        product_id: product,
        quantity: "100",
        unit_cost: "-10",
        payment_method: "transfer",
        idempotency_key: key
      }).success
    ).toBe(false);
    expect(
      purchaseRequestSchema.safeParse({
        supplier_id: supplier,
        product_id: product,
        quantity: "100",
        unit_cost: "10.12345",
        payment_method: "transfer",
        idempotency_key: key
      }).success
    ).toBe(false);
  });

  it("requires a valid cash session and cent-precision amount for closing", () => {
    expect(
      cashOpenRequestSchema.safeParse({ opening_amount: "100.00", idempotency_key: key }).success
    ).toBe(true);
    expect(
      cashCloseRequestSchema.safeParse({
        session_id: session,
        counted_amount: "42.50",
        idempotency_key: key
      }).success
    ).toBe(true);
    expect(
      cashCloseRequestSchema.safeParse({
        session_id: session,
        counted_amount: "42.501",
        idempotency_key: key
      }).success
    ).toBe(false);
  });
});
