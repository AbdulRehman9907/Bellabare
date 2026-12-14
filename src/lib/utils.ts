export type Color = { name: string; hex: string };

/** Longest side of the small photo copies made on upload. */
export const THUMB_SIDE = 800;

/**
 * The small copy of an uploaded photo, for the shop grid, cart and lists. Photos uploaded before small copies
 * existed (and pasted links) have no "-t" in the name, so they come back unchanged.
 */
export function thumbUrl(url: string): string;
export function thumbUrl(url: string | undefined | null): string | undefined;
export function thumbUrl(url: string | undefined | null) {
  if (!url) return url ?? undefined;
  return /^(\/uploads\/|https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\/products\/)\d+-[0-9a-f]{12}-t\.(jpg|png|webp|gif|avif)$/.test(url)
    ? url.replace(/-t\.\w+$/, "-t-sm.webp")
    : url;
}

export function parseJSON<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function productImages(images: string): string[] {
  return parseJSON<string[]>(images, []);
}

export function productColors(colors: string): Color[] {
  return parseJSON<Color[]>(colors, []);
}

export function productSizes(sizes: string): string[] {
  return sizes
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function formatPrice(amount: number, currency = "Rs.") {
  const v = `${currency} ${Math.abs(amount).toLocaleString("en-US")}`;
  return amount < 0 ? `−${v}` : v;
}

export function slugify(input: string) {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

export function cn(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}

export const ORDER_STATUSES = ["PENDING", "CONFIRMED", "SHIPPED", "DELIVERED", "CANCELLED"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Why an order was cancelled. The label is for staff; the text is what the customer reads. */
export const CANCEL_REASONS = {
  CUSTOMER: { label: "Customer asked to cancel", text: "You asked us to cancel it." },
  NO_ANSWER: { label: "Couldn't reach them by phone", text: "We tried to call you to confirm it but couldn't get through." },
  STOCK: { label: "Item sold out", text: "An item in it sold out before we could send it." },
  ADDRESS: { label: "Address problem", text: "We couldn't deliver to the address given." },
  REFUSED: { label: "Refused or returned by courier", text: "The parcel was refused at delivery or came back to us." },
  OTHER: { label: "Other (write a note)", text: "" },
} as const;
export type CancelReason = keyof typeof CANCEL_REASONS;
export const isCancelReason = (v: unknown): v is CancelReason => typeof v === "string" && Object.hasOwn(CANCEL_REASONS, v);
/** The customer-facing "why", or "" when there is none. */
export const cancelWhy = (reason: string, note: string) =>
  [isCancelReason(reason) ? CANCEL_REASONS[reason].text : "", note.trim()].filter(Boolean).join(" ");

/** Today as YYYY-MM-DD in Pakistan time, for date fields: just after midnight it's already tomorrow here but not in UTC. */
export function todayInput() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Karachi" });
}

export function formatDate(d: Date | string) {
  return new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

/** True only for links inside this site. Browsers also read a slash followed by a backslash or tab as another site. */
/** A full https:// address, for links to other sites like Instagram */
export function isWebUrl(v: unknown): v is string {
  if (typeof v !== "string" || !/^https:\/\/[^\s"'<>\\]+$/.test(v)) return false;
  try {
    return new URL(v).protocol === "https:";
  } catch {
    return false;
  }
}

export function isLocalPath(v: unknown): v is string {
  if (typeof v !== "string" || !/^\/(?![/\\])[^\\\x00-\x1f]*$/.test(v)) return false;
  // Browsers tidy "/x/..//site" into "//site", which is another website
  try {
    return !new URL(v, "http://here.invalid").pathname.startsWith("//");
  } catch {
    return false;
  }
}
