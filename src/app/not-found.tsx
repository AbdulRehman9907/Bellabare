import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 text-center">
      <p className="font-serif text-[120px] leading-none text-wine">404</p>
      <p className="mt-4 font-serif text-3xl">This page slipped away.</p>
      <Link href="/" className="btn-dark mt-8">Back to Bellabare</Link>
    </div>
  );
}
