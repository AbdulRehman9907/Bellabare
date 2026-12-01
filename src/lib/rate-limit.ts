import { headers } from "next/headers";

/**
 * Sliding-window rate limiter (per process). Limits mirror Aura's express-rate-limit rules.
 * For multi-instance hosting, swap the Map for Redis/Upstash with the same interface.
 */
const buckets = new Map<string, number[]>();

export const LIMITS = {
  login: { max: 5, windowMs: 15 * 60_000, message: "Too many sign-in attempts. Please try again in 15 minutes." },
  otp: { max: 3, windowMs: 15 * 60_000, message: "Too many code requests. Please wait 15 minutes." },
  verify: { max: 10, windowMs: 15 * 60_000, message: "Too many attempts. Please wait 15 minutes." },
  reset: { max: 3, windowMs: 15 * 60_000, message: "Too many password reset requests. Please wait 15 minutes." },
  coupon: { max: 10, windowMs: 15 * 60_000, message: "Too many coupon attempts. Please wait 15 minutes." },
  support: { max: 5, windowMs: 15 * 60_000, message: "Too many messages sent. Please wait before sending another." },
  review: { max: 5, windowMs: 15 * 60_000, message: "Too many reviews submitted. Please wait 15 minutes." },
  track: { max: 15, windowMs: 15 * 60_000, message: "Too many tracking attempts. Please wait 15 minutes." },
  checkout: { max: 10, windowMs: 15 * 60_000, message: "Too many orders from your connection. Please wait a few minutes." },
  upload: { max: 40, windowMs: 15 * 60_000, message: "Upload limit reached. Please wait a few minutes." },
  newsletter: { max: 5, windowMs: 15 * 60_000, message: "Please wait a few minutes before trying again." },
} as const;

export type LimitName = keyof typeof LIMITS;

export async function clientIp() {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] || h.get("x-real-ip") || "local").trim();
}

export function hit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const list = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= max) {
    buckets.set(key, list);
    return { ok: false, retryAfterMs: windowMs - (now - list[0]) };
  }
  list.push(now);
  buckets.set(key, list);
  if (buckets.size > 50_000) buckets.clear(); // memory guard
  return { ok: true, retryAfterMs: 0 };
}

/** Returns an error message when limited, otherwise null. */
export async function limit(name: LimitName, extraKey = ""): Promise<string | null> {
  const cfg = LIMITS[name];
  const ip = await clientIp();
  const res = hit(`${name}:${ip}:${extraKey}`, cfg.max, cfg.windowMs);
  return res.ok ? null : cfg.message;
}
