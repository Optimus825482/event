"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { ActionButton } from "@/components/ui/actions";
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
import { groupUngroupedLocasAction } from "../actions";
import type { LocaStaffingView } from "../organization-service";
import { draftWriteBlock } from "../draft-guard";
import { useOrganization } from "./store";
import { LocaSupervisorCell } from "./loca-supervisor-cell";

/** Loca personel planı: her loca için grup, süpervizör ve atanan personel; grupsuz locaları tek tıkla gruplar. */
export function LocaStep({ rows, eventId, canEdit }: { rows: LocaStaffingView[]; eventId: string; canEdit: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const guard = draftWriteBlock(useOrganization((s) => s.dirty));
  const noteId = useId();
  const ungrouped = rows.filter((r) => r.groupId === null).length;

  const group = () => {
    if (guard.blocked) return;
    startTransition(async () => {
      setMessage(null);
      const res = await groupUngroupedLocasAction({ eventId });
      if (res.ok) {
        setMessage({ kind: "ok", text: `${res.data.created} loca grubu oluşturuldu.` });
        router.refresh();
      } else {
        setMessage({ kind: "error", text: res.message });
      }
    });
  };

  return (
    <div className="space-y-3">
      <DataTable
        label="Loca personeli"
        minWidth={640}
        stickyFirst
        toolbar={<DataTableToolbar title="Loca personeli" icon={<ENTITY_ICONS.table />} count={rows.length} />}
      >
        <DataTableHeader>
          <DataTableRow>
            <DataTableHead>Loca</DataTableHead>
            <DataTableHead>Kat</DataTableHead>
            <DataTableHead>Grup</DataTableHead>
            <DataTableHead>Şef</DataTableHead>
            <DataTableHead>Personel</DataTableHead>
          </DataTableRow>
        </DataTableHeader>
        <DataTableBody>
          {rows.length === 0 ? <DataTableEmpty colSpan={5} title="Bu etkinlikte loca masası yok." /> : null}
          {rows.map((row) => (
            <DataTableRow key={row.tableId}>
              <DataTableCell primary>{row.label}</DataTableCell>
              <DataTableCell>{row.floor}</DataTableCell>
              <DataTableCell>{row.groupName ?? "—"}</DataTableCell>
              <DataTableCell>
                <LocaSupervisorCell
                  groupId={row.groupId}
                  groupName={row.groupName}
                  savedName={row.supervisorStaffId ? (row.supervisorName ?? "Atanmış") : null}
                  canEdit={canEdit}
                />
              </DataTableCell>
              <DataTableCell>
                {row.staff.length === 0 ? (
                  <Badge variant="secondary">Personel yok</Badge>
                ) : (
                  row.staff.map((s) => (s.role ? `${s.fullName} (${s.role})` : s.fullName)).join(", ")
                )}
              </DataTableCell>
            </DataTableRow>
          ))}
        </DataTableBody>
      </DataTable>
      {canEdit && (
        <div className="mt-3 flex items-center gap-3">
          <ActionButton
            action="add"
            onClick={group}
            disabled={pending || ungrouped === 0 || guard.blocked}
            aria-describedby={guard.blocked ? noteId : undefined}
          >
            Grupsuz locaları gruplandır
          </ActionButton>
          {guard.note && <span id={noteId} role="note" className="text-sm text-amber-400">{guard.note}</span>}
          {message && (
            <span className={message.kind === "ok" ? "text-sm text-slate-400" : "text-sm text-red-400"}>
              {message.text}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
