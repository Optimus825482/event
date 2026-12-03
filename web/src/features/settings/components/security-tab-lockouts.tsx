"use client";

import { ActionIconButton } from "@/components/ui/actions";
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
import { STATUS_ICONS } from "@/components/ui/icons";
import { FormStatus } from "@/features/users/components/field";
import { clearLockoutAction } from "../security-actions";
import type { SecurityLockout } from "../security-queries";
import { formatDateTime } from "./format-date";
import { useSettingsSave } from "./use-settings-save";

export function SecurityLockouts({ lockouts, windowMinutes }: { lockouts: SecurityLockout[]; windowMinutes: number }) {
  const { pending, state, save } = useSettingsSave("Kilit kaldırıldı");

  return (
    <div className="space-y-3">
      {state && !state.ok ? <FormStatus state={state} /> : null}
      <DataTable
        label="Giriş kilitleri"
        toolbar={
          <DataTableToolbar
            title="Giriş kilitleri"
            icon={<STATUS_ICONS.locked />}
            count={lockouts.length}
            description={`Deneme sınırını aşmış hesaplar; kilit ${windowMinutes} dakika sonra kendiliğinden açılır`}
          />
        }
        minWidth={640}
        stickyFirst
      >
        <DataTableHeader>
          <DataTableRow>
            <DataTableHead>Kullanıcı adı</DataTableHead>
            <DataTableHead>Kapsam</DataTableHead>
            <DataTableHead numeric>Deneme</DataTableHead>
            <DataTableHead>Kilit bitişi</DataTableHead>
            <DataTableActionsHead label="İşlem" />
          </DataTableRow>
        </DataTableHeader>
        <DataTableBody>
          {lockouts.length === 0 ? (
            <DataTableEmpty colSpan={5} icon={<STATUS_ICONS.success />} title="Şu anda kilitli hesap yok." />
          ) : (
            lockouts.map((l) => (
              <DataTableRow key={`${l.username}|${l.ip}`}>
                <DataTableCell primary>{l.username}</DataTableCell>
                <DataTableCell>{l.scope === "all" ? "Tüm IP'ler" : l.ip}</DataTableCell>
                <DataTableCell numeric>{l.attempts}</DataTableCell>
                <DataTableCell className="whitespace-nowrap">{formatDateTime(l.expiresAt)}</DataTableCell>
                <DataTableActions>
                  <ActionIconButton
                    action="unlock"
                    label={`${l.username} kilidini kaldır`}
                    disabled={pending}
                    onClick={() => save(() => clearLockoutAction({ username: l.username, ip: l.ip }))}
                  />
                </DataTableActions>
              </DataTableRow>
            ))
          )}
        </DataTableBody>
      </DataTable>
    </div>
  );
}
