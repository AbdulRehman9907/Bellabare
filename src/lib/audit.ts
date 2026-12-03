import "server-only";
import { revalidateTag } from "next/cache";
import { db } from "./db";
import { STORE_TAG } from "./store-tag";

export async function audit(actor: { id: string; name: string; role: string }, action: string, target = "", details = "") {
  // Every admin change is audited right after it is saved, so this keeps the cached store pages current
  if (!action.startsWith("auth.")) revalidateTag(STORE_TAG);
  try {
    await db.auditLog.create({
      data: { actorId: actor.id, actorName: actor.name, actorRole: actor.role, action, target: target.slice(0, 200), details: details.slice(0, 1000) },
    });
  } catch (e) {
    console.error("[audit] failed to write log", e);
  }
}
