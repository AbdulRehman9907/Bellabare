import { LoginForm } from "./login-form";
import { Logo } from "@/components/logo";
import { param } from "@/lib/input";

export const metadata = { title: "Admin sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, unknown>> }) {
  const { next } = await searchParams;
  return (
    <div className="grid min-h-screen md:grid-cols-2">
      <div className="hidden flex-col justify-between bg-ink p-12 text-paper md:flex">
        <Logo className="h-7 self-start" />
        <div>
          <p className="font-serif text-6xl leading-[1.02]">Store<br />admin.</p>
          <p className="mt-4 max-w-sm text-sm text-paper/60">Manage products, stock, orders and customers in one place.</p>
        </div>
        <p className="text-xs text-paper/40">Authorised staff only.</p>
      </div>
      <div className="flex items-center justify-center bg-paper px-6">
        <div className="w-full max-w-sm">
          <Logo className="h-7 md:hidden" />
          <h1 className="mt-6 text-2xl font-medium md:mt-0">Sign in</h1>
          <p className="mt-1 text-sm text-muted">Use your admin account to continue.</p>
          <LoginForm next={param(next, 300) || "/admin"} />
        </div>
      </div>
    </div>
  );
}
