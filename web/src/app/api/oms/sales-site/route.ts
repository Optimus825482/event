import { db } from "@/db/client";
import { ForbiddenError } from "@/features/auth/errors";
import { monitorActorFromRequest } from "@/features/monitor/access";
import { getMonitorSiteOverview } from "@/features/monitor/site-overview";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "cache-control": "no-store" };

/** Satış sitesi genel görünümü (site geneli ziyaret ve bilet satışı toplamları, 30 günlük seri); salt okunur. */
export async function GET(request: Request): Promise<Response> {
  const actor = await monitorActorFromRequest(request);
  if (actor instanceof Response) return actor;
  try {
    const data = await getMonitorSiteOverview(db, actor);
    return Response.json(data, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof ForbiddenError) {
      return Response.json({ message: "Bu işlem için yetkiniz yok" }, { status: 403, headers: NO_STORE });
    }
    throw error;
  }
}
