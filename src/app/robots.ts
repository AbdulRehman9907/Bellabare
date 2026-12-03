import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/email";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/account", "/order", "/cart", "/checkout", "/track", "/unsubscribe", "/api"] },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
