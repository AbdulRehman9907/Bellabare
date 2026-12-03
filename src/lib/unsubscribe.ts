import "server-only";
import { createHmac } from "crypto";
import { authSecret } from "./auth";
import { db } from "./db";
import { siteUrl } from "./email";
import { safeEqualHex } from "./security";

export type OptOutKind = "o" | "u"; // an order or a customer account, so links never contain an email address

const sign = (kind: OptOutKind, id: string) => createHmac("sha256", authSecret()).update(`unsubscribe:${kind}:${id}`).digest("hex").slice(0, 32);

export function unsubscribeUrl(kind: OptOutKind, id: string) {
  return `${siteUrl()}/unsubscribe?t=${kind}&id=${id}&k=${sign(kind, id)}`;
}

/** The email address behind a genuine link, otherwise null. */
export async function unsubscribeEmail(kind: string, id: string, key: string) {
  if ((kind !== "o" && kind !== "u") || !/^[a-z0-9]{10,40}$/.test(id) || !/^[a-f0-9]{32}$/.test(key) || !safeEqualHex(sign(kind, id), key)) return null;
  const row = kind === "o" ? await db.order.findUnique({ where: { id }, select: { email: true } }) : await db.user.findUnique({ where: { id }, select: { email: true } });
  return row?.email.toLowerCase() ?? null;
}
