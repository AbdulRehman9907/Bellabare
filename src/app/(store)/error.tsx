"use client";

export default function StoreError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-lg px-4 py-24 text-center">
      <h1 className="font-serif text-4xl">This page didn&apos;t load</h1>
      <p className="mt-3 text-muted">Check your connection and try again. Your bag is safe.</p>
      <button onClick={reset} className="btn-dark mt-8">Try again</button>
    </div>
  );
}
