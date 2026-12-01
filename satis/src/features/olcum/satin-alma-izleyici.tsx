"use client";

import { useEffect } from "react";
import { izle } from "./izle";
import { tarayicidaOlcumYapilir } from "./karar";
import { satinAlmaIlkMi } from "./satin-alma";

/**
 * Ödenmiş bilet sayfasında anonim `purchase` olayını gönderir: sipariş başına en çok bir kez
 * (sekme oturumu boyunca). Sipariş anahtarı gönderilmez; çıktı üretmez.
 */
export function SatinAlmaIzleyici(props: { eventId: string; siparisAnahtari: string }): null {
  const { eventId, siparisAnahtari } = props;
  useEffect(() => {
    try {
      if (!tarayicidaOlcumYapilir()) return;
      if (!satinAlmaIlkMi(() => window.sessionStorage, siparisAnahtari)) return;
      izle("purchase", eventId);
    } catch {
      // Ölçüm hatası kullanıcıya yansımaz.
    }
  }, [eventId, siparisAnahtari]);
  return null;
}
