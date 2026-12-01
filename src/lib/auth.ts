import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "./db";
import { can, isStaffRole, type Permission } from "./permissions";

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

export async function createSession(kind: Kind, user: { id: string; tokenVersion: number; role: string }) {
  const token = await new SignJWT({ uid: user.id, ver: user.tokenVersion, role: user.role, kind })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${maxAge(kind)}s`)
    .sign(authSecret());
  (await cookies()).set(cookieName(kind), token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAge(kind),
  });
}

export async function destroySession(kind: Kind) {
  (await cookies()).delete(cookieName(kind));
}

async function readToken(kind: Kind) {
  const token = (await cookies()).get(cookieName(kind))?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, authSecret());
    if (payload.kind !== kind) return null;
    return { uid: String(payload.uid), ver: Number(payload.ver) };
  } catch {
    return null;
  }
}

const safeUserSelect = {
  id: true, name: true, email: true, phone: true, role: true, isActive: true, isVerified: true,
  tokenVersion: true, address: true, city: true, postalCode: true, createdAt: true,
} as const;

/** Every request re-checks the database: deactivated accounts and old sessions are rejected immediately. */
async function loadUser(kind: Kind) {
  const t = await readToken(kind);
  if (!t) return null;
  const user = await db.user.findUnique({ where: { id: t.uid }, select: safeUserSelect });
  if (!user || !user.isActive || user.tokenVersion !== t.ver) return null;
  if (kind === "admin" && !isStaffRole(user.role)) return null;
  if (kind === "customer" && !user.isVerified) return null;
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
