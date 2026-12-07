// Pure money maths for stock purchases, supplier bills and partner balances. Unit-tested in tests/inventory.test.ts.

/** Cost per item after adding new stock: the average of what's on the shelf and what just arrived. */
export function weightedCost(oldStock: number, oldCost: number, qty: number, unitCost: number): number {
  const have = Math.max(0, oldStock);
  if (have + qty <= 0) return unitCost;
  return Math.round((have * oldCost + qty * unitCost) / (have + qty));
}

export function billTotal(lines: { quantity: number; unitCost: number }[]): number {
  return lines.reduce((sum, l) => sum + l.quantity * l.unitCost, 0);
}

export function owedOn(total: number, payments: { amount: number }[]): number {
  return total - payments.reduce((sum, p) => sum + p.amount, 0);
}

/** A received bill can only be undone while every product still has the stock it added. */
export function canUndoReceived(items: { receivedQty: number; stock: number }[]): boolean {
  return items.every((i) => i.stock >= i.receivedQty);
}

export type PartnerBalance = { profitShare: number; owed: number; balance: number };

/** For each partner: their share of profit, what's still owed after payouts, and everything they'd get back. */
export function partnerBalances(partners: { id: string; capital: number; share: number; paid: number }[], profit: number): Record<string, PartnerBalance> {
  return Object.fromEntries(
    partners.map((p) => {
      const profitShare = Math.round((profit * p.share) / 100);
      const owed = profitShare - p.paid;
      return [p.id, { profitShare, owed, balance: p.capital + owed }];
    }),
  );
}

/**
 * "If we split today": what the business is worth, and what each partner takes.
 * Any gap between the books and the real worth is shared by the same percentages, so the totals always match.
 */
export function splitStatement(o: { cash: number; stockValue: number; supplierOwed: number; balances: Record<string, number>; shares: Record<string, number> }) {
  const netWorth = o.cash + o.stockValue - o.supplierOwed;
  const ids = Object.keys(o.balances);
  const difference = netWorth - ids.reduce((sum, id) => sum + o.balances[id], 0);
  const final: Record<string, number> = {};
  for (const id of ids) final[id] = o.balances[id] + Math.round((difference * (o.shares[id] ?? 0)) / 100);
  if (ids.length) {
    const remainder = netWorth - ids.reduce((sum, id) => sum + final[id], 0);
    const biggest = ids.reduce((a, b) => ((o.shares[b] ?? 0) > (o.shares[a] ?? 0) ? b : a));
    final[biggest] += remainder;
  }
  return { netWorth, difference, final };
}
