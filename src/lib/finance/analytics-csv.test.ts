import { expect, test } from "vitest";
import { analyticsCsv } from "./analytics-csv";

test("keeps signed decimals numeric and protects text and malformed numeric cells", () => {
  expect(analyticsCsv([
    { sku: "=1+1", net: "-35.00" },
    { sku: 'A,"B"', net: "-1+2" },
    { sku: " +CMD", net: null },
    { sku: "-42", net: "0.00" },
  ], ["net"])).toBe([
    '"sku","net"',
    '"\'=1+1",-35.00',
    '"A,""B""","\'-1+2"',
    '"\' +CMD",""',
    '"\'-42",0.00',
  ].join("\r\n"));
});
