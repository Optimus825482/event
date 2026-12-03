"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Layers, UserCog } from "lucide-react";
import { StatCard } from "@/components/layout/stat-card";
import { ActionButton } from "@/components/ui/actions";
import { DataTableToolbar, SimpleDataTable } from "@/components/ui/data-table";
import { ENTITY_ICONS, STATUS_ICONS } from "@/components/ui/icons";
import { saveOrganizationAction } from "../actions";
import type { SectionHead } from "../section-heads-service";
import { findShiftOverlaps, overlapMessage } from "../shift-overlap";
import { Section } from "./bits";
import { SupervisorLabel, useSupervisorInfo } from "./group-supervisor-field";
import { SectionHeadsCard } from "./section-heads-card";
import { toSavePayload, useOrganization, useOrganizationStoreApi } from "./store";

type Status = { kind: "ok" | "error"; message: string; details?: string[] } | null;

function detailsOf(fieldErrors: Record<string, string[]> | undefined): string[] {
  if (!fieldErrors) return [];
  return Object.entries(fieldErrors).flatMap(([field, messages]) => messages.map((m) => `${field}: ${m}`));
}

function SupervisorName({ staffId }: { staffId: string | null }) {
  const info = useSupervisorInfo(staffId);
  if (!info) return <span className="text-muted-foreground">Şef yok</span>;
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 text-muted-foreground">
      Şef: <SupervisorLabel info={info} />
    </span>
  );
}

/** Adım 5: kontrol listesi ve tek transaction'lık kayıt. */
export function SummaryStep({ eventId, readOnly, sectionHeads }: { eventId: string; readOnly: boolean; sectionHeads: SectionHead[] }) {
  const staff = useOrganization((s) => s.reference.staff);
  const supervisorNames = useOrganization((s) => s.reference.supervisorNames);
  const shifts = useOrganization((s) => s.reference.shifts);
  const sameDayDuties = useOrganization((s) => s.reference.sameDayDuties);
  const router = useRouter();
  const store = useOrganizationStoreApi();
  const teams = useOrganization((s) => s.teams);
  const groups = useOrganization((s) => s.groups);
  const assignments = useOrganization((s) => s.assignments);
  const extras = useOrganization((s) => s.extraStaff);
  const tables = useOrganization((s) => s.reference.tables);
  const dirty = useOrganization((s) => s.dirty);
  const [status, setStatus] = useState<Status>(null);
  const [pending, startTransition] = useTransition();

  const tableAssignments = assignments.filter((a) => a.assignmentType === "table").length;
  const grouped = new Set(groups.flatMap((g) => g.tableIds));
  const served = new Set(assignments.flatMap((a) => (a.assignmentType === "table" ? a.tableIds : [])));
  const warnings = [
    ...(tables.filter((t) => !grouped.has(t.id)).length > 0
      ? [`${tables.filter((t) => !grouped.has(t.id)).length} masa hiçbir grupta değil`]
      : []),
    ...groups.filter((g) => !g.teamId).map((g) => `"${g.name}" grubunun ekibi yok`),
    ...(tables.filter((t) => !t.isLoca && !served.has(t.id)).length > 0
      ? [`${tables.filter((t) => !t.isLoca && !served.has(t.id)).length} masaya personel atanmadı (localar hariç)`]
      : []),
    ...groups
      .filter((g) => g.supervisorStaffId && !staff.some((p) => p.id === g.supervisorStaffId))
      .map((g) => `"${g.name}" grubunun şefi pasif: ${supervisorNames[g.supervisorStaffId ?? ""] ?? "bilinmeyen personel"}`),
    ...extras.filter((e) => e.fullName.trim() === "").map(() => "Adı boş ekstra personel var"),
    // Çakışan saat engel değildir; atayan kişi görsün ve bilerek kaydetsin.
    ...findShiftOverlaps(assignments, shifts, sameDayDuties ?? []).map((o) =>
      overlapMessage(o, staff.find((p) => p.id === o.staffId)?.fullName ?? "Personel"),
    ),
  ];

  const save = () =>
    startTransition(async () => {
      setStatus(null);
      const res = await saveOrganizationAction(toSavePayload(eventId, store.getState()));
      if (res.ok) {
        setStatus({ kind: "ok", message: "Organizasyon kaydedildi." });
        router.refresh();
      } else {
        setStatus({ kind: "error", message: res.message, details: detailsOf(res.fieldErrors) });
      }
    });

  return (
    <div className="space-y-4">
      <Section title="Özet" icon={<ENTITY_ICONS.report />}>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <StatCard label="Ekip" value={teams.length} tone="blue" icon={<ENTITY_ICONS.team aria-hidden className="size-5" />} />
          <StatCard label="Grup" value={groups.length} tone="purple" icon={<Layers aria-hidden className="size-5" />} />
          <StatCard label="Masa ataması" value={tableAssignments} tone="emerald" icon={<UserCog aria-hidden className="size-5" />} />
          <StatCard label="Özel görev / servis noktası" value={assignments.length - tableAssignments} tone="amber" icon={<UserCog aria-hidden className="size-5" />} />
          <StatCard label="Ekstra personel" value={extras.length} tone="slate" icon={<ENTITY_ICONS.walkIn aria-hidden className="size-5" />} />
        </dl>
        {warnings.length > 0 ? (
          <ul className="space-y-1 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-400">
            {warnings.map((w, i) => (
              <li key={`${w}-${i}`} className="flex items-center gap-2">
                <STATUS_ICONS.warning aria-hidden className="size-4 shrink-0" />
                {w}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Uyarı yok.</p>
        )}
      </Section>

      <SimpleDataTable
        label="Grup şefleri"
        toolbar={<DataTableToolbar title="Şefler" icon={<ENTITY_ICONS.staff />} count={groups.length} />}
        rows={groups}
        rowKey="id"
        empty={{ title: "Grup yok." }}
        columns={[
          { key: "group", header: "Grup", cell: (g) => g.name || "Adsız grup" },
          { key: "supervisor", header: "Şef", cell: (g) => <SupervisorName staffId={g.supervisorStaffId} /> },
        ]}
      />

      <SectionHeadsCard
        eventId={eventId}
        heads={sectionHeads}
        candidates={staff.map((p) => ({ staffId: p.id, fullName: p.fullName }))}
        canEdit={!readOnly}
      />

      {readOnly ? (
        <p className="text-sm text-muted-foreground">Bu etkinlikte değişiklik yapılamaz (yetki ya da etkinlik durumu).</p>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <ActionButton action="save" onClick={save} disabled={pending}>
            {pending ? "Kaydediliyor…" : "Planı kaydet ve devret"}
          </ActionButton>
          {dirty ? <span className="text-sm text-muted-foreground">Kaydedilmemiş değişiklikler var.</span> : null}
        </div>
      )}

      {status ? (
        <div role={status.kind === "error" ? "alert" : "status"} className="space-y-1 text-sm">
          <p className={status.kind === "error" ? "text-destructive" : "text-emerald-400"}>
            {status.message}
          </p>
          {status.details?.map((d) => (
            <p key={d} className="text-xs text-destructive">
              {d}
            </p>
          ))}
        </div>
      ) : null}
    </div>
  );
}
