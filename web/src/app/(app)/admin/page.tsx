import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { SummaryTile } from "@/components/layout/summary-tile";
import { ActionButton } from "@/components/ui/actions";
import { ENTITY_ICONS, STATUS_ICONS } from "@/components/ui/icons";
import { SURFACE, SURFACE_PADDING } from "@/components/ui/surface";
import { cn } from "@/lib/utils";
import { loadAdminDashboard } from "@/features/dashboard/queries";

export const metadata: Metadata = { title: "MERIT SİSTEM YÖNETİMİ | EventFlow" };

type AdminCardProps = {
  title: string;
  description: string;
  icon: ReactNode;
  iconBg: string;
  hover: string;
  children?: ReactNode;
  href: string;
  action: string;
};

function AdminCard({ title, description, icon, iconBg, hover, children, href, action }: AdminCardProps) {
  return (
    <section className={cn(SURFACE, SURFACE_PADDING.lg, "flex flex-col transition-colors duration-200 ease-out", hover)}>
      <h2 className="mb-4 flex items-center gap-3 text-lg font-semibold text-white">
        <span className={`flex h-10 w-10 items-center justify-center rounded-lg ${iconBg}`}>{icon}</span>
        {title}
      </h2>
      <p className="mb-4 text-sm text-slate-400">{description}</p>
      <div className="mb-4 flex-1 space-y-2">{children}</div>
      <ActionButton action="open" href={href} className="w-full">
        {action}
      </ActionButton>
    </section>
  );
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-slate-400">{label}</span>
      <span className="font-medium text-white">{value}</span>
    </div>
  );
}

function Status({ ok, children }: { ok: boolean; children: ReactNode }) {
  const Icon = ok ? STATUS_ICONS.success : STATUS_ICONS.pending;
  return (
    <div className="flex items-center gap-2 text-sm text-slate-300">
      <Icon aria-hidden="true" className={`h-4 w-4 ${ok ? "text-emerald-400" : "text-amber-400"}`} />
      {children}
    </div>
  );
}

export default async function AdminDashboardPage() {
  const data = await loadAdminDashboard();

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6">
      <PageHeader
        className="mb-0"
        title="Sistem yönetimi"
        description="Kullanıcılar, ayarlar ve tanımlar"
        icon={<ENTITY_ICONS.admin className="text-amber-400" />}
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryTile
          label="Toplam Kullanıcı"
          value={data.users.total}
          tone="blue"
          icon={<ENTITY_ICONS.team aria-hidden="true" className="size-5" />}
          hint={`${data.users.active} aktif · ${data.users.admins} admin`}
        />
        <SummaryTile
          label="Toplam Etkinlik"
          value={data.events.total}
          tone="purple"
          icon={<ENTITY_ICONS.event aria-hidden="true" className="size-5" />}
          hint={`${data.events.upcoming} yaklaşan etkinlik`}
        />
        <SummaryTile
          label="Toplam Rezervasyon"
          value={data.reservations.total}
          tone="emerald"
          icon={<ENTITY_ICONS.reservation aria-hidden="true" className="size-5" />}
          hint={`Bugün: ${data.reservations.today}`}
        />
        <SummaryTile
          label="Aktif Ekip"
          value={data.teams.active}
          tone="blue"
          icon={<ENTITY_ICONS.team aria-hidden="true" className="size-5" />}
          hint={`Toplam: ${data.teams.total}`}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        <AdminCard
          title="Kullanıcı Yönetimi"
          description="Kullanıcı hesaplarını yönetin, roller atayın ve erişim izinlerini düzenleyin."
          icon={<ENTITY_ICONS.user aria-hidden="true" className="size-5 text-blue-400" />}
          iconBg="bg-blue-600/20"
          hover="hover:border-blue-500/50"
          href="/admin/users"
          action="Kullanıcıları Yönet"
        >
          <Row label="Bu ay yeni kayıt" value={`+${data.users.newThisMonth}`} />
        </AdminCard>

        <AdminCard
          title="Sistem Ayarları"
          description="Genel sistem ayarları, e-posta yapılandırması ve entegrasyonlar."
          icon={<ENTITY_ICONS.settings aria-hidden="true" className="size-5 text-amber-400" />}
          iconBg="bg-amber-600/20"
          hover="hover:border-amber-500/50"
          href="/admin/settings"
          action="Ayarları Düzenle"
        >
          <Status ok={data.settings.smtpConfigured}>
            SMTP {data.settings.smtpConfigured ? "yapılandırıldı" : "yapılandırılmadı"}
          </Status>
          <Status ok={data.settings.emailNotifications}>
            E-posta bildirimleri {data.settings.emailNotifications ? "aktif" : "kapalı"}
          </Status>
        </AdminCard>

        <AdminCard
          title="Bildirimler"
          description="Sistem bildirimlerini görüntüle, takip et ve yönet."
          icon={<ENTITY_ICONS.notification aria-hidden="true" className="size-5 text-purple-400" />}
          iconBg="bg-purple-600/20"
          hover="hover:border-purple-500/50"
          href="/notifications"
          action="Bildirimleri Görüntüle"
        >
          <Row label="Bu ay etkinlik" value={data.events.thisMonth} />
          <Row label="Bugün oluşturulan" value={data.events.today} />
        </AdminCard>

        <AdminCard
          title="Organizasyon Yönetimi"
          description="Bölümler, unvanlar ve görev yerlerini yönetin. Departman ilişkilerini düzenleyin."
          icon={<ENTITY_ICONS.venue aria-hidden="true" className="size-5 text-emerald-400" />}
          iconBg="bg-emerald-600/20"
          hover="hover:border-emerald-500/50"
          href="/admin/definitions"
          action="Organizasyonu Yönet"
        >
          <Status ok>Bölümler &amp; Pozisyonlar</Status>
          <Status ok>Görev Yerleri</Status>
        </AdminCard>
      </div>
    </div>
  );
}
