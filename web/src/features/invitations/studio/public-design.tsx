"use client";

import dynamic from "next/dynamic";
import type { InvitationDesign } from "./schema";

const StudioCanvas = dynamic(() => import("./studio-canvas"), {
  ssr: false,
  loading: () => <div className="h-full w-full bg-muted" aria-hidden="true" />,
});

/** Herkese açık davetiyede kaydedilmiş Konva tasarımını etkileşimsiz çizer. */
export function PublicInvitationDesign({
  design,
  imageSrc,
}: {
  design: InvitationDesign;
  imageSrc: (src: string) => string;
}) {
  return <StudioCanvas design={design} imageSrc={imageSrc} readOnly fit={false} />;
}
