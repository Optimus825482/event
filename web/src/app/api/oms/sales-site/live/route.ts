import { db } from "@/db/client";
import { ForbiddenError } from "@/features/auth/errors";
import { monitorActorFromRequest } from "@/features/monitor/access";
import { getMonitorSiteLive } from "@/features/monitor/site-overview";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "cache-control": "no-store" };

/** Satış sitesinde şu an olanlar ve bugünün ziyaret özeti; 10 sn'de bir yoklanır. Salt okunur. */
export async function GET(request: Request): Promise<Response> {
  const actor = await monitorActorFromRequest(request);
  if (actor instanceof Response) return actor;
  try {
    const data = await getMonitorSiteLive(db, actor);
    return Response.json(data, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof ForbiddenError) {
      return Response.json({ message: "Bu işlem için yetkiniz yok" }, { status: 403, headers: NO_STORE });
    }
    throw error;
  }
}
