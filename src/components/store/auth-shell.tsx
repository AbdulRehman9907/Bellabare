import Link from "next/link";
import { Logo } from "@/components/logo";

export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="mx-auto grid max-w-[1100px] gap-10 px-4 py-12 md:grid-cols-2 md:px-8 md:py-20">
      <div className="hidden flex-col justify-between gap-12 bg-ink p-10 text-paper md:flex">
        <Logo className="h-7 self-start" />
        <div>
          <p className="font-serif text-5xl leading-[1.02]">Your fit and your orders, kept in one place.</p>
          <ul className="mt-8 space-y-3 border-t border-paper/20 pt-6 text-[15px] text-paper/75">
            <li>Track every order without digging for the number</li>
            <li>Check out faster with your saved address</li>
            <li>Get a verified-buyer badge on your reviews</li>
          </ul>
        </div>
        <p className="text-xs text-paper/50">We never share your details. <Link href="/policies/privacy" className="underline">Read the privacy policy</Link></p>
      </div>
      <div className="mx-auto w-full max-w-sm self-center">
        <h1 className="font-serif text-4xl">{title}</h1>
        {subtitle && <p className="mt-2 text-sm text-muted">{subtitle}</p>}
        <div className="mt-8">{children}</div>
        {footer && <div className="mt-8 border-t border-line pt-6 text-center text-sm">{footer}</div>}
      </div>
    </div>
  );
}
