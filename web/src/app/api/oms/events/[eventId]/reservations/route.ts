import { db } from "@/db/client";
import { ForbiddenError } from "@/features/auth/errors";
import { monitorActorFromRequest } from "@/features/monitor/access";
import { getMonitorReservations } from "@/features/monitor/reservations";
import { DomainError } from "@/lib/action";
import { isUuid } from "@/lib/identifiers";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "cache-control": "no-store" };

type Ctx = { params: Promise<{ eventId: string }> };

const notFound = () => Response.json({ message: "Etkinlik bulunamadı" }, { status: 404, headers: NO_STORE });

/** Salon rezervasyonları: Casino masaları, durum özeti ve liste; salt okunur. Bozuk kimlik ya da olmayan etkinlik 404'tür. */
export async function GET(request: Request, ctx: Ctx): Promise<Response> {
  const actor = await monitorActorFromRequest(request);
  if (actor instanceof Response) return actor;
  const { eventId } = await ctx.params;
  if (!isUuid(eventId)) return notFound();
  try {
    const model = await getMonitorReservations(db, actor, eventId);
    return Response.json(model, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof DomainError && error.code === "not_found") return notFound();
    if (error instanceof ForbiddenError) {
      return Response.json({ message: "Bu işlem için yetkiniz yok" }, { status: 403, headers: NO_STORE });
    }
    throw error;
  }
}
