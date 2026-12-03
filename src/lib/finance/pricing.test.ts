import { describe, expect, it } from "vitest";
import { calculateSalePrice, weightedAverageCost } from "./pricing";

describe("financial precision and limits", () => {
  it("adds a 50% markup to cost", () => expect(calculateSalePrice("10", "50", "cost_markup").toFixed(2)).toBe("15.00"));
  it("calculates a 50% sales margin", () => expect(calculateSalePrice("10", "50", "sale_margin").toFixed(2)).toBe("20.00"));
  it("rejects >=100% margin", () => expect(() => calculateSalePrice("10", "100", "sale_margin")).toThrow());
  it.each(["-1", "Infinity", "NaN", "10000000000"])("rejects invalid cost %s", v => expect(() => calculateSalePrice(v, "10", "cost_markup")).toThrow());
  it.each(["-1", "Infinity", "NaN", "1000000000000"])("rejects invalid rate %s", v => expect(() => calculateSalePrice("10", v, "cost_markup")).toThrow());
  it("rejects calculated price outside numeric(14,2)", () => expect(() => calculateSalePrice("9999999999.9999", "100000", "cost_markup")).toThrow());
  it("rejects non-finite or negative purchase values", () => {
    for (const v of ["-1", "Infinity", "NaN"]) {
      expect(() => weightedAverageCost("10", "2", v, "1")).toThrow();
      expect(() => weightedAverageCost("10", v, "11", "1")).toThrow();
    }
  });
  it("rejects zero and out-of-range purchase quantity", () => {
    expect(() => weightedAverageCost("10", "2", "11", "0")).toThrow();
    expect(() => weightedAverageCost("10", "2", "11", "100000000000")).toThrow();
  });
  it("calculates weighted average cost", () => expect(weightedAverageCost("10", "2", "16", "3").toFixed(4)).toBe("13.6000"));
});
