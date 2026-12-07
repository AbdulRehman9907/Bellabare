import Link from "next/link";
import { db } from "@/lib/db";
import { requirePage } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { param } from "@/lib/input";
import { owedOn } from "@/lib/inventory";
import { purchasePickers, stockValue } from "@/lib/purchase-data";
import { cn, formatDate, formatPrice } from "@/lib/utils";
import { Card, CardHeader, Empty, PageHeader } from "@/components/admin/ui";
import { PurchaseForm } from "@/components/admin/purchase-forms";

export const metadata = { title: "Purchases" };

export default async function PurchasesPage({ searchParams }: { searchParams: Promise<Record<string, unknown>> }) {
  await requirePage("ledger");
  const show = param((await searchParams).show);
  const filter = show === "ordered" || show === "owed" ? show : "";
  const [settings, pickers, value, bills, suppliers, needsPhotos] = await Promise.all([
    getSettings(),
    purchasePickers(),
    stockValue(),
    db.purchase.findMany({ orderBy: { date: "desc" }, take: 200, include: { supplier: { select: { name: true } }, payments: { select: { amount: true } }, _count: { select: { items: true } } } }),
    db.supplier.findMany({ orderBy: { name: "asc" }, include: { purchases: { select: { total: true, payments: { select: { amount: true } } } } } }),
    db.product.findMany({ where: { active: false, purchaseItems: { some: { isNew: true } } }, orderBy: { createdAt: "desc" }, take: 30, select: { id: true, name: true, stock: true } }),
  ]);
  const p = (n: number) => formatPrice(n, settings.currency);
  const rows = bills.map((b) => ({ ...b, owed: owedOn(b.total, b.payments) }));
  const listed = rows.filter((b) => (filter === "ordered" ? b.status === "ORDERED" : filter === "owed" ? b.owed > 0 : true));
  const waiting = rows.filter((b) => b.status === "ORDERED");
  const owedTotal = suppliers.reduce((sum, s) => sum + s.purchases.reduce((a, b) => a + owedOn(b.total, b.payments), 0), 0);
  const tabs: [string, string][] = [["", "All bills"], ["ordered", `Waiting to arrive (${waiting.length})`], ["owed", "Still owed"]];

  return (
    <>
      <PageHeader title="Purchases" description="Suits you buy from suppliers. Saving a bill adds the stock, and you can pay the supplier in parts." />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        {[
          ["Stock on hand (at cost)", p(value)],
          ["Owed to suppliers", p(owedTotal)],
          ["Bills waiting to arrive", String(waiting.length)],
        ].map(([l, v], i) => (
          <Card key={l} className={cn("min-w-0 p-4 md:p-5", i === 2 && "col-span-2 lg:col-span-1")}>
            <p className="text-xs text-muted">{l}</p>
            <p className="mt-2 truncate font-serif text-[22px] leading-tight tabular-nums xl:text-[26px]">{v}</p>
          </Card>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_420px]">
        <div className="min-w-0 space-y-4">
          <Card className="overflow-hidden">
            <CardHeader title="Bills" />
            <div className="no-scrollbar flex gap-1 overflow-x-auto border-b border-line px-4 py-3">
              {tabs.map(([k, label]) => (
                <Link key={k} href={k ? `/admin/purchases?show=${k}` : "/admin/purchases"} className={cn("shrink-0 rounded-full px-3 py-1.5 text-[13px]", filter === k ? "bg-ink text-paper" : "border border-line text-muted hover:text-ink")}>{label}</Link>
              ))}
            </div>
            {listed.length === 0 ? <Empty title="No bills here">Add your first purchase with the form.</Empty> : (
              <ul className="divide-y divide-line">
                {listed.map((b) => (
                  <li key={b.id}>
                    <Link href={`/admin/purchases/${b.id}`} className="flex items-center gap-3 px-4 py-3.5 hover:bg-paper md:px-5">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{b.supplier.name}</p>
                        <p className="mt-0.5 text-xs text-muted">{formatDate(b.date)}, {b._count.items} {b._count.items === 1 ? "line" : "lines"}{b.status === "ORDERED" ? ", waiting to arrive" : ""}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-medium tabular-nums">{p(b.total)}</p>
                        <p className={cn("text-xs", b.owed > 0 ? "text-wine" : "text-olive")}>{b.owed > 0 ? `${p(b.owed)} owed` : "Paid"}</p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="Suppliers" />
            {suppliers.length === 0 ? <p className="p-5 text-sm text-muted">Suppliers are saved when you enter their first bill.</p> : (
              <ul className="divide-y divide-line">
                {suppliers.map((s) => {
                  const bought = s.purchases.reduce((a, b) => a + b.total, 0);
                  const owed = s.purchases.reduce((a, b) => a + owedOn(b.total, b.payments), 0);
                  return (
                    <li key={s.id} className="flex items-center gap-3 px-4 py-3 text-sm md:px-5">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{s.name}</p>
                        <p className="text-xs text-muted">{s.phone ? <a href={`tel:${s.phone}`} className="hover:text-ink">{s.phone}</a> : "No phone saved"}, bought {p(bought)}</p>
                      </div>
                      <p className={cn("text-right text-sm tabular-nums", owed > 0 ? "text-wine" : "text-muted")}>{owed > 0 ? `${p(owed)} owed` : "Nothing owed"}</p>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {needsPhotos.length > 0 && (
            <Card>
              <CardHeader title={`Needs photos (${needsPhotos.length})`} />
              <p className="px-4 pt-3 text-xs text-muted md:px-5">New designs from your bills. Add photos, check the details, then switch each one on so customers can buy it.</p>
              <ul className="divide-y divide-line">
                {needsPhotos.map((pr) => (
                  <li key={pr.id}>
                    <Link href={`/admin/products/${pr.id}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-paper md:px-5">
                      <span className="truncate">{pr.name}</span>
                      <span className="shrink-0 text-xs text-muted">{pr.stock} in stock, add photos</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <div className="min-w-0">
          <PurchaseForm {...pickers} currency={settings.currency} />
        </div>
      </div>
    </>
  );
}
