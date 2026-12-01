import { describe, expect, it } from "vitest";
import { assignableRoles, can, canManage } from "@/lib/permissions";
import { netProfit, profitShares } from "@/lib/finance";

describe("role permissions", () => {
  it("restricts finance to super admins", () => {
    expect(can("SUPERADMIN", "ledger")).toBe(true);
    expect(can("ADMIN", "ledger")).toBe(false);
    expect(can("EMPLOYEE", "finance.view")).toBe(false);
  });
  it("lets employees run day-to-day work but not destructive actions", () => {
    expect(can("EMPLOYEE", "orders")).toBe(true);
    expect(can("EMPLOYEE", "products")).toBe(true);
    expect(can("EMPLOYEE", "products.delete")).toBe(false);
    expect(can("EMPLOYEE", "team")).toBe(false);
    expect(can("CUSTOMER", "dashboard")).toBe(false);
  });
});

describe("team rules (no privilege escalation)", () => {
  const sa = { id: "1", role: "SUPERADMIN" };
  const ad = { id: "2", role: "ADMIN" };
  const em = { id: "3", role: "EMPLOYEE" };
  it("nobody can grant super admin", () => {
    expect(assignableRoles("SUPERADMIN")).not.toContain("SUPERADMIN");
    expect(assignableRoles("ADMIN")).toEqual(["EMPLOYEE"]);
    expect(assignableRoles("EMPLOYEE")).toEqual([]);
  });
  it("protects super admins and admins", () => {
    expect(canManage(ad, sa)).toBe(false);
    expect(canManage(sa, { id: "9", role: "SUPERADMIN" })).toBe(false);
    expect(canManage(ad, { id: "8", role: "ADMIN" })).toBe(false);
    expect(canManage(sa, ad)).toBe(true);
    expect(canManage(ad, em)).toBe(true);
    expect(canManage(em, { id: "7", role: "EMPLOYEE" })).toBe(false);
  });
  it("you can't change your own role or status", () => {
    expect(canManage(sa, sa)).toBe(false);
  });
});

describe("profit split", () => {
  const partners = [{ id: "a", capital: 300000, splitPct: 70 }, { id: "b", capital: 200000, splitPct: 30 }];
  it("splits by capital, equally, or custom", () => {
    expect(profitShares(partners, "CAPITAL")).toEqual({ a: 60, b: 40 });
    expect(profitShares(partners, "EQUAL")).toEqual({ a: 50, b: 50 });
    expect(profitShares(partners, "CUSTOM")).toEqual({ a: 70, b: 30 });
    expect(profitShares([], "CAPITAL")).toEqual({});
  });
  it("computes net profit", () => {
    expect(netProfit({ revenue: 100000, cogs: 42000, expenses: 20000 })).toBe(38000);
  });
});
