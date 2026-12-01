import "server-only";
import { db } from "./db";

export async function audit(actor: { id: string; name: string; role: string }, action: string, target = "", details = "") {
  try {
    await db.auditLog.create({
      data: { actorId: actor.id, actorName: actor.name, actorRole: actor.role, action, target: target.slice(0, 200), details: details.slice(0, 1000) },
    });
  } catch (e) {
    console.error("[audit] failed to write log", e);
  }
}
