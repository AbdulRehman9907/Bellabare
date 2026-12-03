import { unsubscribeEmail } from "@/lib/unsubscribe";
import { maskEmail } from "@/lib/security";
import { UnsubscribeForm } from "@/components/store/unsubscribe-form";

export const metadata = { title: "Email preferences", robots: { index: false } };

export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const [t, id, k] = [String(sp.t ?? ""), String(sp.id ?? ""), String(sp.k ?? "")];
  const email = await unsubscribeEmail(t, id, k);
  return (
    <div className="mx-auto max-w-lg px-4 py-20 md:px-8">
      <h1 className="font-serif text-5xl">Email preferences</h1>
      {email ? (
        <>
          <p className="mt-5 text-[15px] text-muted">Stop review requests and bag reminders to {maskEmail(email)}? You&apos;ll still get emails about your orders.</p>
          <UnsubscribeForm t={t} id={id} k={k} />
        </>
      ) : (
        <p className="mt-5 text-[15px] text-muted">This link isn&apos;t valid. Please use the link at the bottom of our email.</p>
      )}
    </div>
  );
}
