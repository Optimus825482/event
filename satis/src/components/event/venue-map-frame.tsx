"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

/**
 * Gömülü harita yalnızca ziyaretçi istediğinde yüklenir: düğmeye basılmadan üçüncü taraf (Google)
 * isteği yapılmaz. Kutu yüksekliği sabittir; harita gelince düzen kaymaz.
 */
export function VenueMapFrame({ embedSrc, title }: { embedSrc: string; title: string }): React.JSX.Element {
  const [shown, setShown] = useState(false);
  const frameRef = useRef<HTMLIFrameElement>(null);

  // Düğme yerini haritaya bırakır; odak kaybolmasın diye haritaya taşınır.
  useEffect(() => {
    if (shown) frameRef.current?.focus();
  }, [shown]);

  return (
    <div className="h-[250px] w-full overflow-hidden rounded-[14px] border border-line bg-bg sm:h-[320px]">
      {shown ? (
        <iframe
          ref={frameRef}
          src={embedSrc}
          title={title}
          loading="lazy"
          tabIndex={0}
          referrerPolicy="no-referrer-when-downgrade"
          className="map-dark-filter block h-full w-full border-0"
        />
      ) : (
        <div className="flex h-full flex-col items-center justify-center gap-3 px-5 text-center">
          <Button variant="glass" onClick={() => setShown(true)}>
            Haritayı göster
          </Button>
          <p className="max-w-[46ch] text-xs text-muted">
            Harita, düğmeye bastığınızda Google Haritalar&apos;dan yüklenir.
          </p>
        </div>
      )}
    </div>
  );
}
