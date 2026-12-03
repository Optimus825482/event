import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { SectionHeading } from "@/components/layout/section-heading";
import { StatCard } from "@/components/layout/stat-card";
import { SummaryTile } from "@/components/layout/summary-tile";
import { ACTION_KEYS, ACTIONS, ActionButton, ActionIconButton } from "@/components/ui/actions";
import { Badge } from "@/components/ui/badge";
import { Button, type ButtonVariant } from "@/components/ui/button";
import { ACTION_ICONS, ENTITY_ICONS, ICON_CATALOG, NAV_ICONS, SECTION_ICONS, STATUS_ICONS, type LucideIcon } from "@/components/ui/icons";
import {
  SURFACE,
  SURFACE_INSET,
  SURFACE_INTERACTIVE,
  SURFACE_OVERLAY,
  SURFACE_PADDING,
  SURFACE_RAISED,
  SURFACE_TOOLBAR,
} from "@/components/ui/surface";
import { TAB_RADIX_TONE } from "@/components/ui/tab-styles";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { requirePolicyActor } from "@/features/auth/permissions";
import { SectionTabs } from "@/features/staffing/components/section-tabs";
import { cn } from "@/lib/utils";
import { EmbeddedTableDemo, EmptyAndDenseDemo, SalesTableDemo, WideTableDemo } from "./demo-tables";

export const metadata: Metadata = { title: "Arayüz Arşivi | EventFlow" };

type RoleKey = keyof typeof ACTIONS;

/** Düğme hiyerarşisi: her renk bir işlev. Sıra kayıt defteriyle aynı. */
const BUTTON_ROLES: { variant: ButtonVariant; color: string; swatch: string; title: string; meaning: string; actions: RoleKey[] }[] = [
  { variant: "default", color: "Mavi", swatch: "bg-action-primary", title: "Ana eylem", meaning: "Sayfanın asıl işi: kaydeder, gönderir, yayınlar. Bir ekranda bir tane.", actions: ["save", "update", "send", "publish"] },
  { variant: "success", color: "Yeşil", swatch: "bg-action-success", title: "Oluştur / onayla", meaning: "Yeni kayıt doğurur ya da bekleyeni onaylar.", actions: ["create", "add", "approve"] },
  { variant: "destructive", color: "Kırmızı", swatch: "bg-action-danger", title: "Yıkıcı", meaning: "Siler, kaldırır, reddeder. Her zaman onay diyaloğu ister.", actions: ["delete", "remove", "reject"] },
  { variant: "warning", color: "Amber", swatch: "bg-action-warning", title: "Riskli, geri alınabilir", meaning: "Görünürlüğü değiştirir (arşivler); sonra geri alınabilir.", actions: ["archive"] },
  { variant: "info", color: "Gök mavisi", swatch: "bg-action-info", title: "Bak / aç", meaning: "Kaydı değiştirmeden açar, ayrıntısını gösterir.", actions: ["view", "open"] },
  { variant: "accent", color: "Mor", swatch: "bg-action-accent", title: "Düzenle", meaning: "Düzenlemeye geçirir. Satırda İncele'den bir bakışta ayrılır.", actions: ["edit"] },
  { variant: "neutral", color: "Çelik gri", swatch: "bg-action-neutral", title: "Araç", meaning: "Arar, süzer, dışarı alır, yazdırır, paylaşır. Kaydı değiştirmez; anlamca nötr.", actions: ["search", "filter", "download", "export", "print", "share", "copy", "upload", "refresh"] },
  { variant: "subtle", color: "Koyu gri", swatch: "bg-action-subtle", title: "Geri çekilen", meaning: "Vazgeçer, kapatır, temizler. Sakin ama yine dolu bir düğme.", actions: ["cancel", "close", "back", "clear", "undo"] },
];

/** Metin düğmesi + aynı eylemin simge düğmesi yan yana. */
function ActionPair({ action }: { action: RoleKey }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <ActionButton action={action} size="sm" />
      <ActionIconButton action={action} label={ACTIONS[action].label} />
    </span>
  );
}

