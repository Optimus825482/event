import { db } from "@/db/client";
import { ForbiddenError } from "@/features/auth/errors";
import { listMonitorEvents } from "@/features/monitor/event-list";
import { monitorActorFromRequest } from "@/features/monitor/access";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "cache-control": "no-store" };

/** Sahip paneli etkinlik listesi: yaşam döngüsü gruplarında, salt okunur. */
export async function GET(request: Request): Promise<Response> {
  const actor = await monitorActorFromRequest(request);
  if (actor instanceof Response) return actor;
  try {
    // Kartlar birden çok okumadan türer; tek işlem içinde tutarlı anlık görüntü.
    const groups = await db.transaction((tx) => listMonitorEvents(tx, actor));
    return Response.json({ groups }, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof ForbiddenError) {
      return Response.json({ message: "Bu işlem için yetkiniz yok" }, { status: 403, headers: NO_STORE });
    }
    throw error;
  }
}
