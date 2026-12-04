import { db } from "@/db/client";
import { ForbiddenError } from "@/features/auth/errors";
import { getActorFromHeaders } from "@/features/auth/session";
import { rejectMonitorOnly } from "@/features/monitor/access";
import { getSiteLiveSummary } from "@/features/site-analytics/queries";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "cache-control": "no-store" };

/** Panodaki canlı ziyaretçi kartının yoklama ucu: oturumlu, yetkili kullanıcıya anlık özet. */
export async function GET(request: Request): Promise<Response> {
  const actor = await getActorFromHeaders(request.headers);
  if (!actor) return Response.json({ message: "Oturum gerekli" }, { status: 401, headers: NO_STORE });
  const blocked = rejectMonitorOnly(actor);
  if (blocked) return blocked;
  try {
    return Response.json(await getSiteLiveSummary(db, actor), { headers: NO_STORE });
  } catch (error) {
    if (error instanceof ForbiddenError) {
      return Response.json({ message: "Bu işlem için yetkiniz yok" }, { status: 403, headers: NO_STORE });
    }
    throw error;
  }
}
