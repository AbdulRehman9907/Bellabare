// Pure finance helpers (Aura's ledger + partner equity logic), unit-tested in tests/.

/** Buying suits isn't an expense: it goes through Purchases, so its cost counts once, when the suit sells. */
export const EXPENSE_CATEGORIES = ["Marketing", "Salaries", "Owner draw", "Shipping", "Rent", "Utilities", "Equipment", "Packaging", "Other"] as const;

export type SplitModel = "CAPITAL" | "EQUAL" | "CUSTOM";

export function netProfit(o: { revenue: number; cogs: number; expenses: number }) {
  return o.revenue - o.cogs - o.expenses;
}

/** Share of profit per partner, in percent. Always sums to ~100 when there is at least one partner. */
export function profitShares(partners: { id: string; capital: number; splitPct: number }[], model: SplitModel): Record<string, number> {
  const out: Record<string, number> = {};
  if (partners.length === 0) return out;
  if (model === "EQUAL") {
    for (const p of partners) out[p.id] = 100 / partners.length;
    return out;
  }
  if (model === "CUSTOM") {
    const total = partners.reduce((a, p) => a + Math.max(0, p.splitPct), 0);
    for (const p of partners) out[p.id] = total > 0 ? (Math.max(0, p.splitPct) / total) * 100 : 100 / partners.length;
    return out;
  }
  const capital = partners.reduce((a, p) => a + Math.max(0, p.capital), 0);
  for (const p of partners) out[p.id] = capital > 0 ? (Math.max(0, p.capital) / capital) * 100 : 100 / partners.length;
  return out;
}
