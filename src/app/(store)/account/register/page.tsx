import { isLocalPath } from "@/lib/utils";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCustomer } from "@/lib/auth";
import { AuthShell } from "@/components/store/auth-shell";
import { RegisterForm } from "@/components/store/auth-forms";

export const metadata = { title: "Create account" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const safe = isLocalPath(next) ? next : "/account";
  if (await getCustomer()) redirect(safe);
  return (
    <AuthShell title="Create your account" subtitle="It takes less than a minute." footer={<>Already have an account? <Link href="/account/login" className="link-underline font-medium">Sign in</Link></>}>
      <RegisterForm next={safe} />
    </AuthShell>
  );
}
