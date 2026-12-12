export type LedgerFilters = {
  from: string;
  to: string;
  method: "" | "cash" | "card" | "transfer";
  category: string;
  q: string;
};

export type QueryFilters = {
  gte(column: string, value: string): QueryFilters;
  lte(column: string, value: string): QueryFilters;
  eq(column: string, value: string): QueryFilters;
  or(filters: string): QueryFilters;
};
export type LedgerPage<Row> = { data: Row[] | null; error: { message: string } | null; count: number | null };
type PaginatedQuery<Row> = QueryFilters & { range(from: number, to: number): PromiseLike<LedgerPage<Row>> };

function date(value: string | undefined): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const parsed = new Date(value + "T00:00:00.000Z");
  return Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== value ? "" : value;
}

export function parseLedgerFilters(params: {
  from?: string;
  to?: string;
  method?: string;
  category?: string;
  q?: string;
}): LedgerFilters {
  let from = date(params.from);
  let to = date(params.to);
  if (from && to && from > to) {
    from = "";
    to = "";
  }
  const method = ["cash", "card", "transfer"].includes(params.method || "")
    ? (params.method as LedgerFilters["method"])
    : "";
  const category = (params.category || "").trim().slice(0, 80);
  // PostgREST .or() uses a filter-expression grammar. Keep user text out of
  // delimiters/wildcards and bound its length before constructing the filter.
  const q = (params.q || "")
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N} .#/_-]/gu, " ")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, 80);
  return { from, to, method, category, q };
}

export function applyLedgerFilters(query: QueryFilters, filters: LedgerFilters): QueryFilters {
  let filtered: QueryFilters = query;
  if (filters.from) filtered = filtered.gte("occurred_on", filters.from);
  if (filters.to) filtered = filtered.lte("occurred_on", filters.to);
  if (filters.method) filtered = filtered.eq("payment_method", filters.method);
  if (filters.category) filtered = filtered.eq("category", filters.category);
  if (filters.q) {
    const pattern = `*${filters.q}*`;
    filtered = filtered.or(
      `category.ilike.${pattern},description.ilike.${pattern},reference.ilike.${pattern}`
    );
  }
  return filtered;
}

export function fetchLedgerPage<Row>(query: QueryFilters, filters: LedgerFilters, from: number, to: number) {
  return (applyLedgerFilters(query, filters) as unknown as PaginatedQuery<Row>).range(from, to);
}

export function ledgerFilterParams(filters: LedgerFilters): Record<string, string> {
  return Object.fromEntries(
    Object.entries(filters).filter(([, value]) => value !== "")
  );
}
