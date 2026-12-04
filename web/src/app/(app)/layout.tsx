import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AppOverlays } from "@/components/layout/app-overlays";
import { AppShell } from "@/components/layout/app-shell";
import { LoginSplash } from "@/components/layout/login-splash";
import { SPLASH_COOKIE } from "@/components/layout/splash-cookie";
import { actorLabel } from "@/components/layout/role-labels";
import { buildShellNav } from "@/components/layout/shell-nav";
import { QueryProvider } from "@/components/providers/query-provider";
import { ToastProvider } from "@/components/ui/toast";
import { db } from "@/db/client";
import { systemSettings } from "@/db/schema";
import { DEPARTMENT_LABELS } from "@/features/auth/departments";
import { UnauthenticatedError } from "@/features/auth/errors";
import { visibleNavGroups } from "@/features/auth/nav";
import { requirePolicyActor } from "@/features/auth/permissions";
import type { Actor } from "@/features/auth/session";
import { can } from "@/features/auth/policy";
import { operationRedirect } from "@/features/monitor/access";
import { countUnread } from "@/features/notifications/service";
import { currentSessionExpiry } from "@/features/users/current-session";
import { getOwnAvatar } from "@/features/users/profile";
import { isAdmin } from "@/features/auth/scope";

async function currentActorOrLogin(): Promise<Actor> {
  try {
    return await requirePolicyActor();
  } catch (error) {
    // redirect() try bloğunun içinde çağrılmaz: yönlendirme hatası yutulurdu.
    if (error instanceof UnauthenticatedError) redirect("/login");
    throw error;
  }
}

export default async function AppLayout({ children }: { children: ReactNode }) {
  const actor = await currentActorOrLogin();
  const target = operationRedirect(actor);
  if (target) redirect(target);
  const nav = buildShellNav(visibleNavGroups(actor));
  const showBell = can(actor, "notifications", "view");
  const [unreadCount, avatarUrl, sessionExpiresAt] = await Promise.all([
    showBell ? countUnread(db, actor) : Promise.resolve(0),
    getOwnAvatar(db, actor),
    currentSessionExpiry(),
  ]);

  // Açılış ekranı yalnızca girişten hemen sonra (giriş formunun yazdığı kısa ömürlü çerezle) gösterilir.
  const showSplash = (await cookies()).has(SPLASH_COOKIE);
  const [brandRow] = showSplash
    ? await db.select({ logo: systemSettings.logo, companyName: systemSettings.companyName }).from(systemSettings).limit(1)
    : [];
  const firstDepartment = showSplash ? actor.memberships[0]?.department : undefined;
  const splashDepartment = isAdmin(actor)
    ? "Sistem Yönetimi"
    : firstDepartment
      ? DEPARTMENT_LABELS[firstDepartment]
      : "EventFlow";
  // Firma adı varsayılanda bırakıldıysa tesis adı gösterilir; logo yüklendiyse ad yerine logo çıkar.
  const brand = brandRow?.companyName && brandRow.companyName !== "EventFlow" ? brandRow.companyName : "MERIT ROYAL";

  return (
    <QueryProvider>
      <ToastProvider>
        <AppShell
          username={actor.username}
          avatarUrl={avatarUrl}
          roleLabel={actorLabel(actor)}
          isAdmin={isAdmin(actor)}
          nav={nav}
          unreadCount={unreadCount}
          showBell={showBell}
        >
          {children}
        </AppShell>
        <AppOverlays sessionExpiresAt={sessionExpiresAt} />
        {showSplash ? (
          <LoginSplash
            department={splashDepartment}
            logoSrc={brandRow?.logo ? `/api/uploads/${brandRow.logo}` : null}
            brand={brand}
          />
        ) : null}
      </ToastProvider>
    </QueryProvider>
  );
}
