import { createHash, randomBytes, randomInt, timingSafeEqual } from "crypto";

/* ---------- Passwords (same rules as Aura) ---------- */

export function passwordError(password: string): string | null {
  if (typeof password !== "string" || password.length < 8) return "Password must be at least 8 characters.";
  if (password.length > 128) return "Password is too long.";
  if (!/[A-Z]/.test(password)) return "Password needs an uppercase letter.";
  if (!/[a-z]/.test(password)) return "Password needs a lowercase letter.";
  if (!/\d/.test(password)) return "Password needs a number.";
  if (!/[^A-Za-z0-9]/.test(password)) return "Password needs a symbol (e.g. ! @ #).";
  // These pass every rule above and are the first ones attackers try. "P@ssw0rd" counts as "password".
  const plain = password.toLowerCase().replace(/[@4]/g, "a").replace(/0/g, "o").replace(/[$5]/g, "s").replace(/3/g, "e");
  if (EASY_WORDS.test(plain) || /12345|98765|(.)\1{4}/.test(password)) return "That password is too easy to guess. Avoid common words and patterns like 12345.";
  return null;
}

const EASY_WORDS = /password|qwert|asdfg|zxcvb|abcd|bellabare|welcome|pakistan|letmein|iloveyou|admin/;

/** Staff accounts can reach customer details, so they need longer passwords. */
export function staffPasswordError(password: string): string | null {
  if (typeof password !== "string" || password.length < 12) return "Use at least 12 characters.";
  return passwordError(password);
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
  return `*** *** ${p.slice(-3)}`;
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

/* ---------- Counting visitors ---------- */

/** One home connection owns a whole block of IPv6 addresses, so the block counts as one visitor. */
export function networkOf(ip: string) {
  const v4 = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (v4) return v4[1];
  if (!ip.includes(":")) return ip;
  const [head, tail] = ip.split("%")[0].split("::");
  const a = head ? head.split(":") : [];
  const b = tail ? tail.split(":") : [];
  const all = tail === undefined ? a : [...a, ...Array<string>(Math.max(0, 8 - a.length - b.length)).fill("0"), ...b];
  return `${all.slice(0, 4).map((x) => x.toLowerCase().replace(/^0+(?=.)/, "")).join(":")}::/64`;
}

/** Staff reset and invite links. Hashed with a prefix, so a staff link never works on the customer reset page or the other way round. */
export const staffResetHash = (token: string) => sha256(`staff:${token}`);
