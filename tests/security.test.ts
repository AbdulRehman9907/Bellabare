import { describe, expect, it } from "vitest";
import { detectImageType, generateOtp, guestOwnsOrder, maskEmail, maskName, maskPhone, passwordError, safeEqualHex, sha256 } from "@/lib/security";

describe("password rules (Aura parity)", () => {
  it("rejects weak passwords", () => {
    expect(passwordError("short1!")).toMatch(/8 characters/);
    expect(passwordError("alllowercase1!")).toMatch(/uppercase/);
    expect(passwordError("ALLUPPERCASE1!")).toMatch(/lowercase/);
    expect(passwordError("NoNumbers!!")).toMatch(/number/);
    expect(passwordError("NoSymbols123")).toMatch(/symbol/);
  });
  it("accepts strong passwords", () => {
    expect(passwordError("Bellabare@123")).toBeNull();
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
    expect(maskPhone("+923001234567")).toBe("+923 *** 567");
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
