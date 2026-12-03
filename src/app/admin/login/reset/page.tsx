import Link from "next/link";
import { AdminAuthShell } from "../shell";
import { AdminResetForm } from "../reset-forms";

export const metadata = { title: "Admin password", referrer: "no-referrer" as const };

export default async function AdminResetPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const token = String((await searchParams).token ?? "");
  return (
    <AdminAuthShell title="Choose a new password" text="At least 12 characters, with upper and lower case letters, a number and a symbol.">
      {/^[a-f0-9]{64}$/.test(token) ? <AdminResetForm token={token} /> : <p className="mt-6 text-sm text-wine">This link isn&apos;t valid. <Link href="/admin/login/forgot" className="underline">Request a new one</Link>.</p>}
    </AdminAuthShell>
  );
}
