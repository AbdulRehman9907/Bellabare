import { redirect } from "next/navigation";
import { AdminAuthShell } from "../shell";
import { AdminCodeForm } from "../reset-forms";
import { waitingForCode } from "@/lib/admin-code";
import { param } from "@/lib/input";

export const metadata = { title: "Admin sign-in code" };

export default async function AdminCodePage({ searchParams }: { searchParams: Promise<Record<string, unknown>> }) {
  // Only reached after the right password on this browser
  if (!(await waitingForCode())) redirect("/admin/login");
  const { next } = await searchParams;
  return (
    <AdminAuthShell title="Check your email" text="This browser hasn't signed in before, so we've emailed you a 6-digit code. It expires in 10 minutes.">
      <AdminCodeForm next={param(next, 300)} />
    </AdminAuthShell>
  );
}
