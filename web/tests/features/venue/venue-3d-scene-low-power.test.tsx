// @vitest-environment jsdom
// Venue3DScene `<Canvas>` ayarları: `lowPower` verilmeyen mevcut kullanıcılar (kroki değiştirici, önizlemeler) birebir
// aynı kalır; `lowPower` iPhone güvenli kipini açar. three/R3F çizimi jsdom'da yok: Canvas özellikleri yakalanır.
import { cleanup, render, screen, within } from "@testing-library/react";
import { Children, isValidElement, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const captured = vi.hoisted(() => ({
  canvas: [] as Array<Record<string, unknown>>,
  three: { gl: { domElement: null as unknown as HTMLCanvasElement }, invalidate: () => undefined },
}));

vi.mock("@react-three/fiber", () => ({
  Canvas: (props: Record<string, unknown>) => {
    captured.canvas.push(props);
    return null;
  },
  useThree: (select: (s: typeof captured.three) => unknown) => select(captured.three),
  useFrame: () => undefined,
}));
vi.mock("@react-three/drei", () => ({
  Billboard: () => null,
  OrbitControls: () => null,
  Text: () => null,
  useTexture: () => null,
}));

import Venue3DScene, { WebGLContextGuard } from "@/features/venue/components/venue-3d-scene";

const base = { tables: [], elements: [], lines: [], canvas: { width: 1000, height: 800 } };
const lastCanvas = () => captured.canvas.at(-1)!;
const canvasChildTypes = () => Children.toArray(lastCanvas().children as ReactNode).flatMap((c) => (isValidElement(c) ? [c.type] : []));

afterEach(() => {
  cleanup();
  captured.canvas.length = 0;
});

describe("Venue3DScene canvas ayarları", () => {
  it("varsayılan yol değişmez: sürekli çizim, gölge, korunan tampon, ekran görüntüsü, bağlam koruyucusu yok", () => {
    render(<Venue3DScene {...base} />);
    const props = lastCanvas();
    expect(props.frameloop).toBe("always");
    expect(props.shadows).toBe(true);
    expect(props.dpr).toEqual([1, 2]);
    expect(props.gl).toEqual({ antialias: true, preserveDrawingBuffer: true, toneMappingExposure: 1.15 });
    expect(props.onCreated).toBeUndefined();
    expect(canvasChildTypes()).not.toContain(WebGLContextGuard);
    expect(screen.getByRole("button", { name: "Ekran görüntüsü" })).toBeTruthy();
    expect(screen.getByText(/Sol tık \+ sürükle: Döndür/)).toBeTruthy();
  });

  it("lowPower: istek üzerine çizim, gölge ve kenar yumuşatma kapalı, dpr ≤ 2, ekran görüntüsü yok, koruyucu var", () => {
    render(<Venue3DScene {...base} lowPower />);
    const props = lastCanvas();
    expect(props.frameloop).toBe("demand");
    expect(props.shadows).toBe(false);
    expect(props.dpr).toEqual([1, 2]);
    expect(props.gl).toEqual({ antialias: false, preserveDrawingBuffer: false, powerPreference: "low-power", toneMappingExposure: 1.15 });
    expect(canvasChildTypes()).toContain(WebGLContextGuard);
    expect(screen.queryByRole("button", { name: "Ekran görüntüsü" })).toBeNull();
    expect(screen.getByText(/Tek parmak: Döndür/)).toBeTruthy();
  });

  it("kamera açısı düğmeleri: lowPower'da en az 44 px, varsayılanda bugünkü sınıf", () => {
    render(<Venue3DScene {...base} lowPower />);
    const phone = within(screen.getByRole("group", { name: "Kamera açıları" })).getAllByRole("button");
    expect(phone.length).toBeGreaterThan(0);
    for (const b of phone) expect(b.className).toContain("min-h-11");
    cleanup();

    render(<Venue3DScene {...base} />);
    const desktop = within(screen.getByRole("group", { name: "Kamera açıları" })).getAllByRole("button");
    for (const b of desktop) {
      expect(b.className).not.toContain("min-h-11");
      expect(b.className).toContain("py-1.5 text-xs");
    }
  });
});

describe("WebGLContextGuard", () => {
  function mount(onContextLost: () => void) {
    const domElement = document.createElement("canvas");
    captured.three.gl.domElement = domElement;
    const view = render(<WebGLContextGuard onContextLost={onContextLost} />);
    return { domElement, view };
  }
  const lose = (el: HTMLCanvasElement) => {
    const event = new Event("webglcontextlost", { cancelable: true });
    el.dispatchEvent(event);
    return event;
  };

  it("bağlı iken gerçek kayıp: varsayılan engellenir, onContextLost çağrılır", () => {
    const onContextLost = vi.fn();
    const { domElement } = mount(onContextLost);
    expect(lose(domElement).defaultPrevented).toBe(true);
    expect(onContextLost).toHaveBeenCalledTimes(1);
  });

  it("söküldükten sonra (R3F forceContextLoss) gelen olay onContextLost çağırmaz", () => {
    const onContextLost = vi.fn();
    const { domElement, view } = mount(onContextLost);
    view.unmount();
    lose(domElement);
    expect(onContextLost).not.toHaveBeenCalled();
  });

  it("en güncel geri çağrıyı kullanır", () => {
    const first = vi.fn();
    const second = vi.fn();
    const { domElement, view } = mount(first);
    view.rerender(<WebGLContextGuard onContextLost={second} />);
    lose(domElement);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });
});
