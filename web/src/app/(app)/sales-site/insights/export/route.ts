import { db } from "@/db/client";
import { ForbiddenError } from "@/features/auth/errors";
import { getActor } from "@/features/auth/session";
import { rejectMonitorOnly } from "@/features/monitor/access";
import { exportInsightsCsv } from "@/features/site-analytics/export";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "private, no-store" };

/** Ziyaretçi raporunun seçili görünümünü CSV olarak indirir (salt okunur; yetki rapor sorgularıyla aynıdır). */
export async function GET(request: Request): Promise<Response> {
  const actor = await getActor();
  if (!actor) return Response.json({ message: "Oturum gerekli" }, { status: 401, headers: NO_STORE });
  const blocked = rejectMonitorOnly(actor);
  if (blocked) return blocked;
  try {
    const result = await exportInsightsCsv(db, actor, new URL(request.url).searchParams);
    if (!result.ok) return Response.json({ message: result.message }, { status: result.status, headers: NO_STORE });
    return new Response(result.body, {
      headers: {
        ...NO_STORE,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${result.filename}"`,
      },
    });
  } catch (error) {
    if (error instanceof ForbiddenError) {
      return Response.json({ message: "Bu işlem için yetkiniz yok" }, { status: 403, headers: NO_STORE });
    }
    throw error;
  }
}
