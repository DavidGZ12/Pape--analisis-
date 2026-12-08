import { csvCell } from "@/lib/demo/backup";

type Row = Record<string, string | number | null>;
const decimalLiteral = /^-?\d+(?:\.\d+)?$/;

export function analyticsCsv(rows: Row[], numericColumns: readonly string[]): string {
  if (!rows.length) return "";
  const columns = Object.keys(rows[0]);
  const format = (key: string, value: Row[string]) => {
    const raw = String(value ?? "");
    return numericColumns.includes(key) && decimalLiteral.test(raw)
      ? raw
      : csvCell(raw);
  };

  return [
    columns.map(csvCell).join(","),
    ...rows.map(row => columns.map(key => format(key, row[key])).join(",")),
  ].join("\r\n");
}
