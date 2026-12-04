import Link from "next/link";
import { Logo } from "@/components/logo";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 text-center">
      <Link href="/" aria-label="Bellabare home"><Logo className="h-7" /></Link>
      <p className="mt-12 font-serif text-[120px] leading-none text-wine">404</p>
      <h1 className="mt-4 font-serif text-3xl">This page slipped away.</h1>
      <p className="mt-3 max-w-sm text-sm text-muted">The link may be old, or the product may no longer be available.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/shop" className="btn-dark">Shop all</Link>
        <Link href="/track" className="btn-light">Track an order</Link>
        <Link href="/support" className="btn-light">Get help</Link>
      </div>
    </div>
  );
}
