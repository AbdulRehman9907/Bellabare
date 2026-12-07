import "server-only";
import { createHmac, randomBytes } from "crypto";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "./db";
import { can, isStaffRole, type Permission } from "./permissions";
import { safeEqualHex } from "./security";

export const ADMIN_COOKIE = "bb_admin";
export const CUSTOMER_COOKIE = "bb_session";

export function authSecret() {
  const s = process.env.AUTH_SECRET;
  if (process.env.NODE_ENV === "production" && (!s || s.length < 32)) {
    throw new Error("AUTH_SECRET must be set to a random string of at least 32 characters in production.");
  }
  return new TextEncoder().encode(s || "dev-only-secret-change-me-dev-only-secret");
}

type Kind = "admin" | "customer";
const cookieName = (k: Kind) => (k === "admin" ? ADMIN_COOKIE : CUSTOMER_COOKIE);
const maxAge = (k: Kind) => (k === "admin" ? 60 * 60 * 12 : 60 * 60 * 24 * 30); // staff: 12h, customers: 30d
export const cookieFlags = { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" } as const;

export async function createSession(kind: Kind, user: { id: string; tokenVersion: number; role: string }) {
  const old = await readToken(kind);
  // The session this replaces, and this person's expired ones
  await db.session.deleteMany({ where: { OR: [{ id: old?.sid ?? "" }, { userId: user.id, expiresAt: { lt: new Date() } }] } });
  const { id: sid } = await db.session.create({ data: { userId: user.id, kind, expiresAt: new Date(Date.now() + maxAge(kind) * 1000) } });
  const token = await new SignJWT({ uid: user.id, ver: user.tokenVersion, role: user.role, kind, sid })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${maxAge(kind)}s`)
    .sign(authSecret());
  (await cookies()).set(cookieName(kind), token, { ...cookieFlags, path: "/", maxAge: maxAge(kind) });
  // Staff trust runs 30 days from the sign-in that used a code, not from the latest one
  if (kind !== "admin" || !(await knownDevice(kind, user))) await rememberDevice(kind, user);
}

/** Ends the session itself, so a copy of the cookie stops working as well. */
export async function destroySession(kind: Kind) {
  const token = await readToken(kind);
  if (token) await db.session.deleteMany({ where: { id: token.sid, userId: token.uid } });
  (await cookies()).delete(cookieName(kind));
}

async function readToken(kind: Kind) {
  const token = (await cookies()).get(cookieName(kind))?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, authSecret(), { algorithms: ["HS256"] });
    const { uid, ver, sid } = payload;
    if (payload.kind !== kind || typeof uid !== "string" || typeof ver !== "number" || typeof sid !== "string") return null;
    return { uid, ver, sid };
  } catch {
    return null;
  }
}

/* ---------- Devices that have signed in before ---------- */

// Wrong passwords are counted per account, so a stranger could use up the attempts and lock the owner out.
// A browser that has signed in to the account before is counted on its own instead. It still needs the password.
// Staff browsers are trusted for 30 days, then need an emailed sign-in code again (see admin-code.ts).
const deviceCookie = (kind: Kind) => (kind === "admin" ? "bb_known_admin" : "bb_known");
const deviceKey = (kind: Kind, user: { id: string; tokenVersion: number }, id: string) =>
  // "v2" for staff: browsers trusted before sign-in codes existed must enter a code once
  createHmac("sha256", authSecret()).update(`device${kind === "admin" ? "-v2" : ""}:${kind}:${user.id}:${user.tokenVersion}:${id}`).digest("hex");

export async function rememberDevice(kind: Kind, user: { id: string; tokenVersion: number }) {
  const id = randomBytes(16).toString("hex");
  (await cookies()).set(deviceCookie(kind), `${id}.${deviceKey(kind, user, id)}`, { ...cookieFlags, path: kind === "admin" ? "/admin" : "/account", maxAge: 60 * 60 * 24 * (kind === "admin" ? 30 : 180) });
}

/** The device's id when it has signed in to this account since the last password change, otherwise null. */
export async function knownDevice(kind: Kind, user: { id: string; tokenVersion: number } | null) {
  const [id = "", key = ""] = ((await cookies()).get(deviceCookie(kind))?.value ?? "").split(".");
  if (!user || !/^[a-f0-9]{32}$/.test(id) || !/^[a-f0-9]{64}$/.test(key)) return null;
  return safeEqualHex(key, deviceKey(kind, user, id)) ? id : null;
}

const safeUserSelect = {
  id: true, name: true, email: true, phone: true, role: true, isActive: true, isVerified: true,
  tokenVersion: true, frozenAt: true, address: true, city: true, postalCode: true, createdAt: true,
} as const;

/** Every request re-checks the database: deactivated accounts and ended sessions are rejected immediately. */
async function loadUser(kind: Kind) {
  const t = await readToken(kind);
  if (!t) return null;
  const [user, session] = await Promise.all([
    db.user.findUnique({ where: { id: t.uid }, select: safeUserSelect }),
    db.session.findUnique({ where: { id: t.sid }, select: { userId: true, kind: true, expiresAt: true } }),
  ]);
  if (!session || session.userId !== t.uid || session.kind !== kind || session.expiresAt < new Date()) return null;
  if (!user || !user.isActive || user.frozenAt || user.tokenVersion !== t.ver) return null;
  if (kind === "admin" && !isStaffRole(user.role)) return null;
  if (kind === "customer" && (!user.isVerified || user.role !== "CUSTOMER")) return null;
  return user;
}

export const getStaff = cache(() => loadUser("admin"));
export const getCustomer = cache(() => loadUser("customer"));
export type StaffUser = NonNullable<Awaited<ReturnType<typeof getStaff>>>;

/** Gate for admin pages & server actions. Pass a permission to also enforce role. */
export async function requireStaff(permission?: Permission) {
  const user = await getStaff();
  if (!user) redirect("/admin/login");
  if (permission && !can(user.role, permission)) {
    throw new Error("You don't have permission to do that.");
  }
  return user;
}

/** Same as requireStaff but for page renders: redirects to the dashboard instead of throwing. */
export async function requirePage(permission: Permission) {
  const user = await getStaff();
  if (!user) redirect("/admin/login");
  if (!can(user.role, permission)) redirect("/admin?denied=1");
  return user;
}

export async function requireCustomer(next = "/account") {
  const user = await getCustomer();
  if (!user) redirect(`/account/login?next=${encodeURIComponent(next)}`);
  return user;
}
