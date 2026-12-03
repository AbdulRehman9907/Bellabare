import { describe, expect, it } from "vitest";
import { detectImageType, generateOtp, guestOwnsOrder, maskEmail, maskName, maskPhone, networkOf, passwordError, safeEqualHex, sha256, staffPasswordError } from "@/lib/security";

describe("password rules (Aura parity)", () => {
  it("rejects weak passwords", () => {
    expect(passwordError("short1!")).toMatch(/8 characters/);
    expect(passwordError("alllowercase1!")).toMatch(/uppercase/);
    expect(passwordError("ALLUPPERCASE1!")).toMatch(/lowercase/);
    expect(passwordError("NoNumbers!!")).toMatch(/number/);
    expect(passwordError("NoSymbols123")).toMatch(/symbol/);
  });
  it("accepts strong passwords", () => {
    expect(passwordError("Mango-Tree7")).toBeNull();
    expect(staffPasswordError("Violet-Mango-72!")).toBeNull();
  });
  it("rejects passwords that are easy to guess", () => {
    for (const p of ["Bellabare@123", "Password@1", "P@ssw0rd!1x", "Qwerty@12", "Abc@123456", "Aa@1111111", "Abcdef!1", "Welcome@1", "Pakistan@1"]) expect(passwordError(p), p).toMatch(/guess/);
  });
  it("asks staff for 12 characters", () => {
    expect(staffPasswordError("Mango-Tree7")).toMatch(/12 characters/);
    expect(staffPasswordError("Bellabare@12345")).toMatch(/guess/);
  });
});

describe("one-time codes", () => {
  it("are 6 digits", () => {
    for (let i = 0; i < 50; i++) expect(generateOtp()).toMatch(/^\d{6}$/);
  });
  it("compare hashes in constant time", () => {
    expect(safeEqualHex(sha256("123456"), sha256("123456"))).toBe(true);
    expect(safeEqualHex(sha256("123456"), sha256("654321"))).toBe(false);
    expect(safeEqualHex(sha256("1"), "abcd")).toBe(false);
  });
});

describe("guest order privacy", () => {
  const order = { email: "Ayesha@Example.com", phone: "+923001234567" };
  it("accepts matching email (case-insensitive) or last 7 phone digits", () => {
    expect(guestOwnsOrder(order, "ayesha@example.com")).toBe(true);
    expect(guestOwnsOrder(order, "0300-1234567")).toBe(true);
  });
  it("rejects wrong or too-short proof", () => {
    expect(guestOwnsOrder(order, "someone@example.com")).toBe(false);
    expect(guestOwnsOrder(order, "4567")).toBe(false);
    expect(guestOwnsOrder(order, "")).toBe(false);
  });
  it("masks personal data", () => {
    expect(maskName("Ayesha Khan")).toBe("A**** K***");
    expect(maskPhone("+923001234567")).toBe("*** *** 567");
    expect(maskEmail("ayesha@example.com")).toBe("ay***@example.com");
  });
});

describe("upload sniffing", () => {
  const bytes = (...b: number[]) => new Uint8Array([...b, ...new Array(16).fill(0)]);
  const text = (s: string) => new TextEncoder().encode(s);
  it("detects real images by magic bytes", () => {
    expect(detectImageType(bytes(0xff, 0xd8, 0xff))).toBe("jpg");
    expect(detectImageType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe("png");
    expect(detectImageType(text("RIFF\0\0\0\0WEBPVP8 "))).toBe("webp");
  });
  it("rejects SVG and scripts renamed as images", () => {
    expect(detectImageType(text('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'))).toBeNull();
    expect(detectImageType(text("<?php echo 1; ?> padding padding"))).toBeNull();
  });
});

describe("counting visitors by connection", () => {
  it("treats one home's block of IPv6 addresses as one", () => {
    expect(networkOf("2001:db8:1:2:aaaa::1")).toBe(networkOf("2001:db8:1:2:bbbb:1:2:3"));
    expect(networkOf("2001:DB8:1:2::1")).toBe(networkOf("2001:0db8:0001:0002::9"));
    expect(networkOf("2001:db8:1:2::1")).not.toBe(networkOf("2001:db8:1:3::1"));
    expect(networkOf("::1")).toBe(networkOf("0:0:0:0:0:0:0:1"));
  });
  it("leaves IPv4 alone", () => {
    expect(networkOf("203.0.113.9")).toBe("203.0.113.9");
    expect(networkOf("::ffff:203.0.113.9")).toBe("203.0.113.9");
    expect(networkOf("local")).toBe("local");
  });
});
