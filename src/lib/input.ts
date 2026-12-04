import { isLocalPath } from "./utils";

// Cleans what people type or put in a web address, before it is used anywhere else.

/** Removes characters a database can't store or that disguise text. Keeps line breaks. Anything that isn't text becomes "". */
export function tidy(value: unknown): string {
  if (typeof value !== "string" && typeof value !== "number") return "";
  return String(value)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, "")
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "");
}

/** Shortens text without leaving half an emoji at the end. */
export const cut = (value: unknown, max: number) => tidy(tidy(value).slice(0, max));

/** For names and subjects: one line, so it can't add lines to an email. */
export const oneLine = (value: unknown) => tidy(value).replace(/\s+/g, " ").trim();

/** One value from a web address. Visitors can send the same name twice, which arrives as a list. */
export const param = (value: unknown, max = 80) => cut(oneLine(Array.isArray(value) ? value[0] : value), max);

/** A whole number from 0 to `max`, otherwise null. */
export function wholeNumber(value: unknown, max = 10_000_000): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
  const r = Math.round(n);
  return Number.isFinite(r) && r >= 0 && r <= max ? r : null;
}

/** From a date box: null when empty, undefined when it isn't a real date. */
export function readDate(value: unknown): Date | null | undefined {
  const v = tidy(value).trim();
  if (!v) return null;
  const d = new Date(v);
  return d.getFullYear() >= 2000 && d.getFullYear() <= 2100 ? d : undefined;
}

/** First name, letters only: a name typed by a stranger must not put a link or phone number in someone's inbox. */
export function firstName(name: string) {
  const words = name.split(/\s+/).map((w) => Array.from(w.replace(/[^\p{L}\p{M}'’-]/gu, "")).slice(0, 30).join(""));
  return words.find((w) => /\p{L}/u.test(w)) ?? "there";
}

/** Stops mail apps from turning "example.com" in a name into a link. */
export const noLinks = (value: string) => value.replace(/\.(?=\S)/g, ". ");

/** True when the hidden trap box (see components/store/trap.tsx) was filled in, which only bots do. */
/** One size label like "34C", "XL" or "One Size": letters, numbers and spaces only */
export const sizeLabel = (v: unknown) => {
  const s = typeof v === "string" ? v.trim() : "";
  return /^[A-Za-z0-9][A-Za-z0-9 ]{0,11}$/.test(s) ? s : "";
};

/** A typed list of sizes, cleaned: "32b, 34B,,bad<>" becomes "32B,34B" */
export const sizeList = (v: unknown, max = 20) =>
  [...new Set(tidy(v).split(",").map((x) => sizeLabel(x.toUpperCase().replace(/ONE SIZE/, "One Size"))).filter(Boolean))].slice(0, max).join(",");

/** A WhatsApp number in the form wa.me needs: digits only, Pakistani 03xx numbers become 923xx. "" if it can't be one. */
export const whatsappNumber = (v: unknown) => {
  let d = tidy(v).replace(/\D/g, "");
  if (/^03\d{9}$/.test(d)) d = `92${d.slice(1)}`;
  if (d.startsWith("00")) d = d.slice(2);
  return /^\d{10,15}$/.test(d) ? d : "";
};

export const isBot = (f: FormData) => tidy(f.get("leave_empty")).trim() !== "";

export const removeLinks = (value: string) => value.replace(/(?:https?:\/\/|www\.)\S+/gi, "[link removed]");

export const isImageUrl = (value: unknown): value is string => typeof value === "string" && /^[^\s"'<>\\]+$/.test(value) && (isLocalPath(value) || /^https:\/\/./.test(value));
