"use server";

import { db } from "@/lib/db";
import { getCustomer } from "@/lib/auth";
import { limit, limitShared } from "@/lib/rate-limit";
import { firstError, trackSchema } from "@/lib/validation";
import { guestOwnsOrder } from "@/lib/security";
import { trackedOrder, type TrackedOrder } from "@/lib/tracked-order";

export async function trackOrder(_: unknown, f: FormData): Promise<{ error?: string; order?: TrackedOrder }> {
  const limited = await limit("track");
  if (limited) return { error: limited };
  const parsed = trackSchema.safeParse({ order: f.get("order"), proof: f.get("proof") });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { order: number, proof } = parsed.data;

  // Counted per order and per email or phone too: order numbers run in a row, so someone could try many with one phone number
  const who = proof.includes("@") ? proof.toLowerCase() : proof.replace(/\D/g, "").slice(-7);
  const busy = (await limitShared("trackOrder", `order:${Number(number)}`)) ?? (await limitShared("trackOrder", `proof:${who}`));
  if (busy) return { error: busy };

  const order = await db.order.findUnique({ where: { number: Number(number) }, include: { items: true } });
  // Same message for "no such order" and "wrong email/phone" so order numbers can't be probed
  if (!order || !guestOwnsOrder(order, proof)) return { error: "We couldn't find an order with those details. Check the number and the email or phone you used." };

  const user = await getCustomer();
  return { order: trackedOrder(order, !!user && (order.userId === user.id || order.email === user.email)) };
}
