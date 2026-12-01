import { createHash, randomBytes, randomInt, timingSafeEqual } from "crypto";

/* ---------- Passwords (same rules as Aura) ---------- */

export function passwordError(password: string): string | null {
  if (typeof password !== "string" || password.length < 8) return "Password must be at least 8 characters.";
  if (password.length > 128) return "Password is too long.";
  if (!/[A-Z]/.test(password)) return "Password needs an uppercase letter.";
  if (!/[a-z]/.test(password)) return "Password needs a lowercase letter.";
  if (!/\d/.test(password)) return "Password needs a number.";
  if (!/[^A-Za-z0-9]/.test(password)) return "Password needs a symbol (e.g. ! @ #).";
  return null;
}

/* ---------- One-time codes & tokens (stored hashed, compared in constant time) ---------- */

export function sha256(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export function generateOtp() {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function generateToken() {
  return randomBytes(32).toString("hex");
}

export function safeEqualHex(a: string, b: string) {
  const ba = Buffer.from(a, "hex");
  const bb = Buffer.from(b, "hex");
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

/* ---------- Pakistani phone numbers ---------- */

export const PK_PHONE_RE = /^(\+92|0)3\d{9}$/;

export function normalizePhone(phone: string) {
  return phone.replace(/[\s-]/g, "");
}

/* ---------- PII masking for guest order tracking ---------- */

export function maskName(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .map((p) => (p.length > 1 ? `${p[0]}${"*".repeat(Math.min(p.length - 1, 4))}` : p))
    .join(" ");
}

export function maskPhone(phone: string) {
  const p = phone.trim();
  if (p.length <= 4) return "****";
  return `${p.slice(0, 4)} *** ${p.slice(-3)}`;
}

export function maskEmail(email: string) {
  const [user, domain] = email.split("@");
  if (!domain) return "***";
  return `${user.slice(0, 2)}***@${domain}`;
}

/** Guest proves ownership with the order email, or the last 7 digits of the phone. */
export function guestOwnsOrder(order: { email: string; phone: string }, proof: string) {
  const v = proof.trim().toLowerCase();
  if (!v) return false;
  if (v.includes("@")) return v === order.email.toLowerCase();
  const digits = v.replace(/\D/g, "");
  const orderDigits = order.phone.replace(/\D/g, "");
  return digits.length >= 7 && orderDigits.length >= 7 && digits.slice(-7) === orderDigits.slice(-7);
}

/* ---------- Upload sniffing: trust bytes, not names (SVG is never allowed) ---------- */

export function detectImageType(buf: Uint8Array): "jpg" | "png" | "webp" | "gif" | "avif" | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 && buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a) return "png";
  const ascii = (s: number, e: number) => String.fromCharCode(...buf.subarray(s, e));
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "webp";
  if (ascii(0, 6) === "GIF87a" || ascii(0, 6) === "GIF89a") return "gif";
  if (ascii(4, 8) === "ftyp" && /avi[fs]/.test(ascii(8, 12))) return "avif";
  return null;
}

/** Strip characters used for header / log injection and trim to a max length. */
export function clean(value: unknown, max = 500) {
  return String(value ?? "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim()
    .slice(0, max);
}
