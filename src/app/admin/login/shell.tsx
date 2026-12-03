import Link from "next/link";
import { Logo } from "@/components/logo";

export function AdminAuthShell({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-paper px-6">
      <div className="w-full max-w-sm">
        <Logo className="h-7" />
        <h1 className="mt-6 text-2xl font-medium">{title}</h1>
        <p className="mt-1 text-sm text-muted">{text}</p>
        {children}
        <Link href="/admin/login" className="mt-6 inline-block text-sm link-underline">Back to sign in</Link>
      </div>
    </div>
  );
}
