import "server-only";
import { createHmac } from "crypto";
import { safeEqualHex } from "./security";

/** Signed token for tracking links in emails: proves the link came from us without exposing anything. */
export function trackToken(orderId: string) {
  const secret = process.env.AUTH_SECRET || "dev-only-secret-change-me-dev-only-secret";
  return createHmac("sha256", secret).update(`track:${orderId}`).digest("hex").slice(0, 32);
}

export function validTrackToken(orderId: string, token: string) {
  if (!/^[a-f0-9]{32}$/.test(token)) return false;
  return safeEqualHex(trackToken(orderId), token);
}
