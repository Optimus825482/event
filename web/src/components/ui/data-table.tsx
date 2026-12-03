/**
 * DataTable — uygulamanın tek kayıt listesi bileşeni. Her kayıt listesi (etkinlikler, biletler, siparişler, personel…)
 * bununla "tablo liste" olarak çizilir; mobil için ayrı kart listesi yazılmaz.
 *
 * Görünüm: yükseltilmiş panel (`SURFACE`) · üstte araç çubuğu (başlık, sayı, arama/filtre/eylemler) · koyu başlık
 * bandı (küçük, büyük harfli, soluk etiketler; dikey kaydırmada yapışkan) · rahat satır yüksekliği (~48px, `dense`
 * ile ~36px) · ince satır çizgileri · satır üzeri vurgu · isteğe bağlı zebra · sayısal sütunlar sağa yaslı ve
 * `tabular-nums` · seçili satır · toplam satırı · sağda simge düğmeli eylem sütunu · altta sayfalama/not alanı.
 *
 * 375px stratejisi: panel sayfayı taşırmaz; tablo panelin içinde yatay kayar (`minWidth`), ilk sütun `stickyFirst`
 * ile sabit kalır, önemsiz sütunlar `hideBelow="md"` ile dar ekranda gizlenir. Kaydırma alanı klavyeyle odaklanır
 * ve `${label} tablosu` ile adlandırılır; `<table>` `aria-label={label}` taşır (görünür başlıkla çift metin düğümü oluşmaz).
 *
 * Katmanlar (hepsi sunucu bileşeni; `"use client"` yok, istemciye işlev prop'u geçmez):
 * a) Parçalar: `DataTable` › `DataTableHeader` › `DataTableRow` › `DataTableHead`; `DataTableBody` › `DataTableRow` ›
 *    `DataTableCell` / `DataTableActions`; `DataTableGroupRow`, `DataTableEmpty`, `DataTableFooter` /
 *    `DataTableFooterRow` / `DataTableTotalRow`, `DataTableActionsHead`, `DataTableToolbar`, `DataTableSortButton`.
 * b) Bildirimsel: `SimpleDataTable` (sütun dizisi + satırlar), düz listeler için.
 *
 * İstemci davranışları çağıranda kalır:
 * - Seçim kutusu sütunu: ilk `DataTableHead`/`DataTableCell`'e `className="w-10"` verip içine `<Checkbox aria-label=…/>`
 *   koyun; satıra `selected={isSelected}`. Yapışkan sütun gerekirse kutu sütununa değil ad sütununa `sticky` verin.
 * - Satır içi girdi: `<DataTableCell><Input aria-label="Fiyat" className="h-8 max-w-28 text-right" /></DataTableCell>`.
 * - Sıralama: `<DataTableHead aria-sort={toAriaSort(dir)}><DataTableSortButton direction={dir} onClick={…}>Ad
 *   </DataTableSortButton></DataTableHead>` (istemcide) ya da `href="?sort=name"` (sunucuda).
 * - Satırın tamamı bağlantı (YALNIZCA `stickyFirst` OLMAYAN tabloda): `DataTableRow interactive` + birincil hücredeki
 *   `<Link className={DATA_TABLE_ROW_LINK}>`; eylem düğmeleri bağlantının üstünde kalır. Yapışkan ilk hücre
 *   (`position: sticky`) kapsayıcı blok olur ve uzatılmış bağlantıyı kendi içine hapseder; bu yüzden `stickyFirst`
 *   tablolarda `interactive` imleci vermez ve ad bağlantısı `DATA_TABLE_CELL_LINK` olur. Satır tıklanabilir DEĞİLSE (yalnızca ad bağlantı) hücredeki bağlantıya
 *   `DATA_TABLE_CELL_LINK` verin: yalnızca metni kapsar, altı çizili hover + odak halkası.
 * - İç içe tablo: bir `SURFACE` paneli, diyalog ya da renkli uyarı kutusu içindeki tabloya `embedded` verin; dış gölge
 *   yok, ince iç kenar + `rounded-lg` ("panel içinde panel" olmaz).
 * - Toplamlar: tablo sonunda tek `<DataTableFooter>` içinde bir ya da çok `<DataTableTotalRow>`; tek satır için
 *   `<DataTableFooterRow>` (kendi `<tfoot>`'unu çizer). Grup ara toplamı: `<DataTableBody>` içinde `<DataTableTotalRow>`.
 * - Satır başlığı: ilk hücre `<DataTableCell as="th" primary>` (`scope="row"`); `SimpleDataTable`'da sütuna `rowHeader`.
 * - Geçerli satır (seçim değil, "şu an açık olan"): `<DataTableRow current>`.
 *
 * @example
 *   <DataTable label="Biletler" toolbar={<DataTableToolbar title="Biletler" count={rows.length} />} minWidth={720} stickyFirst>
 *     <DataTableHeader><DataTableRow>
 *       <DataTableHead>Ad</DataTableHead><DataTableHead numeric>Tutar</DataTableHead><DataTableActionsHead />
 *     </DataTableRow></DataTableHeader>
 *     <DataTableBody>{rows.map((r) => (
 *       <DataTableRow key={r.id}><DataTableCell primary>{r.name}</DataTableCell>
 *         <DataTableCell numeric>{fmt(r.total)}</DataTableCell>
 *         <DataTableActions><ActionIconButton action="edit" label={`${r.name} düzenle`} href={`/x/${r.id}`} /></DataTableActions>
 *       </DataTableRow>))}
 *     </DataTableBody>
 *   </DataTable>
 */
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, CSSProperties, ReactNode } from "react";
import { SURFACE } from "@/components/ui/surface";
import { cn } from "@/lib/utils";

