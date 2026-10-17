import { describe, expect, it } from "vitest";
import { DEFAULT_WEIGHTS, scoreQuotes, validateTask } from "./tender.js";

const quote = (id, priceFen, deliveryMinutes, extra = {}) => ({ id, supplierId: id, priceFen, deliveryMinutes,
  reputation: null, available: true, expiresAt: new Date(Date.now() + 60_000).toISOString(), ...extra });

describe("tender scoring", () => {
  it("rejects invalid budgets and zero total weight", () => {
    expect(() => validateTask({ company: "Acme", question: "Research the business", budgetFen: 0 })).toThrow("invalid_budget");
    expect(() => validateTask({ company: "Acme", question: "Research the business", budgetFen: 100, weights: { price: 0, reputation: 0, speed: 0 } })).toThrow("invalid_weights");
  });
  it("filters over-budget, expired and unavailable quotes", () => {
    const ranked = scoreQuotes([quote("a", 100, 10), quote("b", 300, 2),
      quote("c", 50, 1, { available: false }), quote("d", 30, 1, { expiresAt: new Date(0).toISOString() })], 200, DEFAULT_WEIGHTS);
    expect(ranked.map((item) => item.id)).toEqual(["a"]);
  });
  it("lets the owner weights change the winner and treats missing reputation as neutral", () => {
    const quotes = [quote("cheap", 100, 10), quote("fast", 200, 2)];
    expect(scoreQuotes(quotes, 300, { price: 90, reputation: 0, speed: 10 })[0].id).toBe("cheap");
    expect(scoreQuotes(quotes, 300, { price: 10, reputation: 0, speed: 90 })[0].id).toBe("fast");
    expect(scoreQuotes(quotes, 300, DEFAULT_WEIGHTS)[0].breakdown.reputation).toBe(50);
  });
});
