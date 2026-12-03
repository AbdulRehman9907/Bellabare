import "server-only";
import type { Prisma } from "@prisma/client";

export const ORDER_TX = { maxWait: 10_000, timeout: 20_000 };

/** Orders are saved one at a time, so two can't take the same number. Released when the transaction ends. */
export async function lockOrders(tx: Prisma.TransactionClient) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(424201)`;
}
