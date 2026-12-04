import { db } from "@/db/client";
import { ForbiddenError } from "@/features/auth/errors";
import { getActorFromHeaders } from "@/features/auth/session";
import { rejectMonitorOnly } from "@/features/monitor/access";
import { getOrganizationReport, isOrganizationDepartment } from "@/features/reports/organization";
import { organizationReportFileName, renderOrganizationReportPdf } from "@/features/reports/organization-pdf";
import { DomainError } from "@/lib/action";

export const runtime = "nodejs";

type Params = Promise<{ eventId: string }>;

/**
 * Departman organizasyon raporunu PDF olarak indirir. Yetki departmana göre denetlenir;
 * `departman` sorgu parametresi zorunludur (entertainment | fnb | casino).
 */
export async function GET(request: Request, { params }: { params: Params }) {
  const actor = await getActorFromHeaders(request.headers);
  if (!actor) return Response.json({ message: "Oturum gerekli" }, { status: 401 });
  const blocked = rejectMonitorOnly(actor);
  if (blocked) return blocked;

  const department = new URL(request.url).searchParams.get("departman");
  if (!isOrganizationDepartment(department)) {
    return Response.json(
      { message: "Geçerli departman: entertainment, fnb, casino" },
      { status: 400 },
    );
  }

  const { eventId } = await params;
  try {
    const report = await getOrganizationReport(db, actor, eventId, department);
    const bytes = await renderOrganizationReportPdf(report);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${organizationReportFileName(report)}"`,
        "Content-Length": String(bytes.byteLength),
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    if (error instanceof ForbiddenError) {
      return Response.json({ message: "Bu işlem için yetkiniz yok" }, { status: 403 });
    }
    if (error instanceof DomainError) {
      const status = error.code === "not_found" ? 404 : error.code === "conflict" ? 409 : 400;
      return Response.json({ message: error.message }, { status });
    }
    throw error;
  }
}
