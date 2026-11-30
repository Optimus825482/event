export type CihazTuru = "mobile" | "tablet" | "desktop";

const MOBIL_UST_SINIR = 768;
const TABLET_UST_SINIR = 1024;
/** Yatay tutulan tabletler (ör. 1180/1366 px) dokunmatik işaretçiyle ayırt edilir. */
const DOKUNMATIK_TABLET_UST_SINIR = 1367;

/** Cihaz türü yalnızca görünüm genişliği ve işaretçi türünden çıkarılır; User-Agent okunmaz. */
export function cihazTuru({ width, coarse }: { width: number; coarse: boolean }): CihazTuru {
  if (width < MOBIL_UST_SINIR) return "mobile";
  if (width < TABLET_UST_SINIR) return "tablet";
  if (coarse && width < DOKUNMATIK_TABLET_UST_SINIR) return "tablet";
  return "desktop";
}

/** Tarayıcıdan okur (yalnızca istemcide çağrılır). */
export function okuCihaz(): CihazTuru {
  let coarse = false;
  try {
    coarse = window.matchMedia("(pointer: coarse)").matches;
  } catch {
    coarse = false;
  }
  return cihazTuru({ width: window.innerWidth, coarse });
}
