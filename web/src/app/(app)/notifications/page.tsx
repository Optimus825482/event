import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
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
import { ENTITY_ICONS, SECTION_ICONS } from "@/components/ui/icons";
import { tabLinkClass, TAB_BAR } from "@/components/ui/tab-styles";
import { cn } from "@/lib/utils";
import { db } from "@/db/client";
import { requirePolicyActor } from "@/features/auth/permissions";
import { can } from "@/features/auth/policy";
import { CreateNotificationForm } from "@/features/notifications/components/create-form";
import { MarkAllReadButton, MarkReadButton } from "@/features/notifications/components/read-buttons";
import { PRIORITY_STYLES } from "@/features/notifications/components/priority-style";
import { PRIORITY_LABELS, AUDIENCE_LABELS } from "@/features/notifications/labels";
import { listNotificationsSchema } from "@/features/notifications/schemas";
import { listNotifications } from "@/features/notifications/service";
import { APP_TIME_ZONE } from "@/lib/time-zone";

export const metadata: Metadata = { title: "Bildirimler | EventFlow" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

const dateFormat = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: APP_TIME_ZONE,
});

function href(page: number, unreadOnly: boolean): string {
  const params = new URLSearchParams();
  if (unreadOnly) params.set("unread", "1");
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/notifications?${query}` : "/notifications";
}

export default async function NotificationsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const unreadOnly = first(sp.unread) === "1";
  const parsed = listNotificationsSchema.safeParse({ page: first(sp.page), unreadOnly });
  const actor = await requirePolicyActor();
  const list = await listNotifications(db, actor, parsed.success ? parsed.data : { unreadOnly });
  const totalPages = Math.max(1, Math.ceil(list.total / list.pageSize));
  const canCreate = can(actor, "notifications", "create");

  const filter = (
    <nav aria-label="Bildirim süzgeci" className={cn(TAB_BAR, "inline-flex")}>
      <Link href={href(1, false)} aria-current={unreadOnly ? undefined : "page"} className={tabLinkClass(!unreadOnly)}>
        <SECTION_ICONS.list aria-hidden="true" />
        Tümü
      </Link>
      <Link href={href(1, true)} aria-current={unreadOnly ? "page" : undefined} className={tabLinkClass(unreadOnly)}>
        <ENTITY_ICONS.inbox aria-hidden="true" />
        Okunmamış
      </Link>
    </nav>
  );

  const footer =
    totalPages > 1 ? (
      <nav aria-label="Sayfalama" className="flex items-center justify-between text-sm text-slate-300">
        {list.page > 1 ? <Link href={href(list.page - 1, unreadOnly)} className="hover:text-white">Önceki</Link> : <span />}
        <span>
          Sayfa {list.page} / {totalPages}
        </span>
        {list.page < totalPages ? <Link href={href(list.page + 1, unreadOnly)} className="hover:text-white">Sonraki</Link> : <span />}
      </nav>
    ) : undefined;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        className="mb-0"
        title="Bildirimler"
        description={list.unreadCount > 0 ? `${list.unreadCount} okunmamış bildirim` : "Okunmamış bildirim yok"}
        icon={<ENTITY_ICONS.notification className="text-blue-400" />}
        actions={<MarkAllReadButton disabled={list.unreadCount === 0} />}
      />

      {canCreate ? <CreateNotificationForm /> : null}

      <DataTable
        label="Bildirimler"
        toolbar={
          <DataTableToolbar title="Bildirimler" icon={<ENTITY_ICONS.notification />} count={list.total}>
            {filter}
          </DataTableToolbar>
        }
        footer={footer}
        minWidth={760}
      >
        <DataTableHeader>
          <DataTableRow>
            <DataTableHead>Öncelik</DataTableHead>
            <DataTableHead>Bildirim</DataTableHead>
            <DataTableHead hideBelow="md">Hedef kitle</DataTableHead>
            <DataTableHead>Tarih</DataTableHead>
            <DataTableActionsHead />
          </DataTableRow>
        </DataTableHeader>
        <DataTableBody>
          {list.items.length === 0 ? (
            <DataTableEmpty
              colSpan={5}
              icon={<ENTITY_ICONS.notification />}
              title={unreadOnly ? "Okunmamış bildirim yok." : "Henüz bildirim yok."}
            />
          ) : (
            list.items.map((item) => {
              const style = PRIORITY_STYLES[item.priority];
              const Icon = style.icon;
              return (
                <DataTableRow key={item.id} current={!item.isRead}>
                  <DataTableCell>
                    <Badge variant={style.variant}>
                      <Icon aria-hidden="true" />
                      {PRIORITY_LABELS[item.priority]}
                    </Badge>
                  </DataTableCell>
                  <DataTableCell className="max-w-md whitespace-normal">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={item.isRead ? "font-medium text-slate-300" : "font-semibold text-white"}>{item.title}</span>
                        {item.isRead ? null : <Badge variant="default">Yeni</Badge>}
                      </div>
                      <p className="whitespace-pre-wrap text-sm text-slate-400">{item.message}</p>
                      {item.eventName ? <p className="text-xs text-slate-500">{item.eventName}</p> : null}
                      {item.actionUrl ? (
                        <Link href={item.actionUrl} className="text-sm text-blue-400 hover:underline">
                          Ayrıntıya git
                        </Link>
                      ) : null}
                    </div>
                  </DataTableCell>
                  <DataTableCell hideBelow="md" muted>
                    {AUDIENCE_LABELS[item.audience]}
                  </DataTableCell>
                  <DataTableCell muted className="whitespace-nowrap">
                    {dateFormat.format(item.createdAt)}
                  </DataTableCell>
                  <DataTableActions>{item.isRead ? null : <MarkReadButton id={item.id} title={item.title} />}</DataTableActions>
                </DataTableRow>
              );
            })
          )}
        </DataTableBody>
      </DataTable>
    </div>
  );
}
