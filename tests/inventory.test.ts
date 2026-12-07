import { describe, expect, it } from "vitest";
import { billTotal, canUndoReceived, owedOn, partnerBalances, splitStatement, weightedCost } from "@/lib/inventory";

describe("weightedCost", () => {
  it("averages old and new stock", () => {
    expect(weightedCost(5, 2000, 5, 2400)).toBe(2200);
  });
  it("uses the new cost when there was no stock", () => {
    expect(weightedCost(0, 0, 10, 1500)).toBe(1500);
  });
  it("treats negative stock as none", () => {
    expect(weightedCost(-2, 1000, 4, 1600)).toBe(1600);
  });
  it("rounds to whole rupees", () => {
    expect(weightedCost(1, 1000, 2, 1001)).toBe(1001);
  });
});

describe("bills", () => {
  it("adds up the lines", () => {
    expect(billTotal([{ quantity: 3, unitCost: 2000 }, { quantity: 2, unitCost: 1500 }])).toBe(9000);
  });
  it("works out what's still owed", () => {
    expect(owedOn(10000, [{ amount: 4000 }, { amount: 1000 }])).toBe(5000);
    expect(owedOn(10000, [])).toBe(10000);
  });
  it("only undoes a received bill while the stock is still there", () => {
    expect(canUndoReceived([{ receivedQty: 5, stock: 5 }, { receivedQty: 0, stock: 0 }])).toBe(true);
    expect(canUndoReceived([{ receivedQty: 5, stock: 4 }])).toBe(false);
  });
});

describe("partners", () => {
  it("shows profit share, what's owed and the full balance", () => {
    const b = partnerBalances(
      [
        { id: "a", capital: 100000, share: 66.67, paid: 5000 },
        { id: "b", capital: 50000, share: 33.33, paid: 0 },
      ],
      30000,
    );
    expect(b.a).toEqual({ profitShare: 20001, owed: 15001, balance: 115001 });
    expect(b.b).toEqual({ profitShare: 9999, owed: 9999, balance: 59999 });
  });

  it("splits any difference so the totals always match the net worth", () => {
    const s = splitStatement({ cash: 90000, stockValue: 80000, supplierOwed: 10000, balances: { a: 100000, b: 50001 }, shares: { a: 66.67, b: 33.33 } });
    expect(s.netWorth).toBe(160000);
    expect(s.difference).toBe(9999);
    expect(s.final.a + s.final.b).toBe(160000);
    expect(s.final.a).toBeGreaterThan(s.final.b);
  });

  it("handles no partners", () => {
    expect(splitStatement({ cash: 100, stockValue: 0, supplierOwed: 0, balances: {}, shares: {} })).toEqual({ netWorth: 100, difference: 100, final: {} });
  });
});
