import { redirect } from "next/navigation";
import { AuthShell } from "@/components/store/auth-shell";
import { VerifyForm } from "@/components/store/auth-forms";
import { maskEmail } from "@/lib/security";

export const metadata = { title: "Verify your email" };

export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ email?: string; next?: string; sent?: string }> }) {
  const sp = await searchParams;
  const email = String(sp.email || "").toLowerCase().slice(0, 160);
  if (!email.includes("@")) redirect("/account/register");
  const next = sp.next?.startsWith("/") && !sp.next.startsWith("//") ? sp.next : "/account";
  return (
    <AuthShell title="Check your email" subtitle={<>We sent a 6-digit code to <strong className="text-ink">{maskEmail(email)}</strong>. It expires in 10 minutes.</>}>
      <VerifyForm email={email} next={next} recent={sp.sent === "recent"} />
    </AuthShell>
  );
}
