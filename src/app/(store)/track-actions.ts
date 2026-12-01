"use server";

import { db } from "@/lib/db";
import { limit } from "@/lib/rate-limit";
import { firstError, trackSchema } from "@/lib/validation";
import { guestOwnsOrder, maskEmail, maskName, maskPhone } from "@/lib/security";
import type { TrackedOrder } from "@/components/store/order-timeline";

export async function trackOrder(_: unknown, f: FormData): Promise<{ error?: string; order?: TrackedOrder }> {
  const limited = await limit("track");
  if (limited) return { error: limited };
  const parsed = trackSchema.safeParse({ order: f.get("order"), proof: f.get("proof") });
  if (!parsed.success) return { error: firstError(parsed.error) };

  const order = await db.order.findUnique({ where: { number: Number(parsed.data.order) }, include: { items: true } });
  // Same message for "no such order" and "wrong email/phone" so order numbers can't be probed
  const notFound = { error: "We couldn't find an order with those details. Check the number and the email or phone you used." };
  if (!order || !guestOwnsOrder(order, parsed.data.proof)) return notFound;

  // Email is the stronger proof; phone digits only reveal a masked view (as in Aura's guest privacy rules)
  const full = parsed.data.proof.includes("@");
  return {
    order: {
      number: order.number,
      status: order.status,
      createdAt: order.createdAt.toISOString(),
      updatedAt: order.updatedAt.toISOString(),
      total: order.total,
      items: order.items.map((i) => ({ name: i.name, image: i.image, quantity: i.quantity, size: i.size, color: i.color })),
      name: full ? order.name : maskName(order.name),
      address: full ? `${order.address}, ${order.city}` : `Hidden for privacy · ${order.city}`,
      phone: full ? order.phone : maskPhone(order.phone),
      email: maskEmail(order.email),
      courierName: order.courierName,
      trackingNumber: order.trackingNumber,
      courierUrl: order.courierUrl,
      full,
    },
  };
}
