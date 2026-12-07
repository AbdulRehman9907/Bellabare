import Link from "next/link";
import { db } from "@/lib/db";
import { requirePage } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { partnerMoney } from "@/lib/partner-money";
import { cn, formatDate, formatPrice } from "@/lib/utils";
import { Card, CardHeader, PageHeader } from "@/components/admin/ui";
import { InvestmentForm, MoneyDelete, PartnerForm, PayoutForm, SplitModelPicker } from "@/components/admin/partner-forms";

export const metadata = { title: "Partners" };

export default async function PartnersPage() {
  await requirePage("partners");
  const [settings, money, accounts, logins, investments, payouts] = await Promise.all([
    getSettings(),
    partnerMoney(),
    db.account.findMany({ orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }], select: { id: true, name: true, balance: true } }),
    db.user.findMany({ where: { role: "SUPERADMIN" }, orderBy: { createdAt: "asc" }, select: { id: true, name: true, email: true } }),
    db.investment.findMany({ orderBy: { date: "desc" }, take: 300, include: { partner: { select: { name: true, leftAt: true } }, account: { select: { name: true } }, supplierPayment: { select: { purchaseId: true } } } }),
    db.profitPayout.findMany({ orderBy: { date: "desc" }, take: 300, include: { partner: { select: { name: true, leftAt: true } }, account: { select: { name: true } } } }),
  ]);
  const p = (n: number) => formatPrice(n, settings.currency);
  const totalCapital = money.active.reduce((a, r) => a + r.capital, 0);
  const history = [
    ...investments.map((i) => ({ id: i.id, kind: "investment" as const, date: i.date, partner: i.partner.name, left: !!i.partner.leftAt, amount: i.amount, what: i.amount > 0 ? "Money put in" : "Capital taken out", detail: [i.source, i.notes, i.account && `account: ${i.account.name}`].filter(Boolean).join(", "), billId: i.supplierPayment?.purchaseId })),
    ...payouts.map((o) => ({ id: o.id, kind: "payout" as const, date: o.date, partner: o.partner.name, left: !!o.partner.leftAt, amount: -o.amount, what: "Profit paid out", detail: [o.notes, o.account && `from ${o.account.name}`].filter(Boolean).join(", "), billId: undefined })),
  ].sort((a, b) => +b.date - +a.date);
  const leftPartners = money.all.filter((r) => r.leftAt);

  return (
    <>
      <PageHeader title="Partners" description="Money each partner put in, their share of the profit, what's been paid out and what's still owed.">
        <Link href="/admin/partners/split" className="btn-light h-10 px-4">If we split today</Link>
      </PageHeader>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[["Money put in", p(totalCapital)], ["Net profit (all time)", p(money.profit)], ["Stock on hand (at cost)", p(money.stock)], ["Money in accounts", p(money.cash)]].map(([l, v]) => (
          <Card key={l} className="min-w-0 p-4 md:p-5"><p className="text-xs text-muted">{l}</p><p className="mt-2 truncate text-lg font-medium tracking-tight tabular-nums xl:text-xl">{v}</p></Card>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="min-w-0 space-y-4 lg:col-span-2">
          <Card>
            <CardHeader title="Profit split"><SplitModelPicker model={money.model} /></CardHeader>
            <div className="divide-y divide-line">
              {money.active.map((r) => {
                const pct = money.shares[r.id] ?? 0;
                const b = money.balances[r.id];
                return (
                  <div key={r.id} className="px-4 py-4 md:px-5">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="text-sm font-medium">{r.name}</p>
                      <p className="text-sm text-muted tabular-nums">{pct.toFixed(1)}% share</p>
                    </div>
                    <div className="mt-2 h-1.5 bg-sand"><div className="h-full bg-ink" style={{ width: `${pct}%` }} /></div>
                    <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs sm:grid-cols-4">
                      <div><dt className="text-muted">Put in</dt><dd className="text-sm tabular-nums">{p(r.capital)}</dd></div>
                      <div><dt className="text-muted">Profit share</dt><dd className={cn("text-sm tabular-nums", b.profitShare < 0 && "text-wine")}>{p(b.profitShare)}</dd></div>
                      <div><dt className="text-muted">Paid so far</dt><dd className="text-sm tabular-nums">{p(r.paid)}</dd></div>
                      <div><dt className="text-muted">Still owed</dt><dd className={cn("text-sm font-medium tabular-nums", b.owed < 0 && "text-wine")}>{p(b.owed)}</dd></div>
                    </dl>
                    {b.profitShare < 0 ? (
                      <p className="mt-2 text-xs text-muted">The business is at a loss so far, so there&apos;s no profit to pay out yet. Their share of the loss comes off what they get back if you split.</p>
                    ) : b.owed < 0 && <p className="mt-2 text-xs text-wine">Paid {p(-b.owed)} more than their share so far.</p>}
                  </div>
                );
              })}
              {money.active.length === 0 && <p className="p-5 text-sm text-muted">Add a partner to start tracking who put in what.</p>}
            </div>
            {leftPartners.length > 0 && (
              <p className="border-t border-line px-4 py-3 text-xs text-muted md:px-5">Left the business: {leftPartners.map((r) => `${r.name} (${formatDate(r.leftAt!)})`).join(", ")}. Their profit up to then isn't shared out again.</p>
            )}
          </Card>

          <Card>
            <CardHeader title="History" />
            <ul className="divide-y divide-line">
              {history.length === 0 && <li className="p-5 text-sm text-muted">No entries yet.</li>}
              {history.map((h) => (
                <li key={`${h.kind}-${h.id}`} className="flex items-center gap-3 px-4 py-3 text-sm md:px-5">
                  <span className="w-20 shrink-0 text-xs text-muted sm:w-24">{formatDate(h.date)}</span>
                  <span className="min-w-0 flex-1">
                    {h.partner}: {h.what}
                    <span className="block truncate text-xs text-muted">{h.detail}{h.billId && <> (<Link href={`/admin/purchases/${h.billId}`} className="underline">bill</Link>)</>}</span>
                  </span>
                  <span className={cn("font-medium tabular-nums", h.amount < 0 && "text-wine")}>{h.amount > 0 ? "+" : ""}{p(h.amount)}</span>
                  {!h.left && !h.billId ? <MoneyDelete id={h.id} kind={h.kind} label={`this entry (${p(Math.abs(h.amount))})`} /> : <span className="w-[29px]" />}
                </li>
              ))}
            </ul>
          </Card>
        </div>
        <div className="min-w-0 space-y-4">
          <InvestmentForm partners={money.active.map((r) => ({ id: r.id, name: r.name }))} accounts={accounts} currency={settings.currency} />
          <PayoutForm partners={money.active.map((r) => ({ id: r.id, name: r.name, owed: money.balances[r.id].owed }))} accounts={accounts} currency={settings.currency} />
          <PartnerForm partners={money.all.map((r) => ({ id: r.id, name: r.name, email: r.email, splitPct: r.splitPct, userId: r.userId, left: !!r.leftAt }))} logins={logins} />
        </div>
      </div>
    </>
  );
}
