import { isLocalPath } from "@/lib/utils";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/store/auth-shell";
import { VerifyForm } from "@/components/store/auth-forms";
import { maskEmail } from "@/lib/security";
import { param } from "@/lib/input";

export const metadata = { title: "Verify your email" };

export default async function VerifyPage({ searchParams }: { searchParams: Promise<Record<string, unknown>> }) {
  const sp = await searchParams;
  const email = param(sp.email, 160).toLowerCase();
  if (!email.includes("@")) redirect("/account/register");
  const next = isLocalPath(sp.next) ? sp.next : "/account";
  return (
    <AuthShell title="Check your email" subtitle={<>We sent a 6-digit code to <strong className="text-ink">{maskEmail(email)}</strong>. It expires in 10 minutes.</>}>
      <VerifyForm email={email} next={next} recent={sp.sent === "recent"} />
    </AuthShell>
  );
}
