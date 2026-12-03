// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { ACTION_KEYS, ACTIONS, ActionButton, ActionIconButton, actionLinkClass } from "@/components/ui/actions";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

afterEach(cleanup);

const VARIANTS = new Set([
  "default",
  "success",
  "destructive",
  "warning",
  "info",
  "accent",
  "neutral",
  "subtle",
  "outline",
  "secondary",
  "ghost",
  "link",
]);

describe("eylem kayıt defteri", () => {
  it("her eylemin etiketi, simgesi ve geçerli bir varyantı vardır", () => {
    expect(ACTION_KEYS.length).toBeGreaterThanOrEqual(28);
    for (const key of ACTION_KEYS) {
      const entry = ACTIONS[key];
      expect(entry.label.trim().length, key).toBeGreaterThan(0);
      expect(entry.icon, key).toBeTruthy();
      expect(VARIANTS.has(entry.variant), key).toBe(true);
    }
  });

  it("işlev → renk hiyerarşisi ve standart etiketler", () => {
    expect(ACTIONS.save).toMatchObject({ label: "Kaydet", variant: "default" });
    expect(ACTIONS.create).toMatchObject({ label: "Yeni", variant: "success" });
    expect(ACTIONS.delete).toMatchObject({ label: "Sil", variant: "destructive" });
    expect(ACTIONS.archive).toMatchObject({ label: "Arşivle", variant: "warning" });
    expect(ACTIONS.view).toMatchObject({ label: "İncele", variant: "info" });
    expect(ACTIONS.open).toMatchObject({ label: "Aç", variant: "info" });
    expect(ACTIONS.edit).toMatchObject({ label: "Düzenle", variant: "accent" });
    for (const key of ["search", "filter", "download", "export", "print", "share", "copy", "upload", "refresh"] as const) {
      expect(ACTIONS[key].variant, key).toBe("neutral");
    }
    for (const key of ["cancel", "close", "back", "clear", "undo"] as const) {
      expect(ACTIONS[key].variant, key).toBe("subtle");
    }
    expect(ACTIONS.cancel.label).toBe("Vazgeç");
  });

  it("ek eylemler: etiket ve işlev rengi", () => {
    const expected = {
      next: ["İleri", "default"],
      redo: ["Yinele", "subtle"],
      unlock: ["Kilidi kaldır", "warning"],
      transfer: ["Aktar", "info"],
      start: ["Başlat", "success"],
      continue: ["Devam", "default"],
      markRead: ["Okundu işaretle", "neutral"],
      resetPassword: ["Parolayı sıfırla", "warning"],
      activate: ["Etkinleştir", "success"],
      deactivate: ["Pasifleştir", "warning"],
      setDefault: ["Varsayılan yap", "neutral"],
      retry: ["Yeniden dene", "neutral"],
      zoomIn: ["Yakınlaştır", "neutral"],
      zoomOut: ["Uzaklaştır", "neutral"],
      fit: ["Sığdır", "neutral"],
      moveUp: ["Yukarı taşı", "subtle"],
      moveDown: ["Aşağı taşı", "subtle"],
    } as const;
    for (const [key, [label, variant]] of Object.entries(expected)) {
      expect(ACTIONS[key as keyof typeof expected], key).toMatchObject({ label, variant });
    }
  });

  it("ActionButton: varsayılan etiket, simge ve type=button; children etiketi değiştirir", () => {
    render(
      <>
        <ActionButton action="edit" />
        <ActionButton action="create">Yeni etkinlik</ActionButton>
        <ActionButton action="save" type="submit" />
      </>,
    );
    const edit = screen.getByRole("button", { name: "Düzenle" });
    expect(edit.getAttribute("type")).toBe("button");
    expect(edit.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByRole("button", { name: "Yeni etkinlik" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Kaydet" }).getAttribute("type")).toBe("submit");
  });

  it("ActionButton href ile bağlantı, asChild ile verilen öğe çizer", () => {
    render(
      <>
        <ActionButton action="view" href="/events/1" />
        <ActionButton action="download" asChild>
          <a href="/x.csv" download />
        </ActionButton>
      </>,
    );
    expect(screen.getByRole("link", { name: "İncele" }).getAttribute("href")).toBe("/events/1");
    const download = screen.getByRole("link", { name: "İndir" });
    expect(download.getAttribute("href")).toBe("/x.csv");
    expect(download.hasAttribute("download")).toBe(true);
  });

  it("ActionIconButton erişilebilir ad taşır, bağlantı olarak da çalışır", () => {
    render(
      <>
        <ActionIconButton action="delete" label="Ayşe Yılmaz'ı sil" />
        <ActionIconButton action="edit" label="Düzenle: Gala" href="/events/1/edit" />
      </>,
    );
    const del = screen.getByRole("button", { name: "Ayşe Yılmaz'ı sil" });
    // Simge düğmesi metin karşılığıyla aynı dolu yüzeyi taşır; saydam değildir.
    expect(del.className).toContain("bg-action-danger");
    expect(del.className).toContain("text-white");
    expect(del.className).not.toContain("bg-transparent");
    expect(screen.getByRole("link", { name: "Düzenle: Gala" }).getAttribute("href")).toBe("/events/1/edit");
  });

  it("her varyant (link hariç) durağan hâlde dolu bir yüzey taşır", () => {
    for (const variant of VARIANTS) {
      const classes = buttonVariants({ variant: variant as never }).split(" ");
      if (variant === "link") {
        expect(classes.some((c) => c.startsWith("bg-")), variant).toBe(false);
        continue;
      }
      expect(classes.some((c) => /^bg-action-/.test(c)), variant).toBe(true);
      expect(classes, variant).toContain("border");
      expect(classes, variant).toContain("shadow-control");
    }
    // Eski adlar yeni yüzeylere eşlenir.
    expect(buttonVariants({ variant: "outline" })).toBe(buttonVariants({ variant: "neutral" }));
    expect(buttonVariants({ variant: "secondary" })).toBe(buttonVariants({ variant: "neutral" }));
    expect(buttonVariants({ variant: "ghost" })).toBe(buttonVariants({ variant: "subtle" }));
  });

  it("çağrı yerindeki className rengi ezebilir (tailwind-merge)", () => {
    const classes = cn(buttonVariants({ variant: "ghost" }), "bg-transparent").split(" ");
    expect(classes).toContain("bg-transparent");
    expect(classes).not.toContain("bg-action-subtle");
  });

  it("actionLinkClass kayıttaki varyantın sınıfını verir", () => {
    expect(actionLinkClass("delete")).toBe(cn(buttonVariants({ variant: "destructive" })));
    expect(actionLinkClass("view", { size: "sm", className: "w-full" })).toContain("w-full");
  });

  it("ref iletilir (Radix asChild tetikleyicileri için); bağlantı öznitelikleri geçer", () => {
    const ref = createRef<HTMLButtonElement>();
    const linkRef = createRef<HTMLAnchorElement>();
    render(
      <>
        <ActionButton action="edit" ref={ref} />
        <ActionButton action="download" href="/x.pdf" download target="_blank" rel="noreferrer" ref={linkRef as never} />
      </>,
    );
    expect(ref.current).toBeInstanceOf(HTMLButtonElement);
    const link = screen.getByRole("link", { name: "İndir" });
    expect(linkRef.current).toBe(link);
    expect(link.hasAttribute("download")).toBe(true);
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noreferrer");
  });

  it("asChild: çocuğun kendi metni varsa etiket odur, yoksa kayıt etiketi", () => {
    render(
      <>
        <ActionButton action="download" asChild>
          <a href="/a.csv" download>
            CSV indir
          </a>
        </ActionButton>
        <ActionButton action="download" asChild>
          <a href="/b.csv" download />
        </ActionButton>
      </>,
    );
    expect(screen.getByRole("link", { name: "CSV indir" }).getAttribute("href")).toBe("/a.csv");
    expect(screen.getByRole("link", { name: "İndir" }).getAttribute("href")).toBe("/b.csv");
  });

  it("ActionIconButton icon geçersiz kılma: dolu yüzey kalır, kayıt simgesi yerine verilen simge çizilir", () => {
    render(<ActionIconButton action="open" label="Salon yerleşimi" href="/v" icon={<svg data-testid="ozel" />} />);
    const link = screen.getByRole("link", { name: "Salon yerleşimi" });
    expect(link.querySelector('[data-testid="ozel"]')?.getAttribute("aria-hidden")).toBe("true");
    expect(link.className).toContain("bg-action-info");
  });

  it("ActionIconButton asChild ile düz <a download> çizer", () => {
    render(
      <ActionIconButton action="download" label="Raporu indir" asChild>
        <a href="/r.pdf" download />
      </ActionIconButton>,
    );
    const link = screen.getByRole("link", { name: "Raporu indir" });
    expect(link.hasAttribute("download")).toBe(true);
    expect(link.className).toContain("bg-action-neutral");
  });
});
