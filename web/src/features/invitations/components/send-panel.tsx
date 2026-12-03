"use client";

import { useState } from "react";
import { ActionButton } from "@/components/ui/actions";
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
import { sendInvitationEmailAction, whatsappLinkAction } from "../actions";
import type { Recipient } from "../event-invitation";

type RowState = { ok: boolean; message: string; whatsapp?: string } | undefined;

const STATUS_LABELS: Record<string, string> = {
  pending: "Beklemede",
  confirmed: "Onaylı",
  checked_in: "Giriş yaptı",
};

export function SendPanel({ recipients, canSend }: { recipients: Recipient[]; canSend: boolean }) {
  const [rows, setRows] = useState<Record<string, RowState>>({});
  const [busy, setBusy] = useState<string | null>(null);

  function setRow(id: string, state: RowState) {
    setRows((current) => ({ ...current, [id]: state }));
  }

  async function email(id: string) {
    setBusy(id);
    const res = await sendInvitationEmailAction({ reservationId: id });
    setBusy(null);
    setRow(id, res.ok ? { ok: true, message: "E-posta gönderildi" } : { ok: false, message: res.message });
  }

  async function whatsapp(id: string) {
    setBusy(id);
    const res = await whatsappLinkAction({ reservationId: id });
    setBusy(null);
    if (!res.ok) return setRow(id, { ok: false, message: res.message });
    setRow(id, {
      ok: true,
      message: res.data.hasPhone ? "Bağlantı hazır" : "Telefon kayıtlı değil; WhatsApp'ta kişiyi kendiniz seçeceksiniz",
      whatsapp: res.data.url,
    });
  }

  return (
    <DataTable
      label="Davetiye alıcıları"
      toolbar={<DataTableToolbar title="Alıcılar" icon={<ENTITY_ICONS.invitation />} count={recipients.length} />}
      minWidth={680}
      stickyFirst
    >
      <DataTableHeader>
        <DataTableRow>
          <DataTableHead>Misafir</DataTableHead>
          <DataTableHead>Masa</DataTableHead>
          <DataTableHead hideBelow="md">Durum</DataTableHead>
          <DataTableActionsHead />
        </DataTableRow>
      </DataTableHeader>
      <DataTableBody>
        {recipients.length === 0 ? (
          <DataTableEmpty colSpan={4} icon={<ENTITY_ICONS.invitation />} title="Bu etkinlikte davetiye gönderilecek rezervasyon yok." />
        ) : (
          recipients.map((r) => {
            const state = rows[r.reservationId];
            const disabled = !canSend || busy === r.reservationId;
            return (
              <DataTableRow key={r.reservationId}>
                <DataTableCell primary>
                  <p className="truncate">{r.guestName}</p>
                  {state ? (
                    <p
                      role={state.ok ? "status" : "alert"}
                      className={state.ok ? "text-xs font-normal text-emerald-400" : "text-xs font-normal text-red-400"}
                    >
                      {state.message}
                    </p>
                  ) : null}
                </DataTableCell>
                <DataTableCell>{r.tableLabel}</DataTableCell>
                <DataTableCell hideBelow="md" muted>
                  {STATUS_LABELS[r.status] ?? r.status}
                </DataTableCell>
                <DataTableActions className="[&>div]:gap-2">
                  <ActionButton
                    action="send"
                    size="sm"
                    variant="neutral"
                    disabled={disabled || !r.hasEmail}
                    title={r.hasEmail ? undefined : "E-posta adresi kayıtlı değil"}
                    onClick={() => void email(r.reservationId)}
                  >
                    E-posta gönder
                  </ActionButton>
                  <ActionButton action="share" size="sm" disabled={disabled} onClick={() => void whatsapp(r.reservationId)}>
                    WhatsApp bağlantısı
                  </ActionButton>
                  {state?.whatsapp ? (
                    <a href={state.whatsapp} target="_blank" rel="noopener noreferrer" className="text-sm text-blue-400 underline-offset-4 hover:underline">
                      WhatsApp&apos;ta aç
                    </a>
                  ) : null}
                </DataTableActions>
              </DataTableRow>
            );
          })
        )}
      </DataTableBody>
    </DataTable>
  );
}
