import "server-only";
import { createHmac } from "crypto";
import { authSecret } from "./auth";
import { safeEqualHex } from "./security";

/** Signed token for tracking links in emails: proves the link came from us without exposing anything. */
export function trackToken(orderId: string) {
  return createHmac("sha256", authSecret()).update(`track:${orderId}`).digest("hex").slice(0, 32);
}

export function validTrackToken(orderId: string, token: string) {
  if (!/^[a-f0-9]{32}$/.test(token)) return false;
  return safeEqualHex(trackToken(orderId), token);
}
