"use client";

import { Analytics as VercelAnalytics } from "@vercel/analytics/next";

// Counts visits to shop pages only. No cookies, and nothing from private pages reaches Vercel:
// admin, account, order and tracking pages are skipped, and web address details (like tracking links) are dropped.
const PRIVATE = /^\/(admin|account|order|track|checkout|unsubscribe)(\/|$)/;

export function Analytics() {
  return (
    <VercelAnalytics
      beforeSend={(event) => {
        const url = new URL(event.url);
        if (PRIVATE.test(url.pathname)) return null;
        // Keep shop filters (category, size, sale) but drop everything else
        const keep = new URLSearchParams();
        for (const k of ["category", "size", "sale"]) {
          const v = url.searchParams.get(k);
          if (v) keep.set(k, v);
        }
        url.search = keep.toString();
        url.hash = "";
        return { ...event, url: url.toString() };
      }}
    />
  );
}
