"use client";

import { ActionButton } from "@/components/ui/actions";
import { SURFACE_INSET } from "@/components/ui/surface";
import { cn } from "@/lib/utils";
import { ACTION_ICONS, ENTITY_ICONS } from "@/components/ui/icons";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import type { Availability, StaffPick } from "../group-staff";
import type { ReviewHint } from "../review-hints";
import type { RoleRequirement } from "../service-point-roles";
import { NativeSelect, hhmm, orNull } from "./bits";
import { CustomTimeField } from "./custom-time-field";
import { RoleField } from "./role-field";
import { useOrganization } from "./store";

const NO_ROLES: RoleRequirement[] = [];

const MAX_LISTED = 40;

/**
 * Pencerelerdeki "personel ekle" bölümü: vardiya ve görev seçilir, personel aranır; her satırda
 * eklenebilirlik (`availability`) gösterilir, eklenemeyen personelin düğmesi kapalıdır.
 * `roles` verilirse görev yalnızca o rollerden seçilir. Saat vardiyadan gelir (özel saat satırda).
 */
export function StaffPicker({
  availability,
  onPick,
  defaultRole = "",
  roles = NO_ROLES,
  hints,
  compact = false,
  selectedId = null,
  pickLabel = "Ekle",
}: {
  availability: (pick: Pick<StaffPick, "staffId" | "shiftId">) => Availability;
  onPick: (pick: StaffPick) => void;
  defaultRole?: string;
  roles?: readonly RoleRequirement[];
  /** Geçmiş değerlendirme ipuçları (yalnızca yetkili aktör ve açık anahtar için dolu gelir). */
  hints?: Record<string, ReviewHint>;
  /** Tek kişi seçimi (ör. süpervizör): vardiya ve görev alanları gizlenir, vardiyasız/görevsiz seçilir. */
  compact?: boolean;
  /** Seçili kişi (tek kişi seçimi): satırda "Seçili" ile işaretlenir. */
  selectedId?: string | null;
  /** Satır düğmesinin metni; erişilebilir adı `${ad} ${pickLabel}` (küçük harfle) olur. */
  pickLabel?: string;
}) {
  const { staff, shifts } = useOrganization((s) => s.reference);
  const [query, setQuery] = useState("");
  const [shiftId, setShiftId] = useState("");
  const [chosenRole, setRole] = useState<string | null>(orNull(defaultRole));
  // Rol listesi varsa geçerli bir seçim olmalı: liste değişip seçim düşerse ilk rol kullanılır.
  const role = roles.length === 0 || roles.some((r) => r.role === chosenRole) ? chosenRole : (roles[0]?.role ?? null);
  const q = query.trim().toLocaleLowerCase("tr");
  const matches = staff.filter(
    (p) => !q || p.fullName.toLocaleLowerCase("tr").includes(q) || p.sicilNo.toLocaleLowerCase("tr").includes(q),
  );

  return (
    <div className={cn(SURFACE_INSET, "space-y-2 p-3")}>
      <div className={compact ? "grid gap-2" : "grid gap-2 sm:grid-cols-3"}>
        <div className="relative">
          <ACTION_ICONS.search aria-hidden className="pointer-events-none absolute left-2 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <Input
            type="search"
            aria-label="Personel ara"
            placeholder="Ad ya da sicil no"
            className="pl-8"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        {compact ? null : (
          <>
            <NativeSelect aria-label="Eklenecek vardiya" value={shiftId} onChange={(e) => setShiftId(e.target.value)}>
              <option value="">Vardiyasız</option>
              {shifts.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({hhmm(s.startTime)}–{hhmm(s.endTime)})
                </option>
              ))}
            </NativeSelect>
            <RoleField label="Eklenecek görev" value={role} roles={roles} onChange={setRole} />
          </>
        )}
      </div>
      {staff.length === 0 ? (
        <p className="text-xs text-slate-400">Aktif personel yok.</p>
      ) : (
        <ul className="max-h-64 space-y-1 overflow-y-auto" aria-label="Eklenebilecek personel">
          {matches.slice(0, MAX_LISTED).map((p) => {
            const a = availability({ staffId: p.id, shiftId: shiftId || null });
            const hint = hints?.[p.id];
            return (
              <li key={p.id} aria-current={p.id === selectedId ? "true" : undefined} className="flex flex-wrap items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-slate-700/50">
                <span className="min-w-0 flex-1 break-words text-slate-200">
                  {p.fullName} <span className="text-xs text-slate-500">({p.sicilNo})</span>
                </span>
                {p.id === selectedId ? (
                  <span className="rounded bg-blue-500/20 px-1.5 py-0.5 text-xs text-blue-300">Seçili</span>
                ) : null}
                {hint ? (
                  <span
                    className="rounded bg-slate-700 px-1.5 py-0.5 text-xs text-slate-300"
                    title={hintTitle(hint)}
                  >
                    {`Ort. ${hint.averageScore} · ${hint.reviewCount} değ.`}
                  </span>
                ) : null}
                {a.ok ? null : <span className="text-xs text-slate-400">{a.reason}</span>}
                <Button
                  size="sm"
                  variant="neutral"
                  disabled={!a.ok}
                  aria-label={`${p.fullName} ${pickLabel.toLocaleLowerCase("tr")}`}
                  onClick={() =>
                    onPick({
                      staffId: p.id,
                      shiftId: shiftId || null,
                      role,
                      shiftStart: null,
                      shiftEnd: null,
                    })
                  }
                >
                  <ENTITY_ICONS.walkIn aria-hidden className="size-4" />
                  {pickLabel}
                </Button>
              </li>
            );
          })}
          {matches.length === 0 ? <li className="px-2 text-xs text-slate-400">Eşleşen personel yok.</li> : null}
          {matches.length > MAX_LISTED ? (
            <li className="px-2 text-xs text-slate-400">İlk {MAX_LISTED} kişi gösteriliyor; aramayı daraltın.</li>
          ) : null}
        </ul>
      )}
    </div>
  );
}

