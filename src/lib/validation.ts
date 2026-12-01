import { z } from "zod";
import { PK_PHONE_RE, normalizePhone, passwordError } from "./security";

// Zod schemas for every public input (Aura used Zod + validateBody middleware the same way).

const text = (max: number) => z.string().trim().max(max);
const required = (label: string, max = 200) => z.string().trim().min(1, `${label} is required.`).max(max, `${label} is too long.`);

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
  name: required("Name", 80),
  email: emailSchema,
  phone: optionalPhone,
  password: passwordSchema,
});

export const loginSchema = z.object({ email: emailSchema, password: z.string().min(1, "Enter your password.").max(128) });
export const otpSchema = z.object({ email: emailSchema, code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code.") });
export const resetSchema = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/, "This reset link is invalid."), password: passwordSchema });

export const checkoutSchema = z.object({
  name: required("Full name", 80),
  email: emailSchema,
  phone: phoneSchema,
  address: required("Address", 300),
  city: required("City", 60),
  postalCode: text(12).optional().default(""),
  notes: text(500).optional().default(""),
  couponCode: text(40).optional().default(""),
  items: z
    .array(
      z.object({
        productId: z.string().min(1).max(40),
        size: text(20).default(""),
        color: text(40).default(""),
        quantity: z.number().int().min(1).max(10),
      })
    )
    .min(1, "Your bag is empty.")
    .max(30, "Too many different items in one order."),
});

export const profileSchema = z.object({
  name: required("Name", 80),
  phone: optionalPhone,
  address: text(300),
  city: text(60),
  postalCode: text(12),
});

export const reviewSchema = z.object({
  productId: z.string().min(1).max(40),
  name: required("Name", 60),
  rating: z.coerce.number().int().min(1, "Choose a rating.").max(5),
  title: text(80).default(""),
  comment: required("Review", 1500).refine((v) => v.length >= 10, "Please write at least 10 characters."),
});

export const supportSchema = z.object({
  name: required("Name", 80),
  email: emailSchema,
  phone: optionalPhone.optional().default(""),
  subject: required("Subject", 120),
  orderRef: text(30).optional().default(""),
  message: required("Message", 3000).refine((v) => v.length >= 10, "Please tell us a little more (10+ characters)."),
});

export const trackSchema = z.object({
  order: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase().replace(/^BB-?/, ""))
    .refine((v) => /^\d{3,9}$/.test(v), "Enter your order number, e.g. BB-1024."),
  proof: required("Email or phone", 160),
});

export function firstError(err: z.ZodError) {
  return err.issues[0]?.message ?? "Please check your details.";
}

export function fd(f: FormData) {
  return Object.fromEntries(Array.from(f.keys()).map((k) => [k, String(f.get(k) ?? "")]));
}
