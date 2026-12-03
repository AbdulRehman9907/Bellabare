import { notFound } from "next/navigation";
import { cachedProduct } from "@/lib/store-data";

// Checked here, outside loading.tsx, so a missing product sends a real 404 before anything is streamed
export default async function ProductLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  if (!(await cachedProduct((await params).slug))) notFound();
  return children;
}
