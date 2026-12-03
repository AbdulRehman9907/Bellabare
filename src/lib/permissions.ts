// Role hierarchy and permissions, mirroring Aura's staffOnly / adminOnly / superAdminOnly guards.

export const ROLES = ["SUPERADMIN", "ADMIN", "EMPLOYEE", "CUSTOMER"] as const;
export type Role = (typeof ROLES)[number];

const RANK: Record<string, number> = { SUPERADMIN: 3, ADMIN: 2, EMPLOYEE: 1, CUSTOMER: 0 };

export const ROLE_LABEL: Record<string, string> = {
  SUPERADMIN: "Super admin",
  ADMIN: "Admin",
  EMPLOYEE: "Employee",
  CUSTOMER: "Customer",
};

const STAFF = 1;
const ADMIN = 2;
const SUPER = 3;

export const PERMISSIONS = {
  dashboard: STAFF,
  orders: STAFF,
  "orders.delete": ADMIN,
  "orders.refund": ADMIN,
  products: STAFF,
  "products.delete": ADMIN,
  categories: ADMIN,
  coupons: STAFF,
  support: STAFF,
  reviews: STAFF,
  storefront: STAFF,
  customers: ADMIN,
  team: ADMIN,
  settings: ADMIN,
  audit: ADMIN,
  ledger: SUPER,
  partners: SUPER,
  "finance.view": SUPER, // profit & cost figures on the dashboard
} as const;

export type Permission = keyof typeof PERMISSIONS;

export function rank(role: string) {
  return RANK[role] ?? 0;
}

export function isStaffRole(role: string) {
  return rank(role) >= STAFF;
}

export function can(role: string, permission: Permission) {
  return rank(role) >= PERMISSIONS[permission];
}

/**
 * Aura's team rules:
 * - nobody can create or promote to SUPERADMIN from the panel
 * - only SUPERADMIN can create/manage ADMINs
 * - nobody can edit a SUPERADMIN account except themselves (via Settings)
 * - you can never manage your own role / status from the team page
 */
export function canManage(actor: { id: string; role: string }, target: { id: string; role: string }) {
  if (actor.id === target.id) return false;
  if (target.role === "SUPERADMIN") return false;
  if (target.role === "ADMIN") return actor.role === "SUPERADMIN";
  return rank(actor.role) >= ADMIN;
}

export function assignableRoles(actorRole: string): Role[] {
  if (actorRole === "SUPERADMIN") return ["ADMIN", "EMPLOYEE"];
  if (actorRole === "ADMIN") return ["EMPLOYEE"];
  return [];
}
