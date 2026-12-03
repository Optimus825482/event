import { SectionHeading } from "@/components/layout/section-heading";
import { Badge } from "@/components/ui/badge";
import { SimpleDataTable } from "@/components/ui/data-table";
import { ENTITY_ICONS, SECTION_ICONS, STATUS_ICONS } from "@/components/ui/icons";
import { SURFACE, SURFACE_PADDING } from "@/components/ui/surface";
import { SALE_CATEGORY_LABELS, seatLabel } from "@/domain/seating";
import { DEMO_NOTICE } from "@/features/sales-api/contract";
import { cn, formatDate } from "@/lib/utils";
import { formatPnr } from "../pnr";
import type { OrderDetail } from "../queries";
import { formatMoney } from "../view-model";
import { DemoBadge, DemoNotice, OrderStatusBadge } from "./badges";
import { ResendButton } from "./resend-button";

const TICKET_STATUS = {
  held: { label: "Tutuluyor", variant: "warning", Icon: STATUS_ICONS.pending },
  issued: { label: "Kesildi", variant: "success", Icon: STATUS_ICONS.success },
  expired: { label: "Süresi doldu", variant: "outline", Icon: STATUS_ICONS.locked },
  open: { label: "Açık bilet", variant: "info", Icon: STATUS_ICONS.info },
  cancelled: { label: "İptal edildi", variant: "destructive", Icon: STATUS_ICONS.cancelled },
  transferred: { label: "Aktarıldı", variant: "secondary", Icon: STATUS_ICONS.completed },
} as const;

const OUTCOME_LABELS = { approved: "Onaylandı", declined: "Reddedildi", error: "Hata" } as const;

const cardClass = cn(SURFACE, SURFACE_PADDING.md, "min-w-0 space-y-3");

/** Sipariş ayrıntısı. Sunucu bileşenidir; QR görselleri sayfada üretilip `qrImages` ile gelir. */
export function OrderDetailView({
  detail,
  qrImages,
  canResend,
}: {
  detail: OrderDetail;
  qrImages: Record<string, string>;
  canResend: boolean;
}) {
  return (
    <div className="min-w-0 space-y-6">
      {detail.isDemo ? <DemoNotice text={DEMO_NOTICE} /> : null}

      <section aria-labelledby="order-summary-heading" className={cardClass}>
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="order-summary-heading" className="font-mono text-lg font-semibold">
            {detail.pnr ? formatPnr(detail.pnr) : "PNR yok"}
          </h2>
          <OrderStatusBadge status={detail.status} />
          {detail.isDemo ? <DemoBadge /> : null}
        </div>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <Field label="Alıcı" value={detail.buyerName ?? "—"} />
          <Field label="E-posta" value={detail.buyerEmail ?? "—"} />
          <Field label="Telefon" value={detail.buyerPhone ?? "—"} />
          <Field label="Tutar" value={formatMoney(detail.total, detail.currency)} />
          <Field label="Masalar" value={detail.tableLabels.join(", ") || "—"} />
          <Field label="Adet" value={String(detail.seatCount)} />
          <Field label="Oluşturulma" value={formatDate(detail.createdAt, "datetime")} />
          <Field label="Ödeme zamanı" value={detail.paidAt ? formatDate(detail.paidAt, "datetime") : "—"} />
          <Field label="E-bilet gönderimi" value={detail.eticketSentAt ? formatDate(detail.eticketSentAt, "datetime") : "Gönderilmedi"} />
        </dl>
        {canResend && detail.status === "paid" ? <ResendButton orderId={detail.orderId} /> : null}
      </section>

      <section aria-labelledby="order-attempts-heading" className={cardClass}>
        <SectionHeading id="order-attempts-heading" title="Ödeme denemeleri" icon={<ENTITY_ICONS.payment />} />
        {detail.attempts.length === 0 ? (
          <p className="text-sm text-muted-foreground">Henüz ödeme denemesi yok.</p>
        ) : (
          <SimpleDataTable
            label="Ödeme denemeleri"
            minWidth={560}
            embedded
            rows={detail.attempts.map((attempt, index) => ({ ...attempt, index }))}
            rowKey="index"
            columns={[
              {
                key: "outcome",
                header: "Sonuç",
                cell: (a) => (
                  <Badge variant={a.outcome === "approved" ? "success" : a.outcome === "declined" ? "warning" : "destructive"}>
                    {OUTCOME_LABELS[a.outcome]}
                  </Badge>
                ),
              },
              { key: "provider", header: "Sağlayıcı", cell: (a) => `${a.provider}${a.isDemo ? " (demo)" : ""}` },
              { key: "amount", header: "Tutar", numeric: true, cell: (a) => formatMoney(a.amount, detail.currency) },
              { key: "at", header: "Zaman", cell: (a) => formatDate(a.at, "datetime") },
            ]}
          />
        )}
      </section>

      <section aria-labelledby="order-tickets-heading" className="space-y-3">
        <SectionHeading id="order-tickets-heading" title="Biletler" icon={<SECTION_ICONS.openTickets />} />
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {detail.tickets.map((ticket) => {
            const status = TICKET_STATUS[ticket.status];
            const qr = qrImages[ticket.ticketId];
            const label = seatLabel(ticket.tableLabel, ticket.seatNo);
            return (
              <li key={ticket.ticketId} className={cn(cardClass, "flex flex-col items-center text-center")}>
                <div className="flex w-full flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold">{label}</p>
                  <Badge variant={status.variant}>
                    <status.Icon aria-hidden />
                    {status.label}
                  </Badge>
                </div>
                <p className="w-full text-left text-sm text-muted-foreground">
                  {SALE_CATEGORY_LABELS[ticket.category]} · {formatMoney(ticket.unitPrice, detail.currency)}
                </p>
                {ticket.status === "issued" && qr ? (
                  // QR bir data URL'dir; yan etkisiz, sabit boyutlu görsel.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={qr} alt={`${label} bilet QR kodu`} width={168} height={168} className="rounded-md bg-white p-1" />
                ) : null}
                {ticket.checkedInAt ? (
                  <p className="w-full text-left text-sm text-emerald-400">Giriş yapıldı: {formatDate(ticket.checkedInAt, "datetime")}</p>
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="break-words font-medium">{value}</dd>
    </div>
  );
}
