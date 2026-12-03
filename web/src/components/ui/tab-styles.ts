/**
 * Ortak sekme görünümü: sekme çubuğu hap biçimli bir kaptır, her sekme kendi yüzeyi olan bir düğme gibi görünür,
 * etkin sekme modül renginde dolu çizilir. Bağlantı tabanlı (SectionTabs, EventSectionNav, SiteTabs) ve Radix tabanlı
 * (ui/tabs) sekmeler aynı sınıfları paylaşır. Geçişler yalnızca renk/gölge/dönüşümdedir (yerleşimi etkilemez).
 *
 * Simge: sekme etiketinin önüne 16px lucide simgesi konur (`SECTION_ICONS`, `@/components/ui/icons`); boyutu ve
 * aralığı `TAB_BASE` verir, simgeye sınıf gerekmez. Etkin olmayan sekmede simge biraz soluktur.
 *   SectionTabs: `{ href, label, active, icon: <SECTION_ICONS.charts /> }`
 *   Radix: `<TabsTrigger value="charts"><SECTION_ICONS.charts />Grafikler</TabsTrigger>`
 */

/** Çubuk: dar ekranda kendi içinde yatay kayar, kaydırma çubuğu gizlidir. */
export const TAB_BAR =
  "max-w-full gap-1 overflow-x-auto rounded-lg border border-border bg-card p-1 shadow-surface [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

/** Tüm sekmelerin ortak tabanı (dokunmatikte 44px, masaüstünde 36px). */
export const TAB_BASE =
  "inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-md border px-3 text-sm font-medium whitespace-nowrap select-none sm:min-h-9 sm:px-4 " +
  "transition-[background-color,color,border-color,box-shadow,transform] duration-150 ease-out active:scale-[0.98] " +
  "motion-reduce:transition-none motion-reduce:active:scale-100 " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card " +
  "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4";

/** Etkin olmayan sekme: çubuktan ayrışan kendi yüzeyi var. */
export const TAB_IDLE =
  "border-border bg-secondary/60 text-foreground/80 hover:bg-secondary hover:text-foreground [&_svg]:opacity-75";

/** Etkin sekme (beyaz metin: blue-600 ≈ 5.2:1, cyan-700 ≈ 5.4:1, amber-700 ≈ 5.0:1). Ayarlar modülü `amber`. */
export const TAB_ACTIVE = {
  blue: "border-transparent bg-blue-600 text-white shadow-control",
  cyan: "border-transparent bg-cyan-700 text-white shadow-control",
  amber: "border-transparent bg-amber-700 text-white shadow-control",
} as const;

export type TabTone = keyof typeof TAB_ACTIVE;

/** Bağlantı tabanlı sekme sınıfı. */
export function tabLinkClass(active: boolean, tone: TabTone = "blue") {
  return [TAB_BASE, active ? TAB_ACTIVE[tone] : TAB_IDLE].join(" ");
}

/** Radix sekmesi: etkin durum `data-state` ile gelir; tüketici `data-[state=active]:bg-*` ile rengi değiştirebilir. */
export const TAB_RADIX =
  TAB_BASE +
  " border-border bg-secondary/60 text-foreground/80 not-data-[state=active]:hover:bg-secondary not-data-[state=active]:hover:text-foreground not-data-[state=active]:[&_svg]:opacity-75 " +
  "data-[state=active]:border-transparent data-[state=active]:bg-blue-600 data-[state=active]:text-white data-[state=active]:shadow-control " +
  "disabled:pointer-events-none disabled:cursor-not-allowed disabled:border-transparent disabled:bg-transparent disabled:text-muted-foreground disabled:opacity-50";

/** Radix sekmesinde modül rengi: `<TabsTrigger className={TAB_RADIX_TONE.cyan}>` (mavi varsayılandır). */
export const TAB_RADIX_TONE: Record<TabTone, string> = {
  blue: "",
  cyan: "data-[state=active]:bg-cyan-700",
  amber: "data-[state=active]:bg-amber-700",
};
