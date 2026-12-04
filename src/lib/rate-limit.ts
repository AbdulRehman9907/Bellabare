import { headers } from "next/headers";
import { db } from "./db";
import { networkOf, sha256 } from "./security";

/**
 * Rate limiter. Counts live in the database because Vercel runs many separate copies of the app;
 * the in-memory Map is only a fallback for when that query fails.
 */
const buckets = new Map<string, number[]>();

const DAY = 24 * 60 * 60_000;

export const LIMITS = {
  login: { max: 5, windowMs: 15 * 60_000, message: "Too many sign-in attempts. Please try again in 15 minutes." },
  account: { max: 50, windowMs: 60 * 60_000, message: "Too many sign-in attempts. Please try again later." },
  device: { max: 20, windowMs: 60 * 60_000, message: "Too many sign-in attempts. Please try again later." },
  otp: { max: 3, windowMs: 15 * 60_000, message: "Too many code requests. Please wait 15 minutes." },
  otpDay: { max: 20, windowMs: DAY, message: "Too many code requests from your connection today. Please try again tomorrow." },
  verify: { max: 10, windowMs: 15 * 60_000, message: "Too many attempts. Please wait 15 minutes." },
  reset: { max: 3, windowMs: 15 * 60_000, message: "Too many password reset requests. Please wait 15 minutes." },
  coupon: { max: 10, windowMs: 15 * 60_000, message: "Too many coupon attempts. Please wait 15 minutes." },
  support: { max: 5, windowMs: 15 * 60_000, message: "Too many messages sent. Please wait before sending another." },
  review: { max: 5, windowMs: 15 * 60_000, message: "Too many reviews submitted. Please wait 15 minutes." },
  track: { max: 15, windowMs: 15 * 60_000, message: "Too many tracking attempts. Please wait 15 minutes." },
  checkout: { max: 10, windowMs: 15 * 60_000, message: "Too many orders from your connection. Please wait a few minutes." },
  upload: { max: 40, windowMs: 15 * 60_000, message: "Upload limit reached. Please wait a few minutes." },
  bag: { max: 60, windowMs: 15 * 60_000, message: "Please wait a few minutes." },
  newsletter: { max: 5, windowMs: 15 * 60_000, message: "Please wait a few minutes before trying again." },
  // A whole day from one connection. Enough for real visitors, too few to bury the store in junk
  supportDay: { max: 20, windowMs: DAY, message: "Too many messages sent today. Please try again tomorrow." },
  reviewDay: { max: 20, windowMs: DAY, message: "Too many reviews submitted today. Please try again tomorrow." },
  newsletterDay: { max: 20, windowMs: DAY, message: "Please try again tomorrow." },
  checkoutDay: { max: 25, windowMs: DAY, message: "Too many orders from your connection today. Please contact us to order more." },
  trackOrder: { max: 10, windowMs: 60 * 60_000, message: "Too many tracking attempts. Please use the link in your order email, or try again in an hour." },
  search: { max: 60, windowMs: 60_000, message: "Too many searches. Please wait a minute." },
  // Emails. The provider allows a few hundred a day, and strangers must not be able to use them up or flood someone's inbox
  codeGap: { max: 1, windowMs: 60_000, message: "Please wait a minute before asking for another code." },
  codeMail: { max: 5, windowMs: 60 * 60_000, message: "Too many emails were sent to that address. Please try again in an hour." },
  codeMailDay: { max: 12, windowMs: DAY, message: "Too many emails were sent to that address today. Please try again tomorrow." },
  accountMail: { max: 120, windowMs: DAY, message: "We can't send more codes right now. Please try again later." },
  supportAlerts: { max: 15, windowMs: 60 * 60_000, message: "Too many alerts." },
  supportAlertsDay: { max: 30, windowMs: DAY, message: "Too many alerts." },
  orderAlertsDay: { max: 60, windowMs: DAY, message: "Too many alerts." },
  stockAlertsDay: { max: 20, windowMs: DAY, message: "Too many alerts." },
  backup: { max: 5, windowMs: 60 * 60_000, message: "Too many backups. Please try again in an hour." },
} as const;

export type LimitName = keyof typeof LIMITS;

export async function clientIp() {
  const h = await headers();
  return networkOf((h.get("x-forwarded-for")?.split(",")[0] || h.get("x-real-ip") || "local").trim());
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

/** Adds one attempt and says whether it is still allowed. One SQL statement, so parallel requests can't slip past. */
async function hitShared(key: string, max: number, windowMs: number) {
  const now = new Date();
  const expires = new Date(now.getTime() + windowMs);
  const rows = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("key", "count", "expiresAt") VALUES (${key}, 1, ${expires})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."expiresAt" <= ${now} THEN 1 ELSE "RateLimit"."count" + 1 END,
      "expiresAt" = CASE WHEN "RateLimit"."expiresAt" <= ${now} THEN ${expires} ELSE "RateLimit"."expiresAt" END
    RETURNING "count"`;
  if (Math.random() < 0.01) await db.rateLimit.deleteMany({ where: { expiresAt: { lt: now } } });
  return rows[0].count <= max;
}

async function check(name: LimitName, key: string): Promise<string | null> {
  const cfg = LIMITS[name];
  try {
    return (await hitShared(sha256(key), cfg.max, cfg.windowMs)) ? null : cfg.message;
  } catch (e) {
    console.error("[rate-limit] database unavailable, using memory:", (e as Error).message);
    return hit(key, cfg.max, cfg.windowMs).ok ? null : cfg.message;
  }
}

/** Returns an error message when limited, otherwise null. */
export async function limit(name: LimitName, extraKey = ""): Promise<string | null> {
  return check(name, `${name}:${await clientIp()}:${extraKey}`);
}

/** Counted for everyone together, whatever the IP address. */
export async function limitShared(name: LimitName, key: string): Promise<string | null> {
  return check(name, `${name}:shared:${key}`);
}

/**
 * Same, but counted per account whatever the IP address, so guesses spread over many machines still add up.
 * A device that has signed in before (see knownDevice) has its own count, so a stranger can't lock the owner out.
 */
export async function limitAccount(email: string, device: string | null): Promise<string | null> {
  return device ? check("device", `device:${device}`) : check("account", `account:${email}`);
}

/** Cheap check for things that only cost a little work, kept in this server's memory. */
export async function limitSoft(name: LimitName): Promise<boolean> {
  return !hit(`${name}:${await clientIp()}`, LIMITS[name].max, LIMITS[name].windowMs).ok;
}
