import { afterEach, describe, expect, it, vi } from "vitest";
import { sharePdf, type ShareEnv } from "@/features/monitor/share-report";

const file = new File([new Uint8Array([37, 80, 68, 70])], "rapor-gala-2026-12-04.pdf", { type: "application/pdf" });

type Anchor = { href: string; download: string; rel: string; click: ReturnType<typeof vi.fn>; remove: ReturnType<typeof vi.fn> };

function env(over: { navigator?: ShareEnv["navigator"] } = {}) {
  const anchors: Anchor[] = [];
  const append = vi.fn();
  const revoke = vi.fn();
  const environment: ShareEnv = {
    navigator: over.navigator ?? {},
    createObjectURL: vi.fn(() => "blob:fake"),
    revokeObjectURL: revoke,
    createAnchor: () => {
      const a: Anchor = { href: "", download: "", rel: "", click: vi.fn(), remove: vi.fn() };
      anchors.push(a);
      return a as unknown as HTMLAnchorElement;
    },
    appendAnchor: append,
    revokeDelayMs: 50,
  };
  return { environment, anchors, append, revoke };
}

afterEach(() => vi.useRealTimers());

describe("sharePdf", () => {
  it("canShare true: dosya ve başlıkla share çağrılır, indirme yapılmaz", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    const canShare = vi.fn(() => true);
    const { environment, anchors } = env({ navigator: { canShare, share } });
    await expect(sharePdf(file, "Yılbaşı Galası", environment)).resolves.toBe("shared");
    expect(canShare).toHaveBeenCalledWith({ files: [file] });
    expect(share).toHaveBeenCalledWith({ files: [file], title: "Yılbaşı Galası" });
    const arg = share.mock.calls[0]![0] as { files: File[] };
    expect(arg.files[0]!.name).toBe("rapor-gala-2026-12-04.pdf");
    expect(arg.files[0]!.type).toBe("application/pdf");
    expect(anchors).toHaveLength(0);
  });

  it("canShare false: indirme bağlantısı tıklanır, pencere gezinmez, URL sonra iptal edilir", async () => {
    vi.useFakeTimers();
    const share = vi.fn();
    const { environment, anchors, append, revoke } = env({ navigator: { canShare: () => false, share } });
    await expect(sharePdf(file, "t", environment)).resolves.toBe("downloaded");
    expect(share).not.toHaveBeenCalled();
    expect(anchors).toHaveLength(1);
    expect(anchors[0]!.href).toBe("blob:fake");
    expect(anchors[0]!.download).toBe("rapor-gala-2026-12-04.pdf");
    expect(anchors[0]!.rel).toBe("noopener");
    expect(anchors[0]!.click).toHaveBeenCalledTimes(1);
    expect(append).toHaveBeenCalledWith(anchors[0]);
    expect(anchors[0]!.remove).toHaveBeenCalled();
    expect(revoke).not.toHaveBeenCalled();
    vi.advanceTimersByTime(60);
    expect(revoke).toHaveBeenCalledWith("blob:fake");
  });

  it("canShare tanımsız: indirmeye düşer", async () => {
    const { environment, anchors } = env({ navigator: {} });
    await expect(sharePdf(file, "t", environment)).resolves.toBe("downloaded");
    expect(anchors[0]!.click).toHaveBeenCalled();
  });

  it("AbortError (kullanıcı vazgeçti) sessizdir: hata yok, indirme yok", async () => {
    const share = vi.fn().mockRejectedValue(new DOMException("cancelled", "AbortError"));
    const { environment, anchors } = env({ navigator: { canShare: () => true, share } });
    await expect(sharePdf(file, "t", environment)).resolves.toBe("cancelled");
    expect(anchors).toHaveLength(0);
  });

  it("NotAllowedError (jest kaybı): indirmeye düşer", async () => {
    const share = vi.fn().mockRejectedValue(new DOMException("no gesture", "NotAllowedError"));
    const { environment, anchors } = env({ navigator: { canShare: () => true, share } });
    await expect(sharePdf(file, "t", environment)).resolves.toBe("downloaded");
    expect(anchors[0]!.click).toHaveBeenCalled();
  });

  it("diğer hatalar yüzeye çıkar", async () => {
    const share = vi.fn().mockRejectedValue(new Error("boom"));
    const { environment, anchors } = env({ navigator: { canShare: () => true, share } });
    await expect(sharePdf(file, "t", environment)).rejects.toThrow("boom");
    expect(anchors).toHaveLength(0);
  });
});