export type DataTableAlign = "left" | "center" | "right";
export type DataTableBreakpoint = "sm" | "md" | "lg";

/** Sütun hizası/gizleme prop'ları; başlık ve hücrede aynı değerleri verin. */
export type DataTableColumnProps = {
  align?: DataTableAlign;
  /** Sayısal sütun: sağa yaslı + `tabular-nums`. */
  numeric?: boolean;
  /** Bu genişliğin altında sütunu gizler (`md` → 768px altında yok). */
  hideBelow?: DataTableBreakpoint;
  /** Sütunu yatay kaydırmada solda sabitler (tablonun `stickyFirst`'ü ilk sütun için bunu kendisi yapar). */
  sticky?: boolean;
};

const HIDE_BELOW: Record<DataTableBreakpoint, string> = {
  sm: "max-sm:hidden",
  md: "max-md:hidden",
  lg: "max-lg:hidden",
};

const ALIGN: Record<DataTableAlign, string> = { left: "text-left", center: "text-center", right: "text-right" };

function columnClass({ align, numeric, hideBelow }: DataTableColumnProps) {
  return cn(numeric ? "text-right tabular-nums" : ALIGN[align ?? "left"], hideBelow && HIDE_BELOW[hideBelow]);
}

/** Yapışkan sütun (hücre zemini satırın opak rengini izler; sağda ince ayraç). */
const STICKY = "sticky left-0 z-[1] bg-(--row-bg) shadow-[inset_-1px_0_0_var(--color-border)]";
/** Tablonun `stickyFirst`'ü: ilk hücreyi aynı biçimde sabitler. */
const STICKY_FIRST = [
  "group-data-[sticky-first=true]/table:first:sticky",
  "group-data-[sticky-first=true]/table:first:left-0",
  "group-data-[sticky-first=true]/table:first:z-[1]",
  "group-data-[sticky-first=true]/table:first:bg-(--row-bg)",
  "group-data-[sticky-first=true]/table:first:shadow-[inset_-1px_0_0_var(--color-border)]",
].join(" ");

