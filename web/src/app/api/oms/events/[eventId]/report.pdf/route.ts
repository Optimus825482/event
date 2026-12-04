import { db } from "@/db/client";
import { ForbiddenError } from "@/features/auth/errors";
import { monitorActorFromRequest } from "@/features/monitor/access";
import { getMonitorReport } from "@/features/monitor/report";
import { monitorReportFileName } from "@/features/monitor/report-file-name";
import { renderMonitorReportPdf } from "@/features/monitor/report-pdf";
import { DomainError } from "@/lib/action";
import { isUuid } from "@/lib/identifiers";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "cache-control": "no-store" };

type Ctx = { params: Promise<{ eventId: string }> };

const notFound = () => Response.json({ message: "Etkinlik bulunamadı" }, { status: 404, headers: NO_STORE });

/** `filename` yalnızca ASCII; Türkçe ad `filename*` (RFC 5987) ile gider. */
function contentDisposition(fileName: string): string {
  const ascii = fileName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `inline; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`;
}

/** Etkinlik raporunun PDF'i (tamamlanmışsa arşivden, değilse ara rapor). Salt okunur. */
export async function GET(request: Request, ctx: Ctx): Promise<Response> {
  const actor = await monitorActorFromRequest(request);
  if (actor instanceof Response) return actor;
  const { eventId } = await ctx.params;
  if (!isUuid(eventId)) return notFound();
  try {
    const report = await getMonitorReport(db, actor, eventId);
    let bytes: Uint8Array;
    try {
      bytes = await renderMonitorReportPdf(report);
    } catch {
      return Response.json({ message: "PDF oluşturulamadı" }, { status: 500, headers: NO_STORE });
    }
    return new Response(new Uint8Array(bytes), {
      headers: {
        ...NO_STORE,
        "content-type": "application/pdf",
        "content-length": String(bytes.byteLength),
        "content-disposition": contentDisposition(monitorReportFileName(report)),
      },
    });
  } catch (error) {
    if (error instanceof DomainError && error.code === "not_found") return notFound();
    if (error instanceof ForbiddenError) {
      return Response.json({ message: "Bu işlem için yetkiniz yok" }, { status: 403, headers: NO_STORE });
    }
    throw error;
  }
}
