import { Crown, TicketCheck } from "lucide-react";
import { ENTITY_ICONS, STATUS_ICONS } from "@/components/ui/icons";
import { StatCard } from "@/components/layout/stat-card";
import type { CustomerStats } from "../queries";

/** CRM ve VIP analizi başlığı (eski müşteri sayfası): toplam, VIP, kara liste, katılım. */
export function CustomerStatsHeader({ stats }: { stats: CustomerStats }) {
  return (
    <section aria-label="Misafir istatistikleri" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <StatCard tone="purple" icon={<ENTITY_ICONS.team className="size-5" />} value={stats.total} label="Toplam Misafir" />
      <StatCard tone="amber" icon={<Crown className="size-5" />} value={stats.vip} label="VIP Misafir" />
      <StatCard tone="red" icon={<STATUS_ICONS.cancelled className="size-5" />} value={stats.blacklisted} label="Kara Liste" />
      <StatCard tone="emerald" icon={<TicketCheck className="size-5" />} value={stats.attended} label="Toplam Katılım" />
    </section>
  );
}
