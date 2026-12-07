import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { requirePage } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { partnerMoney } from "@/lib/partner-money";
import { cn, formatDate, formatPrice } from "@/lib/utils";
import { Card, CardHeader } from "@/components/admin/ui";
import { PrintButton } from "@/components/admin/print-button";
import { SettleForm } from "@/components/admin/partner-forms";

export const metadata = { title: "If we split today" };

export default async function SplitPage() {
  await requirePage("partners");
  const [settings, money, accounts, products] = await Promise.all([
    getSettings(),
    partnerMoney(),
    db.account.findMany({ orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }], select: { id: true, name: true, balance: true } }),
    db.product.findMany({ where: { stock: { gt: 0 } }, orderBy: { name: "asc" }, select: { id: true, name: true, stock: true, costPrice: true } }),
  ]);
  const p = (n: number) => formatPrice(n, settings.currency);
  const s = money.statement;
  const row = (label: string, value: number, strong = false, minus = false) => (
    <div key={label} className={cn("flex justify-between gap-4 py-1.5", strong && "border-t border-line pt-2.5 text-base font-medium")}>
      <dt className={strong ? "" : "text-muted"}>{label}</dt>
      <dd className="tabular-nums">{minus ? `−${p(value)}` : p(value)}</dd>
    </div>
  );

  return (
    <>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link href="/admin/partners" className="flex items-center gap-1 text-xs text-muted hover:text-ink print:hidden"><ArrowLeft size={13} /> Partners</Link>
          <h1 className="mt-2 font-serif text-[28px] leading-tight md:text-[32px]">If we split today</h1>
          <p className="mt-1 text-sm text-muted">{settings.storeName}, worked out on {formatDate(new Date())}. Print it or save it as a PDF to keep a copy.</p>
        </div>
        <PrintButton />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="What the business has" />
          <dl className="px-4 py-3 text-sm md:px-5">
            {accounts.map((a) => <div key={a.id}>{row(a.name, a.balance)}</div>)}
            {row("Suits in stock (at what they cost)", money.stock)}
            {money.owedToSuppliers > 0 && row("Still owed to suppliers", money.owedToSuppliers, false, true)}
            {row("Total worth", s.netWorth, true)}
          </dl>
        </Card>

        <Card>
          <CardHeader title="What each partner gets" />
          <div className="divide-y divide-line">
            {money.active.length === 0 && <p className="p-5 text-sm text-muted">No current partners.</p>}
            {money.active.map((r) => {
              const b = money.balances[r.id];
              const extra = s.final[r.id] - b.balance;
              return (
                <div key={r.id} className="px-4 py-3 md:px-5">
                  <p className="text-sm font-medium">{r.name} <span className="font-normal text-muted">({(money.shares[r.id] ?? 0).toFixed(1)}% share)</span></p>
                  <dl className="mt-1 text-sm">
                    {row("Money put in", r.capital)}
                    {row("Share of profit", b.profitShare)}
                    {r.paid > 0 && row("Profit already paid", r.paid, false, true)}
                    {extra !== 0 && row(extra > 0 ? "Share of the extra" : "Share of the gap", Math.abs(extra), false, extra < 0)}
                    {row("They take", s.final[r.id], true)}
                  </dl>
                  <SettleForm partner={{ id: r.id, name: r.name, figure: s.final[r.id] }} products={products} accounts={accounts} currency={settings.currency} />
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {s.difference !== 0 && money.active.length > 0 && (
        <Card className="mt-4 p-4 text-sm md:p-5">
          <p className="font-medium">Why there&apos;s {s.difference > 0 ? "an extra" : "a gap"} of {p(Math.abs(s.difference))}</p>
          <p className="mt-1 text-muted">
            {s.difference > 0
              ? "The business is worth more than the books show each partner is owed. This usually means money came in that wasn't recorded as a partner's money, or stock was added without a bill."
              : "The business is worth less than the books show each partner is owed. This usually means money was spent without being logged, or stock went missing."}{" "}
            It's shared by the same percentages, so the totals match the business's worth.
          </p>
        </Card>
      )}
    </>
  );
}
