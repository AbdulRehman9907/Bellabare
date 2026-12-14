import { maskName, maskPhone } from "./security";
import { cancelWhy } from "./utils";

export type TrackedOrder = {
  number: number; status: string; createdAt: string; updatedAt: string; total: number;
  items: { name: string; image: string; quantity: number; size: string; color: string }[];
  itemCount: number;
  name: string; address: string; phone: string;
  courierName: string; trackingNumber: string; courierUrl: string; full: boolean;
  cancelWhy: string;
};

type Row = Omit<TrackedOrder, "createdAt" | "updatedAt" | "itemCount" | "full" | "cancelWhy"> & { createdAt: Date; updatedAt: Date; city: string; cancelReason: string; cancelNote: string };

/**
 * What the tracking page shows. An order number with an email or phone is easy for someone else to know,
 * so that only shows progress. Everything else needs the signed link from our email or a signed-in owner.
 */
export function trackedOrder(o: Row, full: boolean): TrackedOrder {
  return {
    number: o.number,
    status: o.status,
    createdAt: o.createdAt.toISOString(),
    updatedAt: o.updatedAt.toISOString(),
    total: o.total,
    items: full ? o.items.map((i) => ({ name: i.name, image: i.image, quantity: i.quantity, size: i.size, color: i.color })) : [],
    itemCount: o.items.reduce((n, i) => n + i.quantity, 0),
    name: full ? o.name : maskName(o.name),
    address: full ? `${o.address}, ${o.city}` : "",
    phone: full ? o.phone : maskPhone(o.phone),
    courierName: o.courierName,
    trackingNumber: o.trackingNumber,
    courierUrl: o.courierUrl,
    full,
    // The staff note may be personal, so it needs the same proof as the address
    cancelWhy: o.status === "CANCELLED" ? cancelWhy(o.cancelReason, full ? o.cancelNote : "") : "",
  };
}