function Block({ id, title, icon, description, children }: { id: string; title: string; icon: LucideIcon; description?: string; children: ReactNode }) {
  const Icon = icon;
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-28 space-y-4">
      <SectionHeading id={`${id}-h`} title={title} icon={<Icon />} description={description} />
      {children}
    </section>
  );
}

function Code({ children }: { children: ReactNode }) {
  return <code className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[11px] text-slate-300">{children}</code>;
}

function IconTile({ icon: Icon, label, name }: { icon: LucideIcon; label: string; name: string }) {
  return (
    <li className={cn(SURFACE_INSET, "flex min-w-0 items-center gap-3 px-3 py-2.5")}>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-slate-200 shadow-surface">
        <Icon aria-hidden="true" className="size-4" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm text-foreground">{label}</span>
        <span className="block truncate font-mono text-[11px] text-muted-foreground">{name}</span>
      </span>
    </li>
  );
}

export default async function UiKitPage() {
  const actor = await requirePolicyActor();
  if (actor.role !== "admin") notFound();

  const PaletteIcon = NAV_ICONS.palette;
  const tabsBase = "/admin/ui-kit";

  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-12 pb-16">
      <PageHeader
        title="Arayüz Arşivi"
        description="Yüzeyler, düğme hiyerarşisi, eylemler, simge arşivi, rozetler, sekmeler ve tablo listesi — uygulamanın tek kaynağı."
        icon={<PaletteIcon className="text-amber-400" />}
        back={{ href: "/admin", label: "Yönetim Paneli" }}
      />

      <nav aria-label="Arşiv bölümleri" className="-mt-6 flex flex-wrap gap-2 text-sm">
        {[
          ["yuzeyler", "Yüzeyler"],
          ["dugmeler", "Düğmeler"],
          ["eylemler", "Eylemler"],
          ["simgeler", "Simgeler"],
          ["rozetler", "Rozetler"],
          ["sekmeler", "Sekmeler"],
          ["tablolar", "Tablolar"],
          ["bilesenler", "Başlık ve kartlar"],
        ].map(([id, label]) => (
          <a key={id} href={`#${id}`} className="rounded-full border border-border bg-card px-3 py-1 text-slate-300 shadow-surface hover:text-white">
            {label}
          </a>
        ))}
      </nav>

      <Block id="yuzeyler" title="Yüzeyler ve yükselti" icon={SECTION_ICONS.cards} description="Sayfa zemini slate-950; paneller kartın rengi ve gölge ölçeğiyle zeminden ayrılır.">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className={cn(SURFACE, SURFACE_PADDING.md)}>
            <p className="font-medium">SURFACE</p>
            <p className="mt-1 text-sm text-muted-foreground">Duran panel · <Code>shadow-surface</Code></p>
            <div className={cn(SURFACE_INSET, SURFACE_PADDING.sm, "mt-4 text-sm text-muted-foreground")}>
              SURFACE_INSET · iç kuyu, gölgesiz
            </div>
          </div>
          <div className={cn(SURFACE_RAISED, SURFACE_PADDING.md)}>
            <p className="font-medium">SURFACE_RAISED</p>
            <p className="mt-1 text-sm text-muted-foreground">Öne çıkan kart · <Code>shadow-raised</Code></p>
          </div>
          <Link href="#yuzeyler" className={cn(SURFACE_INTERACTIVE, SURFACE_PADDING.md, "block")}>
            <p className="font-medium">SURFACE_INTERACTIVE</p>
            <p className="mt-1 text-sm text-muted-foreground">Üzerine gelin, basın, Tab ile odaklayın.</p>
          </Link>
          <div className={cn(SURFACE_OVERLAY, SURFACE_PADDING.md)}>
            <p className="font-medium">SURFACE_OVERLAY</p>
            <p className="mt-1 text-sm text-muted-foreground">Diyalog, menü · <Code>shadow-overlay</Code></p>
          </div>
        </div>
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-slate-300">Araç grubu · <Code>SURFACE_TOOLBAR</Code></h3>
          <div className="flex flex-wrap items-center gap-3">
            <div className={SURFACE_TOOLBAR} role="group" aria-label="Yakınlaştırma örneği">
              <ActionIconButton action="zoomOut" label="Uzaklaştır" />
              <span className="w-12 text-center text-xs tabular-nums text-muted-foreground">100%</span>
              <ActionIconButton action="zoomIn" label="Yakınlaştır" />
              <ActionIconButton action="fit" label="Sığdır" />
            </div>
            <div className={SURFACE_TOOLBAR} role="group" aria-label="Katman örneği">
              <ActionIconButton action="moveUp" label="Öne getir" />
              <ActionIconButton action="moveDown" label="Arkaya gönder" />
              <ActionIconButton action="delete" label="Katmanı sil" />
            </div>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-700 bg-slate-800/50 p-4">
            <p className="font-medium">Eski tarif: <Code>border-slate-700 bg-slate-800/50</Code></p>
            <p className="mt-1 text-sm text-muted-foreground">Yeni zeminde de ayrışır; yayılımda SURFACE&apos;e dönüşür.</p>
          </div>
          <div className="rounded-xl border border-slate-700/70 bg-slate-900/60 p-4">
            <p className="font-medium">Eski tarif: <Code>border-slate-700/70 bg-slate-900/60</Code></p>
            <p className="mt-1 text-sm text-muted-foreground">Gölgesiz ve daha koyu; yayılımda SURFACE&apos;e dönüşür.</p>
          </div>
        </div>
      </Block>

      <Block
        id="dugmeler"
        title="Düğme hiyerarşisi"
        icon={ACTION_ICONS.save}
        description="Renk, düğmenin işlevini söyler. Her düğme — metinli ya da yalnızca simge — kendi dolu rengiyle zeminden ve karttan ayrılır."
      >
        <div className={cn(SURFACE, "divide-y divide-border")}>
          {BUTTON_ROLES.map((role) => (
            <div key={role.variant} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
              <div className="lg:w-80 lg:shrink-0">
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  <span aria-hidden="true" className={cn("size-3.5 rounded-[4px] border border-white/20 shadow-control", role.swatch)} />
                  {role.color} — {role.title} <Code>{role.variant}</Code>
                </p>
                <p className="mt-1 text-sm text-muted-foreground">{role.meaning}</p>
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-2">
                {role.actions.map((action) => (
                  <ActionPair key={action} action={action} />
                ))}
                <span className="inline-flex items-center gap-1.5">
                  <ActionButton action={role.actions[0]!} size="sm" disabled>
                    Pasif
                  </ActionButton>
                  <ActionIconButton action={role.actions[0]!} label="Pasif" disabled />
                </span>
              </div>
            </div>
          ))}
          <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
            <div className="lg:w-80 lg:shrink-0">
              <p className="font-medium">
                Eski adlar <Code>outline · secondary · ghost · link</Code>
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Geriye uyum: <Code>outline</Code> ve <Code>secondary</Code> çelik gri araç, <Code>ghost</Code> koyu gri geri çekilen dolguyu çizer. Yalnızca{" "}
                <Code>link</Code> yüzeysizdir.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm">Outline</Button>
              <Button variant="secondary" size="sm">Secondary</Button>
              <Button variant="ghost" size="sm">Ghost</Button>
              <Button variant="ghost" size="icon-sm" aria-label="Ghost simge"><ACTION_ICONS.close aria-hidden="true" /></Button>
              <Button variant="link" size="sm">Tümünü gör</Button>
            </div>
          </div>
          <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
            <div className="lg:w-80 lg:shrink-0">
              <p className="font-medium">
                Boyutlar <Code>sm · default · lg · icon-sm · icon · icon-lg</Code>
              </p>
              <p className="mt-1 text-sm text-muted-foreground">Dar ekranda en az 44px.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <ActionButton action="save" size="sm" />
              <ActionButton action="save" />
              <ActionButton action="save" size="lg" />
              <ActionButton action="refresh" size="icon-sm" iconOnly />
              <ActionButton action="refresh" iconOnly />
              <ActionButton action="refresh" size="icon-lg" iconOnly />
            </div>
          </div>
        </div>
      </Block>

      <Block
        id="eylemler"
        title="Eylem kayıt defteri"
        icon={ACTION_ICONS.edit}
        description="Her eylemin tek etiketi, simgesi ve rengi; metin düğmesi ve ipuçlu simge düğmesi yan yana, kartta ve sayfa zemininde."
      >
        <div className="grid gap-6 xl:grid-cols-2">
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-300">Kart üzerinde (slate-900)</h3>
            <ActionRegistryList className={cn(SURFACE, "overflow-hidden")} />
          </div>
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-300">Sayfa zemininde (slate-950)</h3>
            <ActionRegistryList />
          </div>
        </div>

        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-slate-300">Tablo satırı: İncele · Düzenle · İndir · Sil</h3>
          <RowActionsDemo />
        </div>

        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-slate-300">Bağlamlar: iç kuyu, uyarı kutuları, diyalog</h3>
          <ButtonContexts />
        </div>
      </Block>

      <Block id="simgeler" title="Simge arşivi" icon={ENTITY_ICONS.poster} description="Yalnızca lucide, çizgi 2. Düğme/sekme/tablo 16px, sayfa başlığı 20px. Her kavramın tek simgesi.">
        {[{ key: "action", title: "Eylemler", entries: ACTION_KEYS.map((key) => ({ key, label: ACTIONS[key].label, icon: ACTIONS[key].icon })) }, ...ICON_CATALOG].map(
          (group) => (
            <div key={group.key} className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-300">
                {group.title} <span className="font-normal text-muted-foreground">· {group.entries.length}</span>
              </h3>
              <ul className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
                {group.entries.map((entry) => (
                  <IconTile key={entry.key} icon={entry.icon} label={entry.label} name={entry.key} />
                ))}
              </ul>
            </div>
          ),
        )}
      </Block>

      <Block id="rozetler" title="Rozetler" icon={STATUS_ICONS.info} description="Durum rozetleri yumuşak tonludur; simge durumla aynı kavramdandır.">
        <div className={cn(SURFACE, SURFACE_PADDING.md, "flex flex-wrap gap-2")}>
          <Badge>Varsayılan</Badge>
          <Badge variant="secondary">12 kayıt</Badge>
          <Badge variant="success"><STATUS_ICONS.published aria-hidden="true" />Yayında</Badge>
          <Badge variant="success"><STATUS_ICONS.completed aria-hidden="true" />Tamamlandı</Badge>
          <Badge variant="warning"><STATUS_ICONS.pending aria-hidden="true" />Bekliyor</Badge>
          <Badge variant="info"><STATUS_ICONS.draft aria-hidden="true" />Taslak</Badge>
          <Badge variant="info"><STATUS_ICONS.live aria-hidden="true" />Canlı</Badge>
          <Badge variant="destructive"><STATUS_ICONS.cancelled aria-hidden="true" />İptal</Badge>
          <Badge variant="outline"><STATUS_ICONS.locked aria-hidden="true" />Kilitli</Badge>
        </div>
      </Block>

      <Block id="sekmeler" title="Sekmeler" icon={SECTION_ICONS.list} description="Modül renkleri: mavi Entertainment, camgöbeği F&B, amber ayarlar. Sekme simgeleri SECTION_ICONS'tan.">
        <div className="space-y-3">
          <SectionTabs
            label="Mavi sekme örneği"
            tone="blue"
            className="mb-0 w-fit"
            tabs={[
              { href: `${tabsBase}#sekmeler`, label: "Genel", active: true, icon: <SECTION_ICONS.overview /> },
              { href: `${tabsBase}?t=grafik#sekmeler`, label: "Grafikler", active: false, icon: <SECTION_ICONS.charts /> },
              { href: `${tabsBase}?t=fiyat#sekmeler`, label: "Fiyatlandırma", active: false, icon: <SECTION_ICONS.pricing /> },
              { href: `${tabsBase}?t=gg#sekmeler`, label: "Gelir-gider", active: false, icon: <SECTION_ICONS.incomeExpense /> },
            ]}
          />
          <SectionTabs
            label="Camgöbeği sekme örneği"
            tone="cyan"
            className="mb-0 w-fit"
            tabs={[
              { href: `${tabsBase}?t=sablon#sekmeler`, label: "Şablonlar", active: false, icon: <SECTION_ICONS.templates /> },
              { href: `${tabsBase}?t=ekip#sekmeler`, label: "Ekip", active: true, icon: <SECTION_ICONS.team /> },
              { href: `${tabsBase}?t=etkinlik#sekmeler`, label: "Etkinlikler", active: false, icon: <SECTION_ICONS.events /> },
              { href: `${tabsBase}?t=deger#sekmeler`, label: "Değerlendirmeler", active: false, icon: <SECTION_ICONS.reviews /> },
            ]}
          />
          <SectionTabs
            label="Amber sekme örneği"
            tone="amber"
            className="mb-0 w-fit"
            tabs={[
              { href: `${tabsBase}?t=ayar#sekmeler`, label: "Ayarlar", active: true, icon: <SECTION_ICONS.settings /> },
              { href: `${tabsBase}?t=tanim#sekmeler`, label: "Tanımlamalar", active: false, icon: <ENTITY_ICONS.definition /> },
            ]}
          />
          <Tabs defaultValue="list">
            <TabsList aria-label="Radix sekme örneği">
              <TabsTrigger value="list"><SECTION_ICONS.list />Liste</TabsTrigger>
              <TabsTrigger value="cards"><SECTION_ICONS.cards />Kart</TabsTrigger>
              <TabsTrigger value="customers" className={TAB_RADIX_TONE.cyan}><SECTION_ICONS.customers />Müşteriler (cyan)</TabsTrigger>
              <TabsTrigger value="open" disabled><SECTION_ICONS.openTickets />Açık biletler</TabsTrigger>
            </TabsList>
            <TabsContent value="list" className="text-sm text-muted-foreground">Radix <Code>TabsTrigger</Code> içine simge + metin.</TabsContent>
            <TabsContent value="cards" className="text-sm text-muted-foreground">Kart görünümü içeriği.</TabsContent>
            <TabsContent value="customers" className="text-sm text-muted-foreground"><Code>TAB_RADIX_TONE.cyan</Code></TabsContent>
          </Tabs>
        </div>
      </Block>

      <Block id="tablolar" title="Tablo listesi" icon={SECTION_ICONS.list} description="Her kayıt listesi DataTable ile çizilir. Dar ekranda panel içinde yatay kayar, ilk sütun sabit kalır.">
        <SalesTableDemo />
        <WideTableDemo />
        <EmbeddedTableDemo />
        <EmptyAndDenseDemo />
      </Block>

      <Block id="bilesenler" title="Başlıklar, KPI kartları, boş durum" icon={ENTITY_ICONS.dashboard}>
        <div className={cn(SURFACE, SURFACE_PADDING.lg, "space-y-4")}>
          <SectionHeading
            title="Bölüm başlığı (SectionHeading)"
            icon={<ENTITY_ICONS.ticket className="text-blue-400" />}
            description="h2 + simge + açıklama + eylemler"
            actions={
              <>
                <ActionButton action="export" size="sm" />
                <ActionButton action="add" size="sm" />
              </>
            }
          />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Satılan bilet" value="1.248" tone="blue" icon={<ENTITY_ICONS.ticket className="size-5" />} />
            <StatCard label="Gelir" value="₺412.500" tone="emerald" icon={<ENTITY_ICONS.revenue className="size-5" />} />
            <SummaryTile label="Rezervasyon" value="86" tone="purple" icon={<ENTITY_ICONS.reservation className="size-5" />} hint="12 bekliyor" />
            <SummaryTile label="Misafir" value="342" tone="cyan" icon={<ENTITY_ICONS.guest className="size-5" />} hint="Bu ay" />
          </div>
          <EmptyState
            title="Henüz rapor yok"
            description="Etkinlik tamamlandığında rapor burada oluşur."
            icon={<ENTITY_ICONS.report />}
            action={<ActionButton action="refresh" size="sm" />}
          />
        </div>
      </Block>
    </div>
  );
}

