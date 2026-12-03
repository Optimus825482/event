import Link from "next/link";
import { EmptyState } from "@/components/layout/empty-state";
import { Badge } from "@/components/ui/badge";
import { DATA_TABLE_CELL_LINK, DataTableToolbar, SimpleDataTable } from "@/components/ui/data-table";
import { ENTITY_ICONS, STATUS_ICONS } from "@/components/ui/icons";
import type { CustomerList } from "../queries";
import { GuestNoteDialog } from "./guest-note-dialog";
import { Pagination } from "./customer-list";
import { TagChips } from "./tag-chips";
import { VIP_SCORE_THRESHOLD } from "../vip";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { nameInitial } from "@/lib/initial";

const dateFormat = new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeZone: APP_TIME_ZONE });

type Props = { list: CustomerList; q: string | undefined; canAddNote: boolean };

/**
 * Misafir tablosu: avatar + ad (misafir sayfasına bağlantı), VIP/kara liste/gelmedi rozetleri, iletişim, etiketler,
 * "Son Katılım", rezervasyon sayısı, not sayısı ve "Yeni Not"; sayfalama tablo altlığında.
 */
export function GuestList({ list, q, canAddNote }: Props) {
  if (list.items.length === 0) {
    return <EmptyState title={q ? "Aramanızla eşleşen misafir bulunamadı." : "Henüz misafir yok."} />;
  }

  return (
    <SimpleDataTable
      label="Misafirler"
      toolbar={<DataTableToolbar title="Misafirler" icon={<ENTITY_ICONS.guest />} count={list.total} />}
      footer={<Pagination list={list} basePath="/guests" q={q} noun="misafir" />}
      minWidth={960}
      stickyFirst
      rows={list.items}
      rowKey="id"
      actionsLabel="Not"
      actions={canAddNote ? (c) => <GuestNoteDialog customerId={c.id} guestName={c.fullName} /> : undefined}
      columns={[
        {
          key: "guest",
          header: "Misafir",
          cell: (c) => {
            const isVip = c.vipScore >= VIP_SCORE_THRESHOLD || c.tags.some((t) => t.toLowerCase() === "vip");
            return (
              <div className="flex min-w-0 max-w-72 items-center gap-3">
                <span
                  className="flex size-9 shrink-0 items-center justify-center rounded-full bg-purple-600/30 text-sm font-bold text-purple-200"
                  aria-hidden
                >
                  {nameInitial(c.fullName)}
                </span>
                <div className="min-w-0 space-y-1">
                  <Link href={`/customers/${c.id}`} title={c.fullName} className={`${DATA_TABLE_CELL_LINK} block truncate`}>
                    {c.fullName}
                  </Link>
                  {isVip || c.isBlacklisted || c.noShowCount > 0 ? (
                    <div className="flex flex-wrap gap-1">
                      {isVip ? <Badge variant="warning">VIP</Badge> : null}
                      {c.isBlacklisted ? (
                        <Badge variant="destructive">
                          <STATUS_ICONS.locked aria-hidden />
                          Kara liste
                        </Badge>
                      ) : null}
                      {c.noShowCount > 0 ? <Badge variant="secondary">{c.noShowCount} gelmedi</Badge> : null}
                    </div>
                  ) : null}
                </div>
              </div>
            );
          },
        },
        {
          key: "contact",
          header: "İletişim",
          hideBelow: "md",
          cell: (c) => (
            <dl className="max-w-60 space-y-1 text-sm text-muted-foreground">
              <div className="flex items-center gap-2">
                <dt className="sr-only">Telefon</dt>
                <ENTITY_ICONS.phone className="size-3.5 shrink-0" aria-hidden />
                <dd className="truncate" title={c.phone ?? undefined}>{c.phone ?? "-"}</dd>
              </div>
              <div className="flex items-center gap-2">
                <dt className="sr-only">E-posta</dt>
                <ENTITY_ICONS.email className="size-3.5 shrink-0" aria-hidden />
                <dd className="truncate" title={c.email ?? undefined}>{c.email ?? "-"}</dd>
              </div>
            </dl>
          ),
        },
        { key: "tags", header: "Etiketler", hideBelow: "lg", cell: (c) => <TagChips tags={c.tags} className="max-w-56" /> },
        {
          key: "last",
          header: "Son Katılım",
          cell: (c) => <span className="whitespace-nowrap">{c.lastEventAt ? dateFormat.format(c.lastEventAt) : "-"}</span>,
        },
        { key: "reservations", header: "Rezervasyon", numeric: true, cell: (c) => c.reservationCount },
        { key: "notes", header: "Not", numeric: true, hideBelow: "md", cell: (c) => `${c.noteCount} not` },
      ]}
    />
  );
}
