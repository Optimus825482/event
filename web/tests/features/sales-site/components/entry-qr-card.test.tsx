// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { EntryQrCard } from "@/features/sales-site/components/entry-qr-card";

afterEach(cleanup);

describe("EntryQrCard", () => {
  it("QR görselini, açıklamayı ve indirme bağlantısını gösterir", () => {
    render(<EntryQrCard qrSrc="data:image/png;base64,AA==" url="https://app.example.test/masam" />);
    expect(screen.getByRole("img", { name: "Masamı bul giriş QR kodu" })).toBeInTheDocument();
    expect(screen.getByText(/salon girişindeki bu QR/)).toBeInTheDocument();
    expect(screen.getByText("https://app.example.test/masam")).toBeInTheDocument();
    const download = screen.getByRole("link", { name: /QR'ı indir/ });
    expect(download).toHaveAttribute("href", "data:image/png;base64,AA==");
    expect(download).toHaveAttribute("download", "masami-bul-qr.png");
  });
});
