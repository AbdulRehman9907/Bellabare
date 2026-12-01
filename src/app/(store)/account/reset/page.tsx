import Link from "next/link";
import { AuthShell } from "@/components/store/auth-shell";
import { ResetForm } from "@/components/store/auth-forms";

export const metadata = { title: "Reset password" };

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const valid = /^[a-f0-9]{64}$/.test(token ?? "");
  return (
    <AuthShell title="Choose a new password" footer={<Link href="/account/login" className="link-underline">Back to sign in</Link>}>
      {valid ? <ResetForm token={token!} /> : <p className="text-sm text-wine">This reset link is invalid. <Link href="/account/forgot" className="underline">Request a new one</Link>.</p>}
    </AuthShell>
  );
}
