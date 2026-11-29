import { notFound } from "next/navigation";
import { db } from "@/db/client";
import { authorize, can } from "@/features/auth/policy";
import { inDepartment, isAdmin } from "@/features/auth/scope";
import { requirePolicyActor } from "@/features/auth/permissions";
import { DomainError } from "@/lib/action";
import { isUuid } from "@/lib/identifiers";
import type { WizardTemplate } from "./board";
import { listEventsFilterSchema } from "./schemas";
import { listVenueTemplates } from "@/features/venue/templates-service";
import { getEvent, listEventBoard, listEventTables, listEvents } from "./service";

export async function loadEventList(rawFilter: unknown) {
  const actor = await requirePolicyActor();
  authorize(actor, "events", "view");
  const parsed = listEventsFilterSchema.safeParse(rawFilter);
  return listEvents(db, actor, parsed.success ? parsed.data : {});
}

/** Etkinlik ayrıntısı + masalar. Kimlik geçersizse ya da kayıt görünmüyorsa 404. */
export async function loadEventDetail(id: string) {
  const actor = await requirePolicyActor();
  authorize(actor, "events", "view");
  if (!isUuid(id)) notFound();
  try {
    const event = await getEvent(db, actor, id);
    const tables = await listEventTables(db, id);
    return { event, tables };
  } catch (error) {
    if (error instanceof DomainError && error.code === "not_found") notFound();
    throw error;
  }
}

/** Etkinlik panosu verisi (arama süzgeci uygulanmış tüm liste). Sekmelere bölme sayfada yapılır. */
export async function loadEventBoard(search: string | undefined) {
  const actor = await requirePolicyActor();
  authorize(actor, "events", "view");
  const parsed = listEventsFilterSchema.shape.search.safeParse(search);
  const items = await listEventBoard(db, actor, { search: parsed.success ? parsed.data : undefined });
  return {
    items,
    canCreate: can(actor, "events", "create"),
    canEdit: can(actor, "events", "edit"),
    canDelete: can(actor, "events", "delete"),
    canEditVenue: can(actor, "venues", "edit"),
    // Satış sitesi sayfası entertainment guard'lı; F&B ve casino kullanıcısına adım linki gösterilmez.
    canViewSalesSite: can(actor, "events", "view") && (isAdmin(actor) || inDepartment(actor, "entertainment")),
    canViewInvitation: can(actor, "invitations", "view"),
  };
}

/** Yeni etkinlik sihirbazı seçenekleri: yalnızca kullanıcının görebildiği salon şablonları. */
export async function loadWizardOptions() {
  const actor = await requirePolicyActor();
  if (!can(actor, "events", "create")) notFound();
  const canVenue = can(actor, "venues", "view");
  const venue = canVenue ? await listVenueTemplates(db, actor) : [];
  const venueTemplates: WizardTemplate[] = venue.map((t) => ({
    id: t.id,
    name: t.name,
    description: t.description,
    detail: `${t.tableCount} masa · ${t.capacity} kişi`,
  }));
  return {
    venueTemplates,
    canApplyVenue: can(actor, "venues", "edit") && canVenue,
    canInvite: can(actor, "events", "view"),
    canEditSalesSite: can(actor, "events", "edit"),
  };
}