/** Satır bağlantısı: birincil hücredeki `<Link>`'e verilir, satırın tamamını tıklanabilir yapar (`interactive` satırda). */
export const DATA_TABLE_ROW_LINK =
  "after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring";

/**
 * Satırı tıklanabilir OLMAYAN tablolarda hücredeki ad bağlantısı. Satırın tamamı bağlantıysa `DATA_TABLE_ROW_LINK`;
 * yalnızca adın bağlantı olduğu (yanında ayrı eylemler bulunan) satırlarda bu sınıf.
 */
export const DATA_TABLE_CELL_LINK =
  "rounded-sm font-medium text-foreground underline-offset-4 transition-colors duration-150 hover:text-blue-300 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

export type DataTableProps = {
  /** Erişilebilir ad (tablo başlığı + kaydırma alanı). Görünür başlık `toolbar`'dadır. */
  label: string;
  /** Tablonun üstü: genelde `<DataTableToolbar …/>`. */
  toolbar?: ReactNode;
  /** Tablonun altı: sayfalama, "ilk 50 kayıt gösteriliyor" notu. */
  footer?: ReactNode;
  /** Tablonun en küçük genişliği (px ya da CSS); dar ekranda panel içinde yatay kaydırma başlar. */
  minWidth?: number | string;
  /** Dikey kaydırma yüksekliği; verilirse başlık satırı yapışkan kalır. */
  maxHeight?: number | string;
  /** İlk sütunu yatay kaydırmada sabitler. */
  stickyFirst?: boolean;
  /** Sıkışık satırlar (~36px). */
  dense?: boolean;
  /** Tek/çift satır tonlaması. */
  zebra?: boolean;
  /** Başka bir panel/diyalog/uyarı kutusunun içinde: gölgesiz, ince kenarlı, `rounded-lg` (panel içinde panel olmaz). */
  embedded?: boolean;
  className?: string;
  /** `<table>`'a ek sınıf. */
  tableClassName?: string;
  children: ReactNode;
};

/** Panel + kaydırma alanı + `<table>`. */
export function DataTable({
  label,
  toolbar,
  footer,
  minWidth,
  maxHeight,
  stickyFirst = false,
  dense = false,
  zebra = false,
  embedded = false,
  className,
  tableClassName,
  children,
}: DataTableProps) {
  const tableStyle: CSSProperties | undefined = minWidth !== undefined ? { minWidth } : undefined;
  const scrollStyle: CSSProperties | undefined = maxHeight !== undefined ? { maxHeight } : undefined;
  return (
    <section
      data-slot="data-table"
      data-embedded={embedded || undefined}
      className={cn(
        embedded ? "rounded-lg border border-white/[0.08]" : SURFACE,
        "flex min-w-0 max-w-full flex-col overflow-hidden",
        className,
      )}
    >
      {toolbar ? <div className="border-b border-border px-4 py-3">{toolbar}</div> : null}
      <div
        role="region"
        aria-label={`${label} tablosu`}
        // Kaydırılabilir alan klavyeyle odaklanıp ok tuşlarıyla kaydırılabilsin.
        tabIndex={0}
        style={scrollStyle}
        className="relative min-w-0 overflow-auto overscroll-x-contain focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
      >
        <table
          data-slot="data-table-table"
          data-dense={dense}
          data-zebra={zebra}
          data-sticky-first={stickyFirst}
          aria-label={label}
          style={tableStyle}
          className={cn("group/table w-full border-separate border-spacing-0 text-sm", tableClassName)}
        >
          {children}
        </table>
      </div>
      {footer ? (
        <div className="border-t border-border bg-surface-sunken/60 px-4 py-2.5 text-xs text-muted-foreground">{footer}</div>
      ) : null}
    </section>
  );
}

