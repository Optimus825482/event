import { db } from "@/db/client";
import { exportArchive } from "@/features/archive/export";
import { XLSX_CONTENT_TYPE } from "@/features/archive/xlsx";
import { rejectMonitorOnly } from "@/features/monitor/access";
import { getActor } from "@/features/auth/session";

type Params = Promise<{ eventId: string }>;

/** Arşiv kaydını Excel olarak indirir (salt okunur; izin `archive:view`). */
export async function GET(_request: Request, { params }: { params: Params }) {
  const { eventId } = await params;
  const actor = await getActor();
  if (actor) {
    const blocked = rejectMonitorOnly(actor);
    if (blocked) return blocked;
  }
  const result = await exportArchive(db, actor, eventId);
  if (!result.ok) return Response.json({ message: result.message }, { status: result.status });
  return new Response(new Uint8Array(result.bytes), {
    headers: {
      "Content-Type": XLSX_CONTENT_TYPE,
      "Content-Disposition": `attachment; filename="${result.filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
