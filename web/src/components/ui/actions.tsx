/**
 * Eylem kayıt defteri — her eylemin uygulama genelindeki TEK etiketi, simgesi ve renk varyantı burada.
 * Düğme yazarken etiket/simge/renk seçmeyin; eylem anahtarını verin.
 *
 * Renk = işlev (hepsi dolu yüzey): `default` mavi ana eylem (Kaydet, Güncelle, Gönder, Yayınla) · `success` yeşil
 * oluştur/onayla (Yeni, Ekle, Onayla) · `destructive` kırmızı (Sil, Kaldır, Reddet) · `warning` amber (Arşivle) ·
 * `info` gök mavisi bakmak (İncele, Aç) · `accent` mor düzenlemek (Düzenle) · `neutral` çelik gri araç (Ara, Filtrele,
 * İndir, Dışa aktar, Yazdır, Paylaş, Kopyala, Yükle, Yenile) · `subtle` koyu gri geri çekilen (Vazgeç, Kapat, Geri,
 * Temizle, Geri al).
 * Ek eylemler: `next`/`continue` (ana, sihirbaz ilerlemesi) · `start`/`activate` (yeşil) · `deactivate`/`unlock`/
 * `resetPassword` (amber, riskli) · `transfer` (gök mavisi) · `markRead`/`setDefault`/`retry`/`zoomIn`/`zoomOut`/`fit`
 * (araç) · `redo`/`moveUp`/`moveDown` (geri çekilen).
 * "Vazgeç" standart kapatma etiketidir; "İptal" yalnızca bir etkinliği/siparişi iptal etmek içindir.
 *
 * Dışa açılanlar
 * - `ACTIONS[key]` → `{ label, icon, variant }`; `ActionKey` anahtar türü.
 * - `<ActionButton action="edit" />` — simge + etiket. `children` etiketi değiştirir; `href` verilirse `next/link` çizer;
 *   `asChild` ile kendi öğenize (`<a download>`) simge+etiket yerleştirir; `iconOnly` yalnızca simge (etiket ekran
 *   okuyucuya kalır). Diğer tüm `<button>` prop'ları geçer. Varsayılan `type="button"`; form gönderimi için
 *   `type="submit"` verin. Sunucu bileşenlerinde çalışır (GET formu, bağlantı).
 * - `<ActionIconButton action="delete" label="Bileti sil" />` — tablo satırı eylemi: yalnızca simge, zorunlu
 *   erişilebilir ad + ipucu, masaüstünde 32px, dokunmatikte 44px. Metin karşılığıyla aynı dolu yüzey (mor Düzenle,
 *   kırmızı Sil…) ve beyaz simge; `variant` ile renk değiştirilebilir. Varlığa özgü bağlantı (salon, ekip, gider…)
 *   için `action="open"` + `icon={<ENTITY_ICONS.venue />}`: simge değişir, dolu yüzey ve renk kalır.
 * - `ref` (React 19 prop'u) düğmeye/bağlantıya/`asChild` öğesine iletilir; Radix `asChild` tetikleyicilerinde
 *   (`DialogTrigger`, `PopoverTrigger`…) doğrudan kullanılır. `scroll`/`replace` (yalnızca `href`), `target`/`rel`/
 *   `download` bağlantıya (ya da `asChild` öğesine) geçer.
 * - `asChild`: öğenin kendi çocuğu (metin/ikon) varsa etiket odur; yoksa `label` ya da kayıt etiketi.
 * - `actionLinkClass(action, { size, variant, className })` — `buttonVariants` ile aynı sınıf dizesi (simgeyi
 *   `<ActionIcon action=… />` ile kendiniz koyarsınız).
 * - `<ActionIcon action="download" />` — kayıttaki simge (aria-hidden).
 *
 * İşlev prop'ları (`onClick`) yalnızca istemci bileşenlerinden verilebilir; sunucuda `href` ya da `type="submit"` kullanın.
 *
 * @example
 *   <ActionButton action="create" href="/events/new">Yeni etkinlik</ActionButton>
 *   <ActionButton action="save" type="submit" disabled={pending} />
 *   <ActionButton action="download" asChild><a href={csvUrl} download /></ActionButton>
 *   <ActionIconButton action="edit" label={`${row.name} düzenle`} href={`/events/${row.id}/edit`} />
 *   <Link href="/x" className={actionLinkClass("view", { size: "sm" })}><ActionIcon action="view" />İncele</Link>
 */