/** Araç çubuğu: solda simge + başlık + sayı hapı (+ açıklama), sağda arama/filtre/eylemler (`children`). */
export function DataTableToolbar({
  title,
  icon,
  count,
  description,
  children,
  className,
}: {
  title: ReactNode;
  icon?: ReactNode;
  count?: number | string;
  description?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between", className)}>
      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-2">
          {icon ? (
            <span aria-hidden="true" className="flex shrink-0 text-muted-foreground [&_svg]:size-4">
              {icon}
            </span>
          ) : null}
          <span className="truncate font-semibold text-foreground">{title}</span>
          {count !== undefined ? (
            <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full border border-white/10 bg-secondary px-1.5 text-xs font-medium text-muted-foreground tabular-nums">
              {count}
            </span>
          ) : null}
        </div>
        {description ? <p className="mt-0.5 text-xs text-muted-foreground">{description}</p> : null}
      </div>
      {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
    </div>
  );
}

export function DataTableHeader({ className, ...props }: ComponentProps<"thead">) {
  return <thead data-slot="data-table-header" className={className} {...props} />;
}

export function DataTableBody({ className, ...props }: ComponentProps<"tbody">) {
  return (
    <tbody data-slot="data-table-body" className={cn("[&>tr:last-child>*]:border-b-0", className)} {...props} />
  );
}

export type DataTableRowProps = ComponentProps<"tr"> & {
  /** Seçili satır (mavi ton; `data-state="selected"`). */
  selected?: boolean;
  /** Satırın tamamı tıklanabilir (`DATA_TABLE_ROW_LINK` ile); imleç ve konumlama ekler. `stickyFirst` tabloda imleç yok. */
  interactive?: boolean;
  /** "Şu an açık olan" satır: seçim tonu, ama onay kutusu/`aria-selected` anlamı yok (`aria-current`). */
  current?: boolean;
};

/** Satır. Zemin rengi `--row-bg` değişkenindedir; yapışkan hücreler onu izler (üzerine gelme, zebra, seçim). */
export function DataTableRow({ selected, interactive, current, className, ...props }: DataTableRowProps) {
  return (
    <tr
      data-slot="data-table-row"
      data-state={selected ? "selected" : undefined}
      data-current={current ? "true" : undefined}
      aria-selected={selected === undefined ? undefined : selected}
      aria-current={current ? "true" : undefined}
      className={cn(
        "bg-(--row-bg) [--row-bg:var(--card)]",
        "group-data-[zebra=true]/table:even:[--row-bg:var(--surface-zebra)]",
        "[tbody>&]:hover:[--row-bg:var(--surface-hover)]",
        "data-[state=selected]:[--row-bg:var(--surface-selected)] [tbody>&]:data-[state=selected]:hover:[--row-bg:var(--surface-selected)]",
        "data-[current=true]:[--row-bg:var(--surface-selected)] [tbody>&]:data-[current=true]:hover:[--row-bg:var(--surface-selected)]",
        "data-[state=selected]:[&>*:first-child]:shadow-[inset_2px_0_0_var(--color-blue-500)]",
        interactive && "relative group-data-[sticky-first=false]/table:cursor-pointer",
        className,
      )}
      {...props}
    />
  );
}

export type DataTableHeadProps = Omit<ComponentProps<"th">, "align" | "width"> &
  DataTableColumnProps & {
    /** Sütun genişliği (CSS), ör. `"8rem"` ya da `120`. */
    width?: number | string;
  };

/** Başlık hücresi (`<th scope="col">`). Sıralanabilir sütunda `aria-sort` + `DataTableSortButton`. */
export function DataTableHead({ align, numeric, hideBelow, sticky, width, className, style, ...props }: DataTableHeadProps) {
  return (
    <th
      data-slot="data-table-head"
      scope="col"
      style={width !== undefined ? { width, ...style } : style}
      className={cn(
        "sticky top-0 z-10 h-10 border-b border-border bg-surface-sunken px-3 align-middle text-xs font-medium tracking-wide whitespace-nowrap text-muted-foreground uppercase",
        "group-data-[dense=true]/table:h-9",
        "[--row-bg:var(--surface-sunken)]",
        STICKY_FIRST,
        "group-data-[sticky-first=true]/table:first:z-20",
        sticky && cn(STICKY, "z-20"),
        columnClass({ align, numeric, hideBelow }),
        className,
      )}
      {...props}
    />
  );
}

export type DataTableCellProps = Omit<ComponentProps<"td">, "align"> &
  DataTableColumnProps & {
    /** `th` → satır başlığı (`scope="row"`); ekran okuyucu satırı bu hücreyle adlandırır. Varsayılan `td`. */
    as?: "td" | "th";
    /** Satırı tanımlayan hücre (ad, kod): vurgulu metin. */
    primary?: boolean;
    /** İkincil bilgi: soluk metin. */
    muted?: boolean;
  };

export function DataTableCell({
  as = "td",
  align,
  numeric,
  hideBelow,
  sticky,
  primary,
  muted,
  className,
  ...props
}: DataTableCellProps) {
  const Tag = as;
  return (
    <Tag
      data-slot="data-table-cell"
      {...(as === "th" ? { scope: "row" } : null)}
      className={cn(
        "border-b border-border/70 px-3 py-3 align-middle text-foreground/85",
        as === "th" && "font-normal",
        "group-data-[dense=true]/table:py-1.5",
        primary && "font-medium text-foreground",
        muted && "text-muted-foreground",
        STICKY_FIRST,
        sticky && STICKY,
        columnClass({ align, numeric, hideBelow }),
        className,
      )}
      {...(props as ComponentProps<"th">)}
    />
  );
}

/** Eylem sütununun başlığı: görünmez "İşlemler" etiketi, sağa yaslı. */
export function DataTableActionsHead({ label = "İşlemler", className }: { label?: string; className?: string }) {
  return (
    <DataTableHead align="right" className={cn("w-px", className)}>
      <span className="sr-only">{label}</span>
    </DataTableHead>
  );
}

/** Satırın sondaki eylem hücresi: simge düğmeleri (`ActionIconButton`) sağa yaslı, sarmaz. */
export function DataTableActions({
  className,
  children,
  gap = "icon",
  ...props
}: ComponentProps<"td"> & {
  /** `icon` (varsayılan): bitişik simge düğmeleri; `text`: metinli düğmeler arasında `gap-2`. */
  gap?: "icon" | "text";
}) {
  return (
    <td
      data-slot="data-table-actions"
      className={cn(
        "relative z-[2] w-px border-b border-border/70 px-2 py-1.5 text-right align-middle whitespace-nowrap",
        className,
      )}
      {...props}
    >
      <div className={cn("inline-flex items-center justify-end", gap === "text" ? "gap-2" : "gap-0.5")}>{children}</div>
    </td>
  );
}

/** Gruplu listelerde tam genişlik grup başlığı (`<th scope="colgroup">`); yatay kaydırmada metin solda kalır. */
export function DataTableGroupRow({
  colSpan,
  title,
  icon,
  count,
  aside,
  className,
}: {
  colSpan: number;
  title: ReactNode;
  icon?: ReactNode;
  count?: number | string;
  /** Sağdaki kısa bilgi (grup toplamı vb.). */
  aside?: ReactNode;
  className?: string;
}) {
  return (
    <tr data-slot="data-table-group-row" className="[--row-bg:var(--surface-sunken)]">
      <th
        scope="colgroup"
        colSpan={colSpan}
        className={cn(
          "border-b border-border bg-surface-sunken px-3 py-2 text-left text-xs font-semibold tracking-wide text-foreground/90 uppercase",
          className,
        )}
      >
        <div className="sticky left-3 inline-flex max-w-full items-center gap-2">
          {icon ? (
            <span aria-hidden="true" className="flex text-muted-foreground [&_svg]:size-4">
              {icon}
            </span>
          ) : null}
          <span className="truncate">{title}</span>
          {count !== undefined ? (
            <span className="font-medium text-muted-foreground tabular-nums normal-case">· {count}</span>
          ) : null}
          {aside ? <span className="ml-3 font-medium text-muted-foreground normal-case">{aside}</span> : null}
        </div>
      </th>
    </tr>
  );
}

/** Boş durum: tablo gövdesinde tam genişlik satır. */
export function DataTableEmpty({
  colSpan,
  title,
  description,
  icon,
  action,
}: {
  colSpan: number;
  title: string;
  description?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <tr data-slot="data-table-empty">
      <td colSpan={colSpan} className="px-6 py-12 text-center">
        <div className="sticky left-0 mx-auto flex max-w-md flex-col items-center">
          {icon ? (
            <div
              aria-hidden="true"
              className="mb-3 flex size-12 items-center justify-center rounded-xl border border-border bg-surface-sunken text-muted-foreground [&_svg]:size-5"
            >
              {icon}
            </div>
          ) : null}
          <p className="text-sm font-medium text-foreground">{title}</p>
          {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
          {action ? <div className="mt-4">{action}</div> : null}
        </div>
      </td>
    </tr>
  );
}

const TOTAL_ROW =
  "bg-(--row-bg) font-semibold text-foreground [--row-bg:var(--surface-sunken)] [&>td]:border-t [&>td]:border-b-0 [&>td]:border-border [&>td]:text-foreground [&>th]:border-t [&>th]:border-b-0 [&>th]:border-border [&>th]:text-foreground";

/** Toplam bandı (`<tfoot>`): içine bir ya da birden çok `DataTableTotalRow`. */
export function DataTableFooter({ className, ...props }: ComponentProps<"tfoot">) {
  return <tfoot data-slot="data-table-footer" className={className} {...props} />;
}

/** Stilli toplam/ara toplam satırı (koyu bant, kalın metin). `<DataTableFooter>` ya da grup ara toplamı için `<DataTableBody>` içinde. */
export function DataTableTotalRow({ className, ...props }: ComponentProps<"tr">) {
  return <tr data-slot="data-table-total-row" className={cn(TOTAL_ROW, className)} {...props} />;
}

/** Tek toplam satırı: kendi `<tfoot>`'unu çizer. Birden çok satır için `DataTableFooter` + `DataTableTotalRow`. */
export function DataTableFooterRow(props: ComponentProps<"tr">) {
  return (
    <DataTableFooter>
      <DataTableTotalRow {...props} />
    </DataTableFooter>
  );
}

export type SortDirection = "asc" | "desc" | null;

/** `aria-sort` değeri: `<DataTableHead aria-sort={toAriaSort(dir)}>`. */
export function toAriaSort(direction: SortDirection): "ascending" | "descending" | "none" {
  return direction === "asc" ? "ascending" : direction === "desc" ? "descending" : "none";
}

/**
 * Sıralanabilir başlık düğmesi. İstemcide `onClick`, sunucuda `href` ile kullanılır. `aria-sort`'u saran
 * `DataTableHead`'e verin (düğme yalnızca görsel yönü gösterir).
 */
export function DataTableSortButton({
  direction = null,
  href,
  children,
  className,
  ...props
}: Omit<ComponentProps<"button">, "type"> & { direction?: SortDirection; href?: string }) {
  const Icon = direction === "asc" ? ArrowUp : direction === "desc" ? ArrowDown : ChevronsUpDown;
  const classes = cn(
    "-mx-1.5 inline-flex items-center gap-1 rounded px-1.5 py-1 uppercase transition-colors duration-150 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
    direction && "text-foreground",
    className,
  );
  const content = (
    <>
      {children}
      <Icon aria-hidden="true" className={cn("size-3.5", !direction && "opacity-50")} />
    </>
  );
  if (href !== undefined) {
    return (
      <Link href={href} className={classes}>
        {content}
      </Link>
    );
  }
  return (
    <button type="button" className={classes} {...props}>
      {content}
    </button>
  );
}

/* ---------------------------------------------------------------- SimpleDataTable */

export type SimpleColumn<Row> = DataTableColumnProps & {
  key: string;
  header: ReactNode;
  cell: (row: Row, index: number) => ReactNode;
  /** Vurgulu hücre (varsayılan: ilk sütun). */
  primary?: boolean;
  /** Hücreyi satır başlığı (`<th scope="row">`) çizer. Varsayılan kapalı (çıktı değişmez). */
  rowHeader?: boolean;
  muted?: boolean;
  width?: number | string;
  headClassName?: string;
  cellClassName?: string;
};

export type SimpleDataTableProps<Row> = Omit<DataTableProps, "children"> & {
  columns: readonly SimpleColumn<Row>[];
  rows: readonly Row[];
  /** Satır anahtarı: alan adı ya da işlev. */
  rowKey: keyof Row | ((row: Row) => string | number);
  /** Sondaki eylem hücresi (`ActionIconButton`'lar). */
  actions?: (row: Row) => ReactNode;
  actionsLabel?: string;
  /** Satır boşken gösterilecek durum. */
  empty?: { title: string; description?: ReactNode; icon?: ReactNode; action?: ReactNode };
  /** Toplam satırı: sütun anahtarına göre hücre içeriği. İlk sütunda değer yoksa "Toplam" yazılır. */
  totals?: Partial<Record<string, ReactNode>>;
  isSelected?: (row: Row) => boolean;
};

/** Düz listeler için bildirimsel tablo (sunucu bileşeni; işlev prop'ları sunucuda çalışır). */
export function SimpleDataTable<Row>({
  columns,
  rows,
  rowKey,
  actions,
  actionsLabel,
  empty,
  totals,
  isSelected,
  ...table
}: SimpleDataTableProps<Row>) {
  const colSpan = columns.length + (actions ? 1 : 0);
  const keyOf = (row: Row) => (typeof rowKey === "function" ? rowKey(row) : String(row[rowKey]));
  return (
    <DataTable {...table}>
      <DataTableHeader>
        <DataTableRow>
          {columns.map((column) => (
            <DataTableHead
              key={column.key}
              align={column.align}
              numeric={column.numeric}
              hideBelow={column.hideBelow}
              sticky={column.sticky}
              width={column.width}
              className={column.headClassName}
            >
              {column.header}
            </DataTableHead>
          ))}
          {actions ? <DataTableActionsHead label={actionsLabel} /> : null}
        </DataTableRow>
      </DataTableHeader>
      <DataTableBody>
        {rows.length === 0 ? (
          <DataTableEmpty colSpan={colSpan} {...(empty ?? { title: "Kayıt yok" })} />
        ) : (
          rows.map((row, index) => (
            <DataTableRow key={keyOf(row)} selected={isSelected?.(row)}>
              {columns.map((column, columnIndex) => (
                <DataTableCell
                  key={column.key}
                  as={column.rowHeader ? "th" : undefined}
                  align={column.align}
                  numeric={column.numeric}
                  hideBelow={column.hideBelow}
                  sticky={column.sticky}
                  primary={column.primary ?? columnIndex === 0}
                  muted={column.muted}
                  className={column.cellClassName}
                >
                  {column.cell(row, index)}
                </DataTableCell>
              ))}
              {actions ? <DataTableActions>{actions(row)}</DataTableActions> : null}
            </DataTableRow>
          ))
        )}
      </DataTableBody>
      {totals && rows.length > 0 ? (
        <DataTableFooterRow>
          {columns.map((column, columnIndex) => (
            <DataTableCell
              key={column.key}
              align={column.align}
              numeric={column.numeric}
              hideBelow={column.hideBelow}
              sticky={column.sticky}
            >
              {totals[column.key] ?? (columnIndex === 0 ? "Toplam" : null)}
            </DataTableCell>
          ))}
          {actions ? <DataTableCell /> : null}
        </DataTableFooterRow>
      ) : null}
    </DataTable>
  );
}
