import type { Metadata } from "next";
import QRCode from "qrcode";
import { PageHeader } from "@/components/layout/page-header";
import { SectionHeading } from "@/components/layout/section-heading";
import { ActionButton } from "@/components/ui/actions";
import { ENTITY_ICONS, SECTION_ICONS } from "@/components/ui/icons";
import { SURFACE, SURFACE_PADDING } from "@/components/ui/surface";
import { cn } from "@/lib/utils";
import { PageContainer } from "@/components/ui/PageContainer";
import { env } from "@/env";
import { EntryQrCard } from "@/features/sales-site/components/entry-qr-card";
import { SiteContentForm } from "@/features/sales-site/components/site-content-form";
import { SiteImageField } from "@/features/sales-site/components/site-image-field";
import { SitePreview } from "@/features/sales-site/components/site-preview";
import { SiteTabs } from "@/features/sales-site/components/site-tabs";
import { siteStateLabel } from "@/features/sales-site/labels";
import { loadSiteContent, parseSiteTab } from "@/features/sales-site/loaders";
import { OrdersLive } from "@/features/ticketing/components/orders-table";
import { loadOrdersOverview } from "@/features/ticketing/loaders";

export const metadata: Metadata = { title: "Satış Sitesi Etkinlik | EventFlow" };

export default async function SalesSiteEventPage({
  params,
  searchParams,
}: {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ eventId }, query] = await Promise.all([params, searchParams]);
  const { view, canEdit, canSeeOrders } = await loadSiteContent(eventId);
  const tab = parseSiteTab(query.tab, canSeeOrders);
  const appUrl = env.BETTER_AUTH_URL.replace(/\/+$/, "");
  const findTableUrl = appUrl ? `${appUrl}/masam` : null;
  const findTableQr = tab === "bilet" && findTableUrl ? await QRCode.toDataURL(findTableUrl, { width: 280, margin: 1 }) : null;

  return (
    <PageContainer>
      <div className="space-y-6">
        <div>
          <ActionButton action="back" href="/sales-site" className="mb-4">
            Satış Sitesi
          </ActionButton>
          <PageHeader
            title={view.eventName}
            icon={<ENTITY_ICONS.salesSite className="text-purple-400" />}
            description={siteStateLabel(view.siteState)}
            className="mb-0"
            actions={
              canEdit ? (
                <ActionButton action="open" size="sm" href={`/events/${eventId}/visual-studio?kind=cover`}>
                  Görsel Stüdyo
                </ActionButton>
              ) : undefined
            }
          />
        </div>

        <SiteTabs eventId={eventId} active={tab} canSeeOrders={canSeeOrders} />

        {tab === "siparisler" ? (
          <OrdersLive initial={await loadOrdersOverview(eventId)} />
        ) : tab === "bilet" ? (
          <div className="space-y-6">
            {findTableQr && findTableUrl ? <EntryQrCard qrSrc={findTableQr} url={findTableUrl} /> : null}
            <section className={cn(SURFACE, SURFACE_PADDING.md, "space-y-3")}>
              <SectionHeading as="h2" title="Bilet/PNR araması" icon={<SECTION_ICONS.eTicket />} />
              <p className="text-sm text-muted-foreground">
                Misafir, e-bilet e-postasındaki PNR koduyla biletini ve masasını görür. Sipariş kaydını PNR veya alıcı
                adıyla sipariş listesinde arayabilirsiniz.
              </p>
              {canSeeOrders ? (
                <ActionButton action="search" size="sm" href={`/events/${eventId}/orders`}>
                  Siparişlerde PNR ara
                </ActionButton>
              ) : null}
            </section>
          </div>
        ) : (
          <div className="space-y-6">
            <SitePreview view={view} />
            <div className="grid gap-4 md:grid-cols-3">
              <SiteImageField eventId={eventId} slot="cover" path={view.coverImage} canEdit={canEdit} />
              <SiteImageField eventId={eventId} slot="hero" path={view.heroImage} canEdit={canEdit} />
              {view.artist !== null ? (
                <SiteImageField eventId={eventId} slot="artist" path={view.artist.image} canEdit={canEdit} />
              ) : (
                <div className={cn(SURFACE, SURFACE_PADDING.md, "flex items-center text-sm text-muted-foreground")}>
                  Bu etkinlik bir sanatçı kaydına bağlı değil; sitede hero görseli kullanılır.
                </div>
              )}
            </div>
            <SiteContentForm view={view} canEdit={canEdit} />
          </div>
        )}
      </div>
    </PageContainer>
  );
}
