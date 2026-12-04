// Ready-made WhatsApp messages for an order: fills the template from Admin > Homepage
// and opens WhatsApp on the customer's number with the message typed in.

import { whatsappNumber } from "./input";
import { formatPrice } from "./utils";

export type MessageOrder = {
  number: number;
  name: string;
  phone: string;
  address: string;
  city: string;
  total: number;
  courierName: string;
  trackingNumber: string;
  items: { name: string; quantity: number; size?: string; color?: string }[];
};

export type MessageContext = { storeName: string; currency: string; trackingLink: string };

/** Swaps {name} and friends for this order's details. Unknown {words} are left as they are. */
export function fillOrderMessage(template: string, o: MessageOrder, c: MessageContext): string {
  const items = o.items
    .map((i) => `${i.name}${[i.color, i.size].filter(Boolean).length ? ` (${[i.color, i.size].filter(Boolean).join(", ")})` : ""}${i.quantity > 1 ? ` x${i.quantity}` : ""}`)
    .join(", ");
  const values: Record<string, string> = {
    "{name}": o.name.trim().split(/\s+/)[0] || o.name,
    "{orderNumber}": `BB-${o.number}`,
    "{total}": formatPrice(o.total, c.currency),
    "{items}": items,
    "{address}": o.address,
    "{city}": o.city,
    "{storeName}": c.storeName,
    "{courier}": o.courierName || "our courier",
    "{trackingNumber}": o.trackingNumber,
    "{trackingLink}": c.trackingLink,
  };
  return template.replace(/\{[a-zA-Z]+\}/g, (m) => values[m] ?? m).replace(/[ \t]+/g, " ").trim();
}

/** A wa.me link that opens a chat with the customer, or null when the phone number can't be a WhatsApp number. */
export function whatsappLink(phone: string, message: string): string | null {
  const number = whatsappNumber(phone);
  return number ? `https://wa.me/${number}?text=${encodeURIComponent(message)}` : null;
}
