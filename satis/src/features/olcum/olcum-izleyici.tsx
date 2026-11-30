"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { sayfaIzle } from "./izle";

/** Rota değişiminde anonim sayfa olayını kuyruğa alır; çıktı üretmez. */
export function OlcumIzleyici(): null {
  const pathname = usePathname();
  useEffect(() => {
    sayfaIzle(pathname);
  }, [pathname]);
  return null;
}
