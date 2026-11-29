// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { refreshMock, enhanceMock } = vi.hoisted(() => ({
  refreshMock: vi.fn(),
  enhanceMock: vi.fn(),
}));

vi.mock("@/features/sales-site/actions", () => ({
  enhanceSiteImageAction: enhanceMock,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: refreshMock }) }));
vi.mock("@/components/ui/toast", () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));

import { ImageStudio } from "@/features/sales-site/components/image-studio";

afterEach(cleanup);

beforeEach(() => {
  enhanceMock.mockReset();
  refreshMock.mockReset();
});

const EVENT = "11111111-1111-4111-8111-111111111111";
const WEBP = "event/00000000-0000-4000-8000-000000000001.webp";

function renderStudio() {
  render(<ImageStudio eventId={EVENT} slot="cover" label="Kapak görseli" path={WEBP} />);
  fireEvent.click(screen.getByRole("button", { name: "Düzenle" }));
}

function preview(): HTMLImageElement {
  return screen.getByRole("img", { name: "Kapak görseli önizleme" }) as HTMLImageElement;
}

function slider(label: string): HTMLInputElement {
  return screen.getByLabelText(label) as HTMLInputElement;
}

describe("ImageStudio", () => {
  it("önizleme src ve slider varsayılanları 100'dür", () => {
    renderStudio();
    const img = preview();
    expect(img.getAttribute("src")).toBe(`/api/uploads/${WEBP}`);
    expect(img.style.filter).toContain("brightness(100%)");
    expect(img.style.filter).toContain("saturate(100%)");
    expect(img.style.filter).toContain("contrast(100%)");
    for (const label of ["Parlaklık", "Kontrast", "Doygunluk", "Keskinlik"]) {
      expect(slider(label).value).toBe("100");
    }
  });

  it("slider değişiklikleri CSS filtresine yansır", () => {
    renderStudio();
    fireEvent.change(slider("Parlaklık"), { target: { value: "130" } });
    fireEvent.change(slider("Kontrast"), { target: { value: "90" } });
    fireEvent.change(slider("Doygunluk"), { target: { value: "80" } });
    const filter = preview().style.filter;
    expect(filter).toContain("brightness(130%)");
    expect(filter).toContain("contrast(90%)");
    expect(filter).toContain("saturate(80%)");
    expect(screen.getByText("130")).toBeTruthy();
  });

  it("döndürme düğmeleri 90'ar derece çevirir", () => {
    renderStudio();
    fireEvent.click(screen.getByRole("button", { name: "Sağa döndür" }));
    expect(preview().style.transform).toBe("rotate(90deg)");
    fireEvent.click(screen.getByRole("button", { name: "Sağa döndür" }));
    expect(preview().style.transform).toBe("rotate(180deg)");
    fireEvent.click(screen.getByRole("button", { name: "Sola döndür" }));
    expect(preview().style.transform).toBe("rotate(90deg)");
    expect(screen.getByText("90°")).toBeTruthy();
  });

  it("Sıfırla tüm değerleri başa alır", () => {
    renderStudio();
    fireEvent.change(slider("Parlaklık"), { target: { value: "140" } });
    fireEvent.click(screen.getByRole("button", { name: "Sağa döndür" }));
    fireEvent.click(screen.getByRole("button", { name: "Sıfırla" }));
    expect(slider("Parlaklık").value).toBe("100");
    expect(preview().style.transform).toBe("rotate(0deg)");
  });

  it("Kaydet eylemi beklenen yolla çağırır, kapatır ve sayfayı yeniler", async () => {
    enhanceMock.mockResolvedValue({ ok: true, data: { slot: "cover", path: WEBP } });
    renderStudio();
    fireEvent.change(slider("Parlaklık"), { target: { value: "120" } });
    fireEvent.change(slider("Keskinlik"), { target: { value: "140" } });
    fireEvent.click(screen.getByRole("button", { name: "Kaydet" }));

    await waitFor(() =>
      expect(enhanceMock).toHaveBeenCalledWith({
        eventId: EVENT,
        slot: "cover",
        expectedPath: WEBP,
        params: { brightness: 120, saturation: 100, contrast: 100, sharpen: 140, rotate: 0 },
      }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(refreshMock).toHaveBeenCalled();
  });

  it("eylem başarısızsa hata gösterir ve modal açık kalır", async () => {
    enhanceMock.mockResolvedValue({
      ok: false,
      code: "conflict",
      message: "Görsel değişmiş; sayfayı yenileyip tekrar deneyin",
    });
    renderStudio();
    fireEvent.click(screen.getByRole("button", { name: "Kaydet" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("Görsel değişmiş; sayfayı yenileyip tekrar deneyin");
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(refreshMock).not.toHaveBeenCalled();
  });
});
