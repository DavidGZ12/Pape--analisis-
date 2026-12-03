import { describe, expect, it } from "vitest";
import { calculateSalePrice, weightedAverageCost } from "./pricing";

describe("pricing calculations", () => {
  it("adds a 50% markup to cost", () => {
    expect(calculateSalePrice("10", "50", "cost_markup").toFixed(2)).toBe("15.00");
  });
  it("calculates a 50% margin on sale price", () => {
    expect(calculateSalePrice("10", "50", "sale_margin").toFixed(2)).toBe("20.00");
  });
  it("rejects margins >=100%", () => {
    expect(() => calculateSalePrice("10", "100", "sale_margin")).toThrow();
  });
  it.each(["-1", "Infinity", "NaN", "1000000000000"])("rejects invalid money input %s", value => {
    expect(() => calculateSalePrice(value, "10", "cost_markup")).toThrow();
  });
  it.each(["-1", "Infinity", "NaN"])("rejects invalid purchase cost %s", value => {
    expect(() => weightedAverageCost("10", "2", value, "1")).toThrow();
  });
  it.each(["-1", "Infinity", "NaN", "0"])("rejects invalid purchase quantity %s", value => {
    expect(() => weightedAverageCost("10", "2", "16", value)).toThrow();
  });
  it("calculates weighted average cost", () => {
    expect(weightedAverageCost("10", "2", "16", "3").toFixed(4)).toBe("13.6000");
  });
});