/** Rozetin açıklaması: son etkinlik adı ve doluysa sonraki etkinlik notu. */
function hintTitle(hint: ReviewHint): string {
  const last = `Son etkinlik: ${hint.lastEventName}`;
  return hint.lastNextEventNotes ? `${last}
Sonraki etkinlik notu: ${hint.lastNextEventNotes}` : last;
}

/** Atanmış personel satırı: ad, vardiya, düzenlenebilir görev, özel saat ve çıkarma düğmesi. */
export function AssignedStaffRow({
  assignment,
  readOnly,
  note,
  roles = NO_ROLES,
  onRemove,
}: {
  assignment: { id: string; staffId: string; shiftId: string | null; role: string | null; shiftStart: string | null; shiftEnd: string | null };
  readOnly: boolean;
  note?: string;
  roles?: readonly RoleRequirement[];
  onRemove: () => void;
}) {
  const { staff, shifts } = useOrganization((s) => s.reference);
  const update = useOrganization((s) => s.updateAssignment);
  const person = staff.find((p) => p.id === assignment.staffId);
  const shift = shifts.find((s) => s.id === assignment.shiftId);
  const name = person?.fullName ?? "Aktif olmayan personel";
  const [confirmRemove, setConfirmRemove] = useState(false);
  return (
    <li className={cn(SURFACE_INSET, "flex flex-wrap items-center gap-2 px-2 py-1.5 text-sm")}>
      <span className="min-w-32 flex-1 text-slate-100">
        {name}
        <span className="block text-xs text-slate-400">
          {shift ? `${shift.name} (${hhmm(shift.startTime)}–${hhmm(shift.endTime)})` : "Vardiyasız"}
          {note ? ` · ${note}` : ""}
        </span>
      </span>
      <RoleField
        label={`${name} görevi`}
        placeholder="Görev"
        className="h-8 w-36"
        value={assignment.role}
        roles={roles}
        disabled={readOnly}
        onChange={(role) => update(assignment.id, { role })}
      />
      {readOnly ? null : (
        <ActionButton action="remove" size="sm" onClick={() => setConfirmRemove(true)} aria-label={`${name} çıkar`}>
          Çıkar
        </ActionButton>
      )}
      <div className="basis-full">
        <CustomTimeField assignment={assignment} readOnly={readOnly} />
      </div>
      <ConfirmDialog
        open={confirmRemove}
        onOpenChange={setConfirmRemove}
        variant="destructive"
        title="Personel çıkarılsın mı?"
        description={`${name} bu atamadan çıkarılacak.`}
        confirmText="Çıkar"
        cancelText="Vazgeç"
        onConfirm={() => {
          onRemove();
          setConfirmRemove(false);
        }}
      />
    </li>
  );
}
