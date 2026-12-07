import { z } from "zod";
import { oneLine, tidy } from "./input";
import { PK_PHONE_RE, normalizePhone, passwordError } from "./security";

// Zod schemas for every public input (Aura used Zod + validateBody middleware the same way).

const cleaned = (how: (v: string) => string) => <T extends z.ZodType>(inner: T) => z.preprocess((v) => (typeof v === "string" ? how(v) : v), inner);
const asText = cleaned((v) => tidy(v).trim());
const asLine = cleaned(oneLine);

export const text = (max: number) => asText(z.string().max(max));
const required = (label: string, max = 200) => asText(z.string().min(1, `${label} is required.`).max(max, `${label} is too long.`));
export const line = (max: number) => asLine(z.string().max(max));
export const requiredLine = (label: string, max = 200) => asLine(z.string().min(1, `${label} is required.`).max(max, `${label} is too long.`));

/** Names are used in emails, so they can't hold a web address or email address. */
export const personName = (label: string, max: number) =>
  requiredLine(label, max).refine((v) => /\p{L}/u.test(v) && !/:\/\/|www\.|[<>{}[\]\\/@|]/i.test(v), `${label} can only hold a name, without links or symbols.`);

const MAX_PIECES = 30;

export const emailSchema = z.string().trim().toLowerCase().email("Enter a valid email address.").max(160);
export const phoneSchema = z
  .string()
  .trim()
  .transform(normalizePhone)
  .refine((v) => PK_PHONE_RE.test(v), "Use a Pakistani mobile number like 03XXXXXXXXX or +923XXXXXXXXX.");
export const optionalPhone = z
  .string()
  .trim()
  .transform(normalizePhone)
  .refine((v) => v === "" || PK_PHONE_RE.test(v), "Use a Pakistani mobile number like 03XXXXXXXXX.");
export const passwordSchema = z.string().superRefine((v, ctx) => {
  const err = passwordError(v);
  if (err) ctx.addIssue({ code: z.ZodIssueCode.custom, message: err });
});

export const registerSchema = z.object({
  name: personName("Name", 80),
  email: emailSchema,
  phone: optionalPhone,
  password: passwordSchema,
});

export const loginSchema = z.object({ email: emailSchema, password: z.string().min(1, "Enter your password.").max(128) });
export const otpSchema = z.object({ email: emailSchema, code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code.") });
export const resetSchema = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/, "This reset link is invalid."), password: passwordSchema });

export const checkoutSchema = z.object({
  name: personName("Full name", 80),
  email: emailSchema,
  phone: phoneSchema,
  address: requiredLine("Address", 300),
  city: requiredLine("City", 60),
  postalCode: line(12).optional().default(""),
  notes: text(500).optional().default(""),
  couponCode: line(40).optional().default(""),
  // The total shown at checkout, so the order is refused if prices changed in the meantime
  expectedTotal: z.number().int().min(0).max(100_000_000).optional(),
  items: z
    .array(
      z.object({
        productId: z.string().min(1).max(40),
        size: line(20).default(""),
        color: line(40).default(""),
        quantity: z.number().int().min(1).max(10),
      })
    )
    .min(1, "Your bag is empty.")
    .max(30, "Too many different items in one order.")
    // Stock is held until we call, so one fake order must not empty the shelves
    .refine((items) => items.reduce((n, i) => n + i.quantity, 0) <= MAX_PIECES, `For more than ${MAX_PIECES} pieces, please contact us and we'll arrange it.`),
});

export const profileSchema = z.object({
  name: personName("Name", 80),
  phone: optionalPhone,
  address: line(300),
  city: line(60),
  postalCode: line(12),
});

export const reviewSchema = z.object({
  productId: z.string().regex(/^[a-z0-9]+$/i).max(40),
  name: personName("Name", 60),
  rating: z.coerce.number().int().min(1, "Choose a rating.").max(5),
  title: line(80).default(""),
  comment: required("Review", 1500).refine((v) => v.length >= 10, "Please write at least 10 characters."),
});

export const supportSchema = z.object({
  name: personName("Name", 80),
  email: emailSchema,
  phone: optionalPhone.optional().default(""),
  // Checked against the store's topic list in sendSupport (pickTopic), so strangers can't choose the subject line
  subject: requiredLine("Subject", 120),
  orderRef: line(30).optional().default(""),
  message: required("Message", 3000).refine((v) => v.length >= 10, "Please tell us a little more (10+ characters)."),
});

export const trackSchema = z.object({
  order: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase().replace(/^BB-?/, ""))
    .refine((v) => /^\d{3,9}$/.test(v), "Enter your order number, e.g. BB-1024."),
  proof: requiredLine("Email or phone", 160),
});

export function firstError(err: z.ZodError) {
  return err.issues[0]?.message ?? "Please check your details.";
}

export function fd(f: FormData) {
  return Object.fromEntries(Array.from(f.keys()).map((k) => [k, String(f.get(k) ?? "")]));
}
