// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { LiveIndicator } from "@/features/monitor/components/live-indicator";
import type { LiveStatus } from "@/features/monitor/live-controller";

afterEach(cleanup);

describe("LiveIndicator", () => {
  it.each([
    ["live", "Canlı"],
    ["connecting", "Yeniden bağlanıyor"],
    ["reconnecting", "Yeniden bağlanıyor"],
    ["polling", "Son güncelleme 14:05"],
    ["offline", "Çevrimdışı — son güncelleme 14:05"],
  ] as const)("%s", (status, text) => {
    render(<LiveIndicator status={status} lastUpdatedAt="2026-12-04T12:05:00Z" />);
    expect(screen.getByRole("status")).toHaveTextContent(text);
  });

  it("son güncelleme yoksa saat kısmı yazılmaz", () => {
    render(<LiveIndicator status="offline" lastUpdatedAt={null} />);
    expect(screen.getByRole("status")).toHaveTextContent(/^Çevrimdışı$/);
  });

  it("her durumun kendi simgesi var (renge bağlı değil), simge ekran okuyucudan gizli", () => {
    const icons = new Set<string>();
    for (const status of ["live", "reconnecting", "polling", "offline"] as LiveStatus[]) {
      const { container, unmount } = render(<LiveIndicator status={status} lastUpdatedAt="2026-12-04T12:05:00Z" />);
      const svg = container.querySelector("svg");
      expect(svg).not.toBeNull();
      expect(svg).toHaveAttribute("aria-hidden", "true");
      icons.add(svg!.getAttribute("class") ?? "");
      expect(screen.getByRole("status")).toHaveAttribute("data-status", status);
      unmount();
    }
    expect(icons.size).toBe(4);
  });

  it("yeniden bağlanma dönmesi azaltılmış harekette kapalıdır", () => {
    const { container } = render(<LiveIndicator status="reconnecting" lastUpdatedAt={null} />);
    const svg = container.querySelector("svg")!;
    expect(svg.getAttribute("class")).toContain("motion-safe:animate-spin");
    expect(svg.getAttribute("class")).not.toMatch(/(^|\s)animate-spin/);
  });
});