const ROW_DEMO = [
  { id: "S-1041", buyer: "Ayşe Yılmaz", table: "A-12", amount: "₺24.000" },
  { id: "S-1042", buyer: "Mehmet Demir", table: "A-14", amount: "₺18.000" },
];

/** Kayıt defterindeki her eylem: anahtar, varyant, metin + simge düğmesi. `className` yoksa sayfa zemininde çizilir. */
function ActionRegistryList({ className }: { className?: string }) {
  return (
    <ul className={cn("grid divide-y divide-border sm:grid-cols-2 sm:divide-y-0", className)}>
      {ACTION_KEYS.map((key) => {
        const entry = ACTIONS[key];
        return (
          <li key={key} className="flex items-center justify-between gap-3 border-border px-4 py-2.5 sm:border-b">
            <span className="min-w-0">
              <span className="block truncate font-mono text-xs text-slate-300">{key}</span>
              <span className="block text-xs text-muted-foreground">{entry.variant}</span>
            </span>
            <ActionPair action={key} />
          </li>
        );
      })}
    </ul>
  );
}

/** Gerçekçi tablo satırı: 4 simge eylemi yan yana (İncele, Düzenle, İndir, Sil). */
function RowActionsDemo() {
  return (
    <div className={cn(SURFACE, "overflow-hidden")}>
      <table className="w-full text-sm">
        <thead className="bg-surface-sunken text-left text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="px-4 py-2.5 font-medium max-sm:hidden">Satış</th>
            <th scope="col" className="px-4 py-2.5 font-medium">Alıcı</th>
            <th scope="col" className="px-4 py-2.5 font-medium max-sm:hidden">Masa</th>
            <th scope="col" className="px-4 py-2.5 text-right font-medium max-sm:hidden">Tutar</th>
            <th scope="col" className="px-4 py-2.5 text-right font-medium">İşlemler</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {ROW_DEMO.map((row) => (
            <tr key={row.id}>
              <td className="px-4 py-2.5 font-mono text-xs text-slate-300 max-sm:hidden">{row.id}</td>
              <td className="px-4 py-2.5">{row.buyer}</td>
              <td className="px-4 py-2.5 text-slate-300 max-sm:hidden">{row.table}</td>
              <td className="px-4 py-2.5 text-right tabular-nums max-sm:hidden">{row.amount}</td>
              <td className="px-4 py-2 max-sm:px-3">
                <span className="flex justify-end gap-1.5">
                  <ActionIconButton action="view" label={`${row.buyer} satışını incele`} />
                  <ActionIconButton action="edit" label={`${row.buyer} satışını düzenle`} />
                  <ActionIconButton action="download" label={`${row.buyer} faturasını indir`} />
                  <ActionIconButton action="delete" label={`${row.buyer} satışını sil`} />
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Düğmelerin kart dışı zeminlerde görünümü. */
function ButtonContexts() {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className={cn(SURFACE, SURFACE_PADDING.md)}>
        <div className={cn(SURFACE_INSET, SURFACE_PADDING.sm, "flex flex-wrap items-center gap-2")}>
          <span className="mr-auto text-sm text-muted-foreground">SURFACE_INSET kuyusu</span>
          <ActionPair action="filter" />
          <ActionPair action="clear" />
        </div>
      </div>
      <div className={cn(SURFACE_OVERLAY, SURFACE_PADDING.md, "space-y-3")}>
        <p className="font-medium">Diyalog (SURFACE_OVERLAY)</p>
        <p className="text-sm text-muted-foreground">Bu satış kalıcı olarak silinsin mi?</p>
        <div className="flex flex-wrap justify-end gap-2">
          <ActionButton action="cancel" />
          <ActionButton action="delete" />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3">
        <span className="mr-auto text-sm text-red-200">Kırmızı uyarı kutusu (red-500/10)</span>
        <ActionButton action="refresh" size="sm" />
        <ActionButton action="close" size="sm" />
        <ActionIconButton action="delete" label="Sil" />
      </div>
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3">
        <span className="mr-auto text-sm text-amber-200">Amber uyarı kutusu (amber-500/10)</span>
        <ActionButton action="view" size="sm" />
        <ActionButton action="archive" size="sm" />
        <ActionIconButton action="close" label="Kapat" />
      </div>
    </div>
  );
}
