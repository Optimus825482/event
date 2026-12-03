import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/db/client";
import { artists, eventSiteContent } from "@/db/schema";
import { authorize, can } from "@/features/auth/policy";
import { requirePolicyActor } from "@/features/auth/permissions";
import type { Actor } from "@/features/auth/session";
import { getEventOrThrow } from "@/features/events/service";
import { validImagePath } from "@/features/sales-site/image-status";
import { VISUAL_KINDS, type VisualKind } from "@/features/visual-studio/schema";
import { getVisualDesign } from "@/features/visual-studio/service";
import { buildVisualTemplate, type VisualTemplateData } from "@/features/visual-studio/templates";
import { VisualStudio } from "@/features/visual-studio/visual-studio";
import { DomainError } from "@/lib/action";
import { isUuid } from "@/lib/identifiers";
import { PageHeader } from "@/components/layout/page-header";
import { ENTITY_ICONS } from "@/components/ui/icons";

export const metadata: Metadata = { title: "Görsel Stüdyo | EventFlow" };

/** Geçersiz tür isteği hero'ya düşer; dizi gelirse ilk eleman değerlendirilir. */
function parseKind(raw: string | string[] | undefined): VisualKind {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value && (VISUAL_KINDS as readonly string[]).includes(value) ? (value as VisualKind) : "hero";
}

/** Etkinliği, şablon verisini ve varsa kayıtlı tasarımı hazırlar; kayıt yoksa tür şablonu döner. */
async function loadStudioPage(actor: Actor, eventId: string, kind: VisualKind) {
  try {
    const event = await getEventOrThrow(db, eventId);
    const [[siteRow], artistRows] = await Promise.all([
      db
        .select({ heroImage: eventSiteContent.heroImage })
        .from(eventSiteContent)
        .where(eq(eventSiteContent.eventId, event.id)),
      event.artistId
        ? db.select({ image: artists.image }).from(artists).where(eq(artists.id, event.artistId))
        : Promise.resolve([]),
    ]);
    const artistRow = artistRows[0];

    // Şablon yalnızca görselleri kullanır; hero alanı video da olabileceğinden geçerli görsel yolu süzülür.
    const data: VisualTemplateData = {
      eventName: event.name,
      startsAt: event.startsAt.toISOString(),
      artistName: event.artistName,
      venueName: null,
      heroImage: validImagePath(siteRow?.heroImage ?? null),
      coverImage: validImagePath(event.coverImage),
      artistImage: validImagePath(artistRow?.image ?? null),
    };
    const design = (await getVisualDesign(db, actor, event.id, kind)) ?? buildVisualTemplate(kind, data);
    return { event, design };
  } catch (error) {
    if (error instanceof DomainError && error.code === "not_found") notFound();
    throw error;
  }
}

export default async function VisualStudioPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const actor = await requirePolicyActor();
  authorize(actor, "events", "view");
  if (!isUuid(id)) notFound();

  const kind = parseKind(query.kind);
  const pool = Array.isArray(query.pool) ? query.pool[0] : query.pool;
  const initialTarget = pool === "general" ? "general" : "event";
  const { event, design } = await loadStudioPage(actor, id, kind);
  const canEdit = can(actor, "events", "edit");

  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
      <PageHeader
        className="mb-0"
        back={{ href: `/events/${event.id}`, label: `${event.name} · Etkinlik` }}
        icon={<ENTITY_ICONS.poster className="text-blue-400" />}
        title="Görsel Stüdyo"
      />
      <VisualStudio
        eventId={event.id}
        eventName={event.name}
        kind={kind}
        initialDesign={design}
        canEdit={canEdit}
        initialTarget={initialTarget}
      />
    </div>
  );
}
