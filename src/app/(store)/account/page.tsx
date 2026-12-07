import Link from "next/link";
import { ChevronRight, LogOut, Package } from "lucide-react";
import { db } from "@/lib/db";
import { requireCustomer } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { formatDate, formatPrice, thumbUrl } from "@/lib/utils";
import { orderLabel } from "@/lib/pricing";
import { CustomerPasswordForm, ProfileForm } from "@/components/store/auth-forms";
import { logout } from "./actions";

export const metadata = { title: "My account" };

const STATUS: Record<string, string> = { PENDING: "Placed", CONFIRMED: "Confirmed", SHIPPED: "On its way", DELIVERED: "Delivered", CANCELLED: "Cancelled" };

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ welcome?: string; reset?: string; tab?: string }> }) {
  const sp = await searchParams;
  const user = await requireCustomer();
  const [orders, settings] = await Promise.all([
    db.order.findMany({
      where: { OR: [{ userId: user.id }, { email: user.email }] },
      orderBy: { createdAt: "desc" },
      include: { items: { select: { image: true, name: true }, take: 3 }, _count: { select: { items: true } } },
      take: 50,
    }),
    getSettings(),
  ]);
  const tab = sp.tab === "details" ? "details" : "orders";
  const spent = orders.filter((o) => o.status !== "CANCELLED").reduce((s, o) => s + o.total, 0);

  return (
    <div className="mx-auto max-w-[1100px] px-4 py-12 md:px-8">
      {sp.welcome && <p className="mb-6 border border-olive/30 bg-olive/10 p-4 text-sm text-olive">Welcome to Bellabare, {user.name.split(" ")[0]}! Your email is verified.</p>}
      {sp.reset && <p className="mb-6 border border-olive/30 bg-olive/10 p-4 text-sm text-olive">Your password has been reset and other devices were signed out.</p>}

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label text-muted">My account</p>
          <h1 className="mt-2 font-serif text-5xl">Hello, {user.name.split(" ")[0]}</h1>
        </div>
        <form action={logout}><button className="flex items-center gap-2 text-sm text-muted hover:text-ink"><LogOut size={15} /> Sign out</button></form>
      </div>

      <dl className="mt-8 grid grid-cols-3 rounded-lg border border-line bg-white text-sm">
        <div className="border-r border-line p-5"><dt className="text-xs text-muted">Orders</dt><dd className="mt-1 font-serif text-3xl">{orders.length}</dd></div>
        <div className="border-r border-line p-5"><dt className="text-xs text-muted">Total spent</dt><dd className="mt-1 font-serif text-3xl">{formatPrice(spent, settings.currency)}</dd></div>
        <div className="p-5"><dt className="text-xs text-muted">Member since</dt><dd className="mt-1 font-serif text-3xl">{user.createdAt.getFullYear()}</dd></div>
      </dl>

      <div className="mt-10 flex gap-6 border-b border-line text-sm">
        <Link href="/account" className={`-mb-px border-b pb-3 ${tab === "orders" ? "border-ink font-medium" : "border-transparent text-muted"}`}>Orders</Link>
        <Link href="/account?tab=details" className={`-mb-px border-b pb-3 ${tab === "details" ? "border-ink font-medium" : "border-transparent text-muted"}`}>Details & security</Link>
      </div>

      {tab === "orders" ? (
        orders.length === 0 ? (
          <div className="mt-8 rounded-lg border border-dashed border-line py-20 text-center">
            <Package size={28} strokeWidth={1.2} className="mx-auto text-muted" />
            <p className="mt-4 font-serif text-3xl">No orders yet</p>
            <Link href="/shop" className="btn-dark mt-6">Start shopping</Link>
          </div>
        ) : (
          <ul className="mt-6 divide-y divide-line rounded-lg border border-line bg-white">
            {orders.map((o) => (
              <li key={o.id}>
                <Link href={`/account/orders/${o.id}`} className="flex items-center gap-4 p-4 hover:bg-paper md:p-5">
                  <div className="flex -space-x-3">
                    {o.items.map((i, idx) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={idx} src={thumbUrl(i.image)} alt="" className="h-14 w-11 border-2 border-white bg-sand object-cover" />
                    ))}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{orderLabel(o.number)} <span className="font-normal text-muted">· {o._count.items} item{o._count.items === 1 ? "" : "s"}</span></p>
                    <p className="text-xs text-muted">{formatDate(o.createdAt)} · {formatPrice(o.total, settings.currency)}</p>
                  </div>
                  <span className={`hidden text-xs sm:block ${o.status === "CANCELLED" ? "text-wine" : o.status === "DELIVERED" ? "text-olive" : ""}`}>{STATUS[o.status]}</span>
                  <ChevronRight size={16} className="text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        )
      ) : (
        <div className="mt-8 grid gap-8 md:grid-cols-[1.4fr_1fr]">
          <section className="rounded-lg border border-line bg-white p-6">
            <h2 className="font-serif text-2xl">Your details</h2>
            <p className="mb-6 mt-1 text-sm text-muted">Used to pre-fill checkout.</p>
            <ProfileForm user={{ name: user.name, email: user.email, phone: user.phone, address: user.address, city: user.city, postalCode: user.postalCode }} />
          </section>
          <section className="h-fit rounded-lg border border-line bg-white p-6">
            <h2 className="font-serif text-2xl">Password</h2>
            <p className="mb-6 mt-1 text-sm text-muted">Changing it signs you out everywhere else.</p>
            <CustomerPasswordForm />
          </section>
        </div>
      )}
    </div>
  );
}
