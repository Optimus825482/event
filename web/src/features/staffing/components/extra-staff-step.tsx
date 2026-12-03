"use client";

import { useState } from "react";
import { ActionButton } from "@/components/ui/actions";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { SURFACE_INSET } from "@/components/ui/surface";
import { cn } from "@/lib/utils";
import { Chip, EmptyState, Section, hhmm, orNull } from "./bits";
import { useOrganization } from "./store";

/** Adım 4: kadro dışı (geçici) personel; personel kaydı yoktur, ad soyad ile tutulur. */
export function ExtraStaffStep({ readOnly }: { readOnly: boolean }) {
  const extras = useOrganization((s) => s.extraStaff);
  const groups = useOrganization((s) => s.groups);
  const tables = useOrganization((s) => s.reference.tables);
  const add = useOrganization((s) => s.addExtra);
  const update = useOrganization((s) => s.updateExtra);
  const remove = useOrganization((s) => s.removeExtra);
  const [pendingRemove, setPendingRemove] = useState<(typeof extras)[number] | null>(null);
  const toggle = (ids: string[], id: string) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);

  return (
    <Section
      title="Ekstra personel"
      icon={<ENTITY_ICONS.staff />}
      actions={
        readOnly ? null : (
          <ActionButton action="add" size="sm" onClick={add} />
        )
      }
    >
      {extras.length === 0 ? (
        <EmptyState>Ekstra personel yok.</EmptyState>
      ) : (
        <ul className="space-y-3">
          {extras.map((e) => (
            <li key={e.id} className={cn(SURFACE_INSET, "space-y-2 p-3")}>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                <Input
                  aria-label="Ad soyad"
                  placeholder="Ad soyad"
                  value={e.fullName}
                  disabled={readOnly}
                  onChange={(ev) => update(e.id, { fullName: ev.target.value })}
                />
                <Input
                  aria-label="Unvan"
                  placeholder="Unvan"
                  value={e.position ?? ""}
                  disabled={readOnly}
                  onChange={(ev) => update(e.id, { position: orNull(ev.target.value) })}
                />
                <Input
                  aria-label="Görev"
                  placeholder="Görev"
                  value={e.role ?? ""}
                  disabled={readOnly}
                  onChange={(ev) => update(e.id, { role: orNull(ev.target.value) })}
                />
                <Input
                  type="time"
                  aria-label="Vardiya başlangıcı"
                  value={hhmm(e.shiftStart)}
                  disabled={readOnly}
                  onChange={(ev) => update(e.id, { shiftStart: orNull(ev.target.value) })}
                />
                <Input
                  type="time"
                  aria-label="Vardiya bitişi"
                  value={hhmm(e.shiftEnd)}
                  disabled={readOnly}
                  onChange={(ev) => update(e.id, { shiftEnd: orNull(ev.target.value) })}
                />
              </div>
              <div className="flex flex-wrap gap-1.5" aria-label="Gruplar">
                {groups.map((g) => (
                  <Chip
                    key={g.id}
                    active={e.groupIds.includes(g.id)}
                    color={g.color}
                    disabled={readOnly}
                    onClick={() => update(e.id, { groupIds: toggle(e.groupIds, g.id) })}
                  >
                    {g.name}
                  </Chip>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5" aria-label="Masalar">
                {tables.map((t) => (
                  <Chip
                    key={t.id}
                    active={e.tableIds.includes(t.id)}
                    disabled={readOnly}
                    onClick={() => update(e.id, { tableIds: toggle(e.tableIds, t.id) })}
                  >
                    {t.label}
                  </Chip>
                ))}
              </div>
              {readOnly ? null : (
                <div className="flex justify-end">
                  <ActionButton
                    action="remove"
                    size="sm"
                    className="text-red-400 hover:text-red-300"
                    onClick={() => setPendingRemove(e)}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={pendingRemove !== null}
        onOpenChange={(o) => !o && setPendingRemove(null)}
        variant="destructive"
        title="Ekstra personel kaldırılsın mı?"
        description={`${pendingRemove?.fullName.trim() || "Adsız personel"} ekstra personel listesinden çıkarılacak.`}
        action="remove"
        confirmText="Kaldır"
        onConfirm={() => {
          if (pendingRemove) remove(pendingRemove.id);
          setPendingRemove(null);
        }}
      />
    </Section>
  );
}
