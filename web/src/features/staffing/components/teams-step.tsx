"use client";

import { useState } from "react";
import { ActionButton } from "@/components/ui/actions";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableEmpty,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
  DataTableToolbar,
} from "@/components/ui/data-table";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { SURFACE_INSET } from "@/components/ui/surface";
import { cn } from "@/lib/utils";
import { Chip, EmptyState, NativeSelect, Section, Swatch } from "./bits";
import { useOrganization } from "./store";

/** Adım 2: ekipler (üyeler, lider) ve grup ↔ ekip bağları. Bir grup tek ekibe bağlanır. */
export function TeamsStep({ readOnly }: { readOnly: boolean }) {
  const teams = useOrganization((s) => s.teams);
  const groups = useOrganization((s) => s.groups);
  const staff = useOrganization((s) => s.reference.staff);
  const addTeam = useOrganization((s) => s.addTeam);
  const updateTeam = useOrganization((s) => s.updateTeam);
  const removeTeam = useOrganization((s) => s.removeTeam);
  const toggleMember = useOrganization((s) => s.toggleMember);
  const setGroupTeam = useOrganization((s) => s.setGroupTeam);
  const [pendingRemove, setPendingRemove] = useState<(typeof teams)[number] | null>(null);

  return (
    <div className="space-y-4">
      <Section
        title="Ekipler"
        icon={<ENTITY_ICONS.team />}
        actions={readOnly ? null : <ActionButton action="add" size="sm" onClick={addTeam}>Ekip ekle</ActionButton>}
      >
        {teams.length === 0 ? (
          <EmptyState>Henüz ekip yok.</EmptyState>
        ) : (
          <ul className="space-y-3">
            {teams.map((team) => (
              <li key={team.id} className={cn(SURFACE_INSET, "space-y-2 p-3")}>
                <div className="flex flex-wrap items-center gap-2">
                  <Swatch color={team.color} />
                  <Input
                    aria-label="Ekip adı"
                    className="max-w-xs"
                    value={team.name}
                    disabled={readOnly}
                    onChange={(e) => updateTeam(team.id, { name: e.target.value })}
                  />
                  <input
                    type="color"
                    aria-label="Ekip rengi"
                    value={team.color}
                    disabled={readOnly}
                    onChange={(e) => updateTeam(team.id, { color: e.target.value })}
                    className="h-9 w-10 rounded border border-input"
                  />
                  <NativeSelect
                    aria-label="Ekip kaptanı"
                    className="max-w-xs"
                    value={team.leaderStaffId ?? ""}
                    disabled={readOnly}
                    onChange={(e) => updateTeam(team.id, { leaderStaffId: e.target.value || null })}
                  >
                    <option value="">Kaptan yok</option>
                    {team.members.map((m) => (
                      <option key={m.staffId} value={m.staffId}>
                        {staff.find((s) => s.id === m.staffId)?.fullName ?? "Bilinmeyen personel"}
                      </option>
                    ))}
                  </NativeSelect>
                  {readOnly ? null : (
                    <ActionButton
                      action="delete"
                      size="sm"
                      className="text-red-400 hover:text-red-300"
                      onClick={() => setPendingRemove(team)}
                    />
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5" aria-label={`${team.name} üyeleri`}>
                  {staff.length === 0 ? (
                    <span className="text-xs text-muted-foreground">Aktif personel yok.</span>
                  ) : (
                    staff.map((p) => (
                      <Chip
                        key={p.id}
                        active={team.members.some((m) => m.staffId === p.id)}
                        color={team.color}
                        disabled={readOnly}
                        onClick={() => toggleMember(team.id, p.id)}
                      >
                        {p.fullName}
                      </Chip>
                    ))
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <DataTable
        label="Grup → ekip"
        minWidth={420}
        stickyFirst
        toolbar={<DataTableToolbar title="Grup → ekip" icon={<ENTITY_ICONS.table />} count={groups.length} />}
      >
        <DataTableHeader>
          <DataTableRow>
            <DataTableHead>Grup</DataTableHead>
            <DataTableHead numeric>Masa</DataTableHead>
            <DataTableHead>Ekip</DataTableHead>
          </DataTableRow>
        </DataTableHeader>
        <DataTableBody>
          {groups.length === 0 ? <DataTableEmpty colSpan={3} title="Önce masa grubu oluşturun." /> : null}
          {groups.map((g) => (
            <DataTableRow key={g.id}>
              <DataTableCell primary>
                <span className="inline-flex items-center gap-2">
                  <Swatch color={g.color} />
                  {g.name}
                </span>
              </DataTableCell>
              <DataTableCell numeric muted>
                {g.tableIds.length} masa
              </DataTableCell>
              <DataTableCell>
                <NativeSelect
                  aria-label={`${g.name} ekibi`}
                  className="max-w-[12rem]"
                  value={g.teamId ?? ""}
                  disabled={readOnly}
                  onChange={(e) => setGroupTeam(g.id, e.target.value || null)}
                >
                  <option value="">Ekip yok</option>
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </NativeSelect>
              </DataTableCell>
            </DataTableRow>
          ))}
        </DataTableBody>
      </DataTable>

      <ConfirmDialog
        open={pendingRemove !== null}
        onOpenChange={(o) => !o && setPendingRemove(null)}
        variant="destructive"
        title="Ekip silinsin mi?"
        description={`"${pendingRemove?.name || "Adsız ekip"}" ekibi ve üyeleri listeden çıkarılacak.`}
        action="delete"
        confirmText="Sil"
        onConfirm={() => {
          if (pendingRemove) removeTeam(pendingRemove.id);
          setPendingRemove(null);
        }}
      />
    </div>
  );
}