import Link from "next/link";
import { Children, cloneElement, isValidElement, type ComponentProps, type ReactElement, type ReactNode } from "react";
import { ActionTooltip } from "@/components/ui/action-tooltip";
import { buttonVariants, type ButtonSize, type ButtonVariant } from "@/components/ui/button";
import { ACTION_ICONS, type LucideIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

export type ActionKey = keyof typeof ACTION_ICONS;

export type ActionDefinition = {
  /** Varsayılan Türkçe etiket. */
  label: string;
  icon: LucideIcon;
  /** Düğme rengi (işlev hiyerarşisi). */
  variant: ButtonVariant;
};

function def(key: ActionKey, label: string, variant: ButtonVariant): ActionDefinition {
  return { label, icon: ACTION_ICONS[key], variant };
}

/** Eylem kayıt defteri. Sıra vitrindeki sıradır (ana → oluştur → yıkıcı → riskli → bak → düzenle → araç → geri çekilen → ek eylemler). */
export const ACTIONS: Record<ActionKey, ActionDefinition> = {
  save: def("save", "Kaydet", "default"),
  update: def("update", "Güncelle", "default"),
  send: def("send", "Gönder", "default"),
  publish: def("publish", "Yayınla", "default"),
  create: def("create", "Yeni", "success"),
  add: def("add", "Ekle", "success"),
  approve: def("approve", "Onayla", "success"),
  delete: def("delete", "Sil", "destructive"),
  remove: def("remove", "Kaldır", "destructive"),
  reject: def("reject", "Reddet", "destructive"),
  archive: def("archive", "Arşivle", "warning"),
  view: def("view", "İncele", "info"),
  edit: def("edit", "Düzenle", "accent"),
  open: def("open", "Aç", "info"),
  search: def("search", "Ara", "neutral"),
  filter: def("filter", "Filtrele", "neutral"),
  download: def("download", "İndir", "neutral"),
  export: def("export", "Dışa aktar", "neutral"),
  print: def("print", "Yazdır", "neutral"),
  share: def("share", "Paylaş", "neutral"),
  copy: def("copy", "Kopyala", "neutral"),
  upload: def("upload", "Yükle", "neutral"),
  refresh: def("refresh", "Yenile", "neutral"),
  cancel: def("cancel", "Vazgeç", "subtle"),
  close: def("close", "Kapat", "subtle"),
  back: def("back", "Geri", "subtle"),
  clear: def("clear", "Temizle", "subtle"),
  undo: def("undo", "Geri al", "subtle"),
  redo: def("redo", "Yinele", "subtle"),
  moveUp: def("moveUp", "Yukarı taşı", "subtle"),
  moveDown: def("moveDown", "Aşağı taşı", "subtle"),
  next: def("next", "İleri", "default"),
  continue: def("continue", "Devam", "default"),
  start: def("start", "Başlat", "success"),
  activate: def("activate", "Etkinleştir", "success"),
  deactivate: def("deactivate", "Pasifleştir", "warning"),
  unlock: def("unlock", "Kilidi kaldır", "warning"),
  resetPassword: def("resetPassword", "Parolayı sıfırla", "warning"),
  transfer: def("transfer", "Aktar", "info"),
  markRead: def("markRead", "Okundu işaretle", "neutral"),
  setDefault: def("setDefault", "Varsayılan yap", "neutral"),
  retry: def("retry", "Yeniden dene", "neutral"),
  zoomIn: def("zoomIn", "Yakınlaştır", "neutral"),
  zoomOut: def("zoomOut", "Uzaklaştır", "neutral"),
  fit: def("fit", "Sığdır", "neutral"),
};

export const ACTION_KEYS = Object.keys(ACTIONS) as ActionKey[];

/** Kayıttaki simge; süs olarak çizilir. */
export function ActionIcon({ action, className }: { action: ActionKey; className?: string }) {
  const Icon = ACTIONS[action].icon;
  return <Icon aria-hidden="true" className={className} />;
}

/** `buttonVariants` ile aynı sınıf; rengi kayıttan alır. `<Link>` gibi düğme olmayan öğeler için. */
export function actionLinkClass(
  action: ActionKey,
  opts: { size?: ButtonSize; variant?: ButtonVariant; className?: string } = {},
): string {
  return cn(buttonVariants({ variant: opts.variant ?? ACTIONS[action].variant, size: opts.size }), opts.className);
}

export type ActionButtonProps = Omit<ComponentProps<"button">, "children"> & {
  action: ActionKey;
  /** Etiketi değiştirir (ör. "Yeni etkinlik"). `asChild` ile kullanılırken çocuk, saran öğedir. */
  children?: ReactNode;
  /** Etiket metni (asChild ile ya da çocuk metin değilken erişilebilir ad için). */
  label?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Yalnızca simge; etiket görünmez ama ekran okuyucuya okunur. İpucu gerekiyorsa `ActionIconButton`. */
  iconOnly?: boolean;
  /** Verilirse `next/link` çizilir. */
  href?: string;
  prefetch?: boolean;
  /** Kayıt simgesi yerine varlığa özgü simge öğesi (ör. `<ENTITY_ICONS.venue />`). */
  icon?: ReactNode;
  /** `next/link` (yalnızca `href` ile). */
  scroll?: boolean;
  replace?: boolean;
  /** Bağlantı öznitelikleri (`href` ya da `asChild` ile). */
  target?: string;
  rel?: string;
  download?: boolean | string;
  /** Tek çocuk öğeye (ör. `<a download>`) sınıf + simge + etiket verir. */
  asChild?: boolean;
};

/** `<a>`'ya geçmeyen, yalnızca `<button>`'a ait prop'lar. */
const BUTTON_ONLY_PROPS = ["disabled", "form", "formAction", "formEncType", "formMethod", "formNoValidate", "formTarget", "name", "value"];

function withAriaHidden(icon: ReactNode): ReactNode {
  return isValidElement(icon) ? cloneElement(icon as ReactElement<Record<string, unknown>>, { "aria-hidden": true }) : icon;
}

/** Kayıt tabanlı düğme: simge + etiket, renk işlevden gelir. Sunucu bileşenlerinde çalışır. */
export function ActionButton({
  action,
  children,
  label,
  variant,
  size,
  iconOnly = false,
  href,
  prefetch,
  icon,
  scroll,
  replace,
  target,
  rel,
  download,
  asChild = false,
  className,
  type,
  ...rest
}: ActionButtonProps) {
  const entry = ACTIONS[action];
  const Icon = entry.icon;
  const iconNode = icon !== undefined ? withAriaHidden(icon) : <Icon aria-hidden="true" />;
  /** Yalnızca verilen bağlantı öznitelikleri (undefined, asChild öğesinin kendi değerini ezmesin). */
  const anchorAttrs: Record<string, unknown> = {};
  if (target !== undefined) anchorAttrs.target = target;
  if (rel !== undefined) anchorAttrs.rel = rel;
  if (download !== undefined) anchorAttrs.download = download;
  const asChildElement = asChild ? Children.only(children) : null;
  const childText = isValidElement(asChildElement)
    ? (asChildElement as ReactElement<{ children?: ReactNode }>).props.children
    : undefined;
  const text: ReactNode = (asChild ? childText : children) ?? label ?? entry.label;
  const classes = cn(
    buttonVariants({ variant: variant ?? entry.variant, size: size ?? (iconOnly ? "icon" : undefined) }),
    className,
  );
  const content = (
    <>
      {iconNode}
      {iconOnly ? <span className="sr-only">{text}</span> : text}
    </>
  );

  if (asChild) {
    if (!isValidElement(asChildElement)) throw new Error("ActionButton asChild tek bir öğe çocuk ister.");
    const element = asChildElement as ReactElement<{ className?: string }>;
    const linkProps: Record<string, unknown> = { ...anchorAttrs };
    if (scroll !== undefined) linkProps.scroll = scroll;
    if (replace !== undefined) linkProps.replace = replace;
    return cloneElement(
      element,
      { "data-slot": "button", ...rest, ...linkProps, className: cn(classes, element.props.className) } as Record<string, unknown>,
      content,
    );
  }

  if (href !== undefined) {
    const anchor: Record<string, unknown> = { ...rest };
    for (const key of BUTTON_ONLY_PROPS) delete anchor[key];
    return (
      <Link
        data-slot="button"
        href={href}
        prefetch={prefetch}
        scroll={scroll}
        replace={replace}
        className={classes}
        {...anchorAttrs}
        {...(anchor as Omit<ComponentProps<"a">, "href">)}
      >
        {content}
      </Link>
    );
  }

  return (
    <button data-slot="button" type={type ?? "button"} className={classes} {...rest}>
      {content}
    </button>
  );
}

export type ActionIconButtonProps = Omit<ActionButtonProps, "iconOnly" | "label"> & {
  /** Zorunlu erişilebilir ad ve ipucu metni; satırı anlatsın ("Ayşe Yılmaz'ı düzenle"). */
  label: string;
  /** Rengi değiştirir (varsayılan: kayıttaki işlev rengi). */
  variant?: ButtonVariant;
};

/**
 * Tablo satırı eylemi: yalnızca simge, ipuçlu. Metin düğmesiyle aynı dolu yüzey (renkli kare + beyaz simge), durağan
 * hâlde görünür. Masaüstünde 32px, dokunmatikte 44px dokunma alanı.
 */
export function ActionIconButton({ action, label, variant, size, className, ...rest }: ActionIconButtonProps) {
  return (
    <ActionTooltip label={label}>
      <ActionButton
        action={action}
        iconOnly
        label={label}
        aria-label={label}
        variant={variant}
        size={size ?? "icon-sm"}
        className={className}
        {...rest}
      />
    </ActionTooltip>
  );
}
