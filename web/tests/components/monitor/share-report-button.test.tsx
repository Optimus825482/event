// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ShareReportButton } from "@/features/monitor/components/share-report-button";

const share = vi.fn();
const canShare = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(new Blob(["%PDF-1.4"], { type: "application/pdf" }), { status: 200 })));
  Object.assign(navigator, { share, canShare });
  share.mockReset().mockResolvedValue(undefined);
  canShare.mockReset().mockReturnValue(true);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const view = () => render(<ShareReportButton eventId="E1" fileName="rapor-gala-2026-12-04.pdf" title="Gala" />);

describe("ShareReportButton", () => {
  it("hazırlanırken kapalı ve ilerleme gösterir; sayfa açılınca PDF'i getirir", async () => {
    view();
    const button = screen.getByRole("button");
    expect(button).toBeDisabled();
    expect(button).toHaveTextContent("PDF hazırlanıyor");
    await waitFor(() => expect(button).toBeEnabled());
    expect(button).toHaveTextContent("PDF paylaş");
    expect(fetch).toHaveBeenCalledWith("/api/oms/events/E1/report.pdf", expect.objectContaining({ credentials: "same-origin" }));
  });

  it("tıklayınca ağ beklemeden dosyayla paylaşır", async () => {
    view();
    const button = await screen.findByRole("button", { name: "PDF paylaş" });
    await waitFor(() => expect(button).toBeEnabled());
    const calls = vi.mocked(fetch).mock.calls.length;
    fireEvent.click(button);
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    const arg = share.mock.calls[0]![0] as { files: File[]; title: string };
    expect(arg.files[0]!.name).toBe("rapor-gala-2026-12-04.pdf");
    expect(arg.files[0]!.type).toBe("application/pdf");
    expect(arg.title).toBe("Gala");
    expect(vi.mocked(fetch).mock.calls.length).toBe(calls);
  });

  it("kullanıcı vazgeçerse (AbortError) hata göstermez", async () => {
    share.mockRejectedValue(new DOMException("x", "AbortError"));
    view();
    const button = await screen.findByRole("button", { name: "PDF paylaş" });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    await waitFor(() => expect(share).toHaveBeenCalled());
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("başka paylaşım hatasında Türkçe mesaj gösterir", async () => {
    share.mockRejectedValue(new Error("boom"));
    view();
    const button = await screen.findByRole("button", { name: "PDF paylaş" });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    expect(await screen.findByRole("alert")).toHaveTextContent("PDF paylaşılamadı");
  });

  it("PDF getirilemezse mesaj ve 'Yeniden dene' çıkar", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response("x", { status: 500 }));
    view();
    expect(await screen.findByRole("alert")).toHaveTextContent("PDF hazırlanamadı");
    expect(screen.getByRole("button")).toHaveTextContent("Yeniden dene");
  });
});

describe("ShareReportButton yarış", () => {
  it("aborted/yarışta geçersiz kalan çekim tutulan dosyayı ezmez", async () => {
    vi.useFakeTimers();
    const resolvers: ((r: Response) => void)[] = [];
    vi.mocked(fetch).mockImplementation(() => new Promise<Response>((res) => resolvers.push(res)));
    render(<ShareReportButton eventId="E1" fileName="a.pdf" title="t" version="v1" generatedAt="2026-12-04T10:00:00.000Z" />);
    await act(async () => { await vi.advanceTimersByTimeAsync(5 * 60_000 + 10); });
    expect(resolvers).toHaveLength(2);
    await act(async () => {
      resolvers[1]!(new Response("NEWPDF"));
      await vi.advanceTimersByTimeAsync(0);
    });
    await act(async () => {
      resolvers[0]!(new Response("old"));
      await vi.advanceTimersByTimeAsync(0);
    });
    fireEvent.click(screen.getByRole("button", { name: "PDF paylaş" }));
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    const arg = share.mock.calls[0]![0] as { files: File[] };
    expect(arg.files[0]!.size).toBe(6);
    vi.useRealTimers();
  });
});
