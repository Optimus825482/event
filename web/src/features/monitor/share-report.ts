import { OmsAuthError, OmsHttpError } from "./client-fetch";
import { OMS_API_PATH } from "./constants";

export const PDF_MIME = "application/pdf";

export type ShareOutcome = "shared" | "downloaded" | "cancelled";

/** Tarayıcı bağımlılıkları; testte enjekte edilir. */
export type ShareEnv = {
  navigator: { canShare?: (data: ShareData) => boolean; share?: (data: ShareData) => Promise<void> };
  createObjectURL: (blob: Blob) => string;
  revokeObjectURL: (url: string) => void;
  createAnchor: () => HTMLAnchorElement;
  appendAnchor: (anchor: HTMLAnchorElement) => void;
  /** İndirme başladıktan sonra blob adresi bu süre sonra serbest bırakılır. */
  revokeDelayMs: number;
};

export function browserShareEnv(): ShareEnv {
  return {
    navigator,
    createObjectURL: (blob) => URL.createObjectURL(blob),
    revokeObjectURL: (url) => URL.revokeObjectURL(url),
    createAnchor: () => document.createElement("a"),
    appendAnchor: (anchor) => document.body.appendChild(anchor),
    revokeDelayMs: 10_000,
  };
}

/**
 * İndirme yedeği: `a[download]` tıklanır. Pencere başka adrese GİTMEZ (ana ekran uygulamasında PDF'e gitmek
 * kullanıcıyı geri düğmesiz bırakır), ekran olduğu gibi kalır. Blob adresi gecikmeyle serbest bırakılır.
 */
function download(file: File, env: ShareEnv): void {
  const url = env.createObjectURL(file);
  const anchor = env.createAnchor();
  anchor.href = url;
  anchor.download = file.name;
  anchor.rel = "noopener";
  env.appendAnchor(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => env.revokeObjectURL(url), env.revokeDelayMs);
}

/**
 * Hazır PDF dosyasını paylaşır: dosya paylaşımı destekleniyorsa paylaşım sayfası, değilse indirme.
 * Kullanıcı vazgeçtiyse (`AbortError`) sessizce "cancelled" döner. Jest kaybı (`NotAllowedError`) indirmeye düşer;
 * diğer hatalar çağırana atılır.
 */
export async function sharePdf(file: File, title: string, env: ShareEnv = browserShareEnv()): Promise<ShareOutcome> {
  const nav = env.navigator;
  if (typeof nav.share === "function" && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title });
      return "shared";
    } catch (error) {
      const name = typeof error === "object" && error !== null && "name" in error ? String((error as { name: unknown }).name) : "";
      if (name === "AbortError") return "cancelled";
      if (name !== "NotAllowedError") throw error;
    }
  }
  download(file, env);
  return "downloaded";
}

export function reportPdfUrl(eventId: string): string {
  return `${OMS_API_PATH}/events/${encodeURIComponent(eventId)}/report.pdf`;
}

/** PDF'i getirip `File` yapar (401 → `OmsAuthError`, diğer hata → `OmsHttpError`). */
export async function fetchReportPdfFile(eventId: string, fileName: string, signal?: AbortSignal): Promise<File> {
  const response = await fetch(reportPdfUrl(eventId), { credentials: "same-origin", cache: "no-store", signal });
  if (response.status === 401) throw new OmsAuthError();
  if (!response.ok) throw new OmsHttpError(response.status, `PDF alınamadı (${response.status})`);
  const blob = await response.blob();
  return new File([blob], fileName, { type: PDF_MIME });
}
