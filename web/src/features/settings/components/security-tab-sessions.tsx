"use client";

import { useState } from "react";
import { ActionButton, ActionIconButton } from "@/components/ui/actions";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DataTable,
  DataTableActions,
  DataTableActionsHead,
  DataTableBody,
  DataTableCell,
  DataTableEmpty,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
  DataTableToolbar,
} from "@/components/ui/data-table";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { FormStatus } from "@/features/users/components/field";
import { revokeOtherSessionsAction, revokeSessionAction } from "../security-actions";
import type { SecuritySession } from "../security-queries";
import { formatDateTime } from "./format-date";
import { useSettingsSave } from "./use-settings-save";

export function SecuritySessions({ sessions }: { sessions: SecuritySession[] }) {
  const single = useSettingsSave("Oturum kapatıldı");
  const bulk = useSettingsSave("Diğer oturumlar kapatıldı");
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false);
  const [sessionToRevoke, setSessionToRevoke] = useState<SecuritySession | null>(null);
  const pending = single.pending || bulk.pending;
  const hasOthers = sessions.some((s) => !s.isCurrent);

  return (
    <div className="space-y-3">
      {single.state && !single.state.ok ? <FormStatus state={single.state} /> : null}
      {bulk.state && !bulk.state.ok ? <FormStatus state={bulk.state} /> : null}
      <DataTable
        label="Etkin oturumlar"
        toolbar={
          <DataTableToolbar title="Etkin oturumlar" icon={<ENTITY_ICONS.user />} count={sessions.length}>
            <ActionButton
              action="remove"
              size="sm"
              disabled={pending || !hasOthers}
              onClick={() => setBulkConfirmOpen(true)}
            >
              Tüm diğer oturumları kapat
            </ActionButton>
          </DataTableToolbar>
        }
        minWidth={820}
        stickyFirst
      >
        <DataTableHeader>
          <DataTableRow>
            <DataTableHead>Kullanıcı</DataTableHead>
            <DataTableHead>Başlangıç</DataTableHead>
            <DataTableHead>Bitiş</DataTableHead>
            <DataTableHead hideBelow="md">IP</DataTableHead>
            <DataTableHead hideBelow="md">Tarayıcı</DataTableHead>
            <DataTableActionsHead label="İşlem" />
          </DataTableRow>
        </DataTableHeader>
        <DataTableBody>
          {sessions.length === 0 ? (
            <DataTableEmpty colSpan={6} title="Etkin oturum yok" />
          ) : (
            sessions.map((s) => (
              <DataTableRow key={s.id}>
                <DataTableCell primary>
                  <span>{s.userName}</span>
                  <span className="ml-2 text-xs font-normal text-slate-400">@{s.username}</span>
                  {s.isCurrent ? (
                    <Badge variant="warning" className="ml-2">
                      bu oturum
                    </Badge>
                  ) : null}
                </DataTableCell>
                <DataTableCell className="whitespace-nowrap">{formatDateTime(s.createdAt)}</DataTableCell>
                <DataTableCell className="whitespace-nowrap">{formatDateTime(s.expiresAt)}</DataTableCell>
                <DataTableCell hideBelow="md">{s.ipAddress ?? "—"}</DataTableCell>
                <DataTableCell hideBelow="md" className="max-w-56 truncate" title={s.userAgent ?? undefined}>
                  {s.userAgent ?? "—"}
                </DataTableCell>
                <DataTableActions>
                  {s.isCurrent ? null : (
                    <ActionIconButton
                      action="remove"
                      label={`${s.username} oturumunu kapat`}
                      disabled={pending}
                      onClick={() => setSessionToRevoke(s)}
                    />
                  )}
                </DataTableActions>
              </DataTableRow>
            ))
          )}
        </DataTableBody>
      </DataTable>
      <ConfirmDialog
        open={sessionToRevoke !== null}
        onOpenChange={(open) => {
          if (!open) setSessionToRevoke(null);
        }}
        title="Oturum kapatılsın mı?"
        description={
          sessionToRevoke
            ? `${sessionToRevoke.userName} (@${sessionToRevoke.username}) oturumu kapatılacak; yeniden giriş yapması gerekir.`
            : ""
        }
        action="remove"
        confirmText="Oturumu kapat"
        variant="destructive"
        loading={single.pending}
        onConfirm={() => {
          const target = sessionToRevoke;
          if (!target) return;
          single.save(
            () => revokeSessionAction({ sessionId: target.id }),
            () => setSessionToRevoke(null),
          );
        }}
      />
      <ConfirmDialog
        open={bulkConfirmOpen}
        onOpenChange={setBulkConfirmOpen}
        title="Diğer oturumlar kapatılsın mı?"
        description="Bu oturum dışındaki tüm kullanıcıların oturumları kapanır; yeniden giriş yapmaları gerekir."
        action="remove"
        confirmText="Hepsini kapat"
        variant="destructive"
        loading={bulk.pending}
        onConfirm={() => bulk.save(() => revokeOtherSessionsAction({}), () => setBulkConfirmOpen(false))}
      />
    </div>
  );
}
