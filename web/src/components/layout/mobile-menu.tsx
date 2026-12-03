"use client";

import { Button } from "@/components/ui/button";
import { LogOut, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { findActiveGroup, isItemActive } from "./active-module";
import { ACCENT_CLASSES } from "./module-accent";
import { NavIcon } from "./nav-icons";
import type { ShellGroup, ShellItem } from "./shell-nav";
import { useSignOut } from "./use-sign-out";

type MobileMenuProps = {
  username: string;
  /** Doğrulanmış `data:` URL (bkz. features/users/avatar.ts); yoksa simge gösterilir. */
  avatarUrl?: string | null;
  roleLabel: string;
  modules: readonly ShellGroup[];
  general: readonly ShellItem[];
};

/** Dar ekran paneli: etkin modül menüsü, genel bağlantılar, modül değiştirme ve çıkış. */
export function MobileMenu({ username, avatarUrl = null, roleLabel, modules, general }: MobileMenuProps) {
  const pathname = usePathname();
  const { pending, signOut } = useSignOut();
  const [open, setOpen] = useState(false);
  const active = findActiveGroup(modules, pathname);
  const [lastPath, setLastPath] = useState(pathname);

  // Sayfa değişince panel kapanır: React'in "prop değişince state ayarla" deseni.
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  function close() {
    setOpen(false);
  }

  return (
    <div className="md:hidden">
      <Button
        type="button"
        variant="subtle"
        size="icon-lg"
        aria-expanded={open}
        aria-controls="mobil-menu-paneli"
        aria-label={open ? "Menüyü kapat" : "Menüyü aç"}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
      </Button>
      {open && (
        <div
          id="mobil-menu-paneli"
          className="absolute inset-x-0 top-14 z-50 max-h-[calc(100dvh-3.5rem)] space-y-4 overflow-y-auto border-b border-white/10 bg-popover px-4 py-4 shadow-overlay"
        >
          <div className="flex items-center gap-3">
            <Avatar className="h-10 w-10">
              {avatarUrl ? <AvatarImage src={avatarUrl} alt="" /> : null}
              <AvatarFallback className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-700">
                <ENTITY_ICONS.user aria-hidden="true" className="size-5 text-white" />
              </AvatarFallback>
            </Avatar>
            <p className="text-sm text-slate-400">
              <span className="font-medium text-white">{username}</span> · {roleLabel}
            </p>
          </div>
          {active && (
            <nav aria-label="Mobil gezinme" className="space-y-1">
              {active.items.map((item) => {
                const isActive = isItemActive(pathname, item, active.items);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={close}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-3 text-base font-medium",
                      isActive ? ACCENT_CLASSES[active.accent].active : "text-slate-300 hover:bg-slate-800 hover:text-white",
                    )}
                  >
                    <NavIcon name={item.icon} className="h-5 w-5" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          )}
          {general.length > 0 && (
            <nav aria-label="Genel bağlantılar" className="space-y-1 border-t border-white/[0.07] pt-3">
              {general.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={close}
                  className="flex items-center gap-3 rounded-lg px-3 py-3 text-base text-slate-300 hover:bg-slate-800 hover:text-white"
                >
                  <NavIcon name={item.icon} className="h-5 w-5" />
                  {item.label}
                </Link>
              ))}
            </nav>
          )}
          {modules.length > 1 && (
            <div className="border-t border-white/[0.07] pt-3">
              <p className="px-3 pb-2 text-xs tracking-wider text-slate-500 uppercase">Modül değiştir</p>
              <div className="flex flex-wrap gap-2">
                {modules.map((group) => {
                  const first = group.items[0];
                  if (!first) return null;
                  const isActive = active?.key === group.key;
                  return (
                    <Link
                      key={group.key}
                      href={first.href}
                      onClick={close}
                      className={cn(
                        "flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm",
                        isActive ? ACCENT_CLASSES[group.accent].badge : "border-slate-700 text-slate-300",
                      )}
                    >
                      <NavIcon name={group.icon} className="h-4 w-4" />
                      {group.label}
                    </Link>
                  );
                })}
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => void signOut()}
            disabled={pending}
            className="mt-2 flex min-h-11 w-full items-center gap-3 rounded-lg border border-white/[0.12] bg-action-danger px-3 py-3 text-base font-medium text-white shadow-control hover:bg-action-danger-hover disabled:opacity-60"
          >
            <LogOut aria-hidden="true" className="h-5 w-5" />
            {pending ? "Çıkış yapılıyor…" : "Çıkış Yap"}
          </button>
        </div>
      )}
    </div>
  );
}
