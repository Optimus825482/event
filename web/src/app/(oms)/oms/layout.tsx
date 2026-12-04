import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { QueryProvider } from "@/components/providers/query-provider";
import { ServiceWorkerRegistrar } from "@/features/check-in/offline/sw-register";
import { OMS_THEME_COLOR, PANEL_NAME } from "@/features/monitor/constants";
import { requireMonitorActor } from "@/features/monitor/access";

export const metadata: Metadata = {
  title: { default: PANEL_NAME, template: `%s | ${PANEL_NAME}` },
  applicationName: PANEL_NAME,
  manifest: "/oms/manifest.webmanifest",
  appleWebApp: { capable: true, title: PANEL_NAME, statusBarStyle: "black-translucent" },
  icons: { apple: "/oms/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = { themeColor: OMS_THEME_COLOR };

/**
 * `(app)` kabuğunun kardeşidir: o kabuk sahibi (owner) `/oms`e yönlendirir. Aktör yalnızca
 * `requireMonitorActor()` ile çözülür; `requirePolicyActor()` burada yönlendirme döngüsü yaratır.
 */
export default async function OmsLayout({ children }: { children: ReactNode }) {
  await requireMonitorActor();
  return (
    <QueryProvider>
      <ServiceWorkerRegistrar warmPaths={["/oms"]} />
      {children}
    </QueryProvider>
  );
}
