import { requirePage } from "@/lib/auth";
import { getPages } from "@/lib/pages";
import { PageHeader } from "@/components/admin/ui";
import { PagesForm } from "@/components/admin/pages-form";

export const metadata = { title: "Pages" };

export default async function PagesPage() {
  await requirePage("storefront");
  return (
    <>
      <PageHeader title="Pages" description="Edit your help & contact page, size guide, and delivery, returns, privacy and terms pages. Changes go live immediately." />
      <PagesForm initial={await getPages()} />
    </>
  );
}
