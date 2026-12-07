import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { requirePage } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { owedOn } from "@/lib/inventory";
import { purchasePickers } from "@/lib/purchase-data";
import { cn, formatDate, formatPrice } from "@/lib/utils";
import { Card, CardHeader } from "@/components/admin/ui";
import { PaymentDelete, PaymentForm, PurchaseDelete, PurchaseForm, ReceiveForm } from "@/components/admin/purchase-forms";

export const metadata = { title: "Bill" };

export default async function PurchaseDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, unknown>> }) {
  await requirePage("ledger");
  const { id } = await params;
  const editing = (await searchParams).edit === "1";
  const [settings, bill, pickers] = await Promise.all([
    getSettings(),
    db.purchase.findUnique({
      where: { id },
      include: {
        supplier: true,
        items: { include: { product: { select: { id: true, active: true, stock: true } } } },
        payments: { orderBy: { date: "asc" }, include: { account: { select: { name: true } }, partner: { select: { name: true } } } },
      },
    }),
    purchasePickers(),
  ]);
  if (!bill) notFound();
  const p = (n: number) => formatPrice(n, settings.currency);
  const paid = bill.total - owedOn(bill.total, bill.payments);
  const owed = bill.total - paid;
  const ordered = bill.status === "ORDERED";

  return (
    <>
      <div className="mb-6">
        <Link href="/admin/purchases" className="flex items-center gap-1 text-xs text-muted hover:text-ink"><ArrowLeft size={13} /> Purchases</Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="font-serif text-[28px] leading-tight md:text-[32px]">{bill.supplier.name}</h1>
          <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", ordered ? "bg-[#F5EAD0] text-[#6E520F]" : "bg-[#E2ECE3] text-[#335A3A]")}>{ordered ? "Waiting to arrive" : "Received"}</span>
        </div>
        <p className="mt-1 text-sm text-muted">
          Bill date {formatDate(bill.date)}{bill.receivedAt ? `, received ${formatDate(bill.receivedAt)}` : ""}{bill.createdBy ? `, entered by ${bill.createdBy}` : ""}{bill.supplier.phone ? `, ${bill.supplier.phone}` : ""}
        </p>
        {bill.notes && <p className="mt-1 text-sm">{bill.notes}</p>}
      </div>

      {editing && ordered ? (
        <div className="max-w-2xl">
          <PurchaseForm
            {...pickers}
            currency={settings.currency}
            initial={{ id: bill.id, supplier: bill.supplier.name, date: bill.date.toISOString().slice(0, 10), notes: bill.notes, paid, lines: bill.items.filter((i) => i.productId).map((i) => ({ productId: i.productId!, quantity: i.quantity, unitCost: i.unitCost })) }}
          />
          <Link href={`/admin/purchases/${bill.id}`} className="mt-3 inline-block text-sm text-muted hover:text-ink">Cancel editing</Link>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="min-w-0 space-y-4 lg:col-span-2">
            <Card>
              <CardHeader title={`Suits (${bill.items.length})`}>{ordered && <Link href={`/admin/purchases/${bill.id}?edit=1`} className="text-xs text-muted hover:text-ink">Edit bill</Link>}</CardHeader>
              <ul className="divide-y divide-line">
                {bill.items.map((i) => (
                  <li key={i.id} className="flex items-center gap-3 px-4 py-3.5 text-sm md:px-5">
                    <div className="min-w-0 flex-1">
                      {i.product ? <Link href={`/admin/products/${i.product.id}`} className="font-medium hover:underline">{i.name}</Link> : <p className="font-medium">{i.name} <span className="text-xs text-muted">(deleted)</span></p>}
                      <p className="text-xs text-muted">
                        {i.isNew ? "New design" : "Restock"}
                        {i.product && !i.product.active ? ", switched off" : ""}
                        {!ordered && i.receivedQty !== i.quantity ? `, ${i.receivedQty} of ${i.quantity} arrived` : ""}
                      </p>
                    </div>
                    <p className="text-muted tabular-nums">{p(i.unitCost)} × {i.quantity}</p>
                    <p className="w-24 text-right font-medium tabular-nums">{p(i.unitCost * i.quantity)}</p>
                  </li>
                ))}
              </ul>
              <dl className="space-y-2 border-t border-line px-4 py-4 text-sm md:px-5">
                <div className="flex justify-between"><dt className="text-muted">Bill total</dt><dd className="font-medium">{p(bill.total)}</dd></div>
                <div className="flex justify-between"><dt className="text-muted">Paid</dt><dd>{p(paid)}</dd></div>
                <div className={cn("flex justify-between border-t border-line pt-2 text-base font-medium", owed > 0 ? "text-wine" : "text-olive")}><dt>{owed > 0 ? "Still owed" : "Fully paid"}</dt><dd>{p(owed)}</dd></div>
              </dl>
            </Card>

            <Card>
              <CardHeader title="Payments" />
              {bill.payments.length === 0 ? <p className="p-5 text-sm text-muted">Nothing paid yet.</p> : (
                <ul className="divide-y divide-line">
                  {bill.payments.map((pay) => (
                    <li key={pay.id} className="flex items-center gap-3 px-4 py-3 text-sm md:px-5">
                      <span className="w-24 shrink-0 text-xs text-muted">{formatDate(pay.date)}</span>
                      <span className="min-w-0 flex-1 truncate">
                        {pay.account ? `From ${pay.account.name}` : pay.partner ? `Paid directly by ${pay.partner.name}` : "Not from a tracked account"}
                        {pay.notes && <span className="block text-xs text-muted">{pay.notes}</span>}
                      </span>
                      <span className="font-medium tabular-nums">{p(pay.amount)}</span>
                      <PaymentDelete id={pay.id} label={p(pay.amount)} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <div className="px-1"><PurchaseDelete id={bill.id} received={!ordered} /></div>
          </div>

          <div className="min-w-0 space-y-4">
            {ordered && <ReceiveForm id={bill.id} items={bill.items.map((i) => ({ id: i.id, name: i.name, quantity: i.quantity }))} />}
            {owed > 0 && <PaymentForm purchaseId={bill.id} owed={owed} accounts={pickers.accounts} partners={pickers.partners} currency={settings.currency} />}
          </div>
        </div>
      )}
    </>
  );
}
