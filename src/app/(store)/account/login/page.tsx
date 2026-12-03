import { isLocalPath } from "@/lib/utils";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCustomer } from "@/lib/auth";
import { AuthShell } from "@/components/store/auth-shell";
import { LoginForm } from "@/components/store/auth-forms";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const safe = isLocalPath(next) ? next : "/account";
  if (await getCustomer()) redirect(safe);
  return (
    <AuthShell title="Welcome back" subtitle="Sign in to your Bellabare account." footer={<>New here? <Link href={`/account/register?next=${encodeURIComponent(safe)}`} className="link-underline font-medium">Create an account</Link></>}>
      <LoginForm next={safe} />
    </AuthShell>
  );
}
