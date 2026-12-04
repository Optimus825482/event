// @vitest-environment jsdom
// Venue3DScene `<Canvas>` ayarları: `lowPower` verilmeyen mevcut kullanıcılar (kroki değiştirici, önizlemeler) birebir
// aynı kalır; `lowPower` iPhone güvenli kipini açar. three/R3F çizimi jsdom'da yok: Canvas özellikleri yakalanır.
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const captured = vi.hoisted(() => ({ canvas: [] as Array<Record<string, unknown>> }));

vi.mock("@react-three/fiber", () => ({
  Canvas: (props: Record<string, unknown>) => {
    captured.canvas.push(props);
    return null;
  },
  useThree: () => undefined,
  useFrame: () => undefined,
}));
vi.mock("@react-three/drei", () => ({
  Billboard: () => null,
  OrbitControls: () => null,
  Text: () => null,
  useTexture: () => null,
}));

import Venue3DScene from "@/features/venue/components/venue-3d-scene";

const base = { tables: [], elements: [], lines: [], canvas: { width: 1000, height: 800 } };
const lastCanvas = () => captured.canvas.at(-1)!;

afterEach(() => {
  cleanup();
  captured.canvas.length = 0;
});

describe("Venue3DScene canvas ayarları", () => {
  it("varsayılan yol değişmez: sürekli çizim, gölge, korunan tampon, ekran görüntüsü, bağlam dinleyicisi yok", () => {
    render(<Venue3DScene {...base} />);
    const props = lastCanvas();
    expect(props.frameloop).toBe("always");
    expect(props.shadows).toBe(true);
    expect(props.dpr).toEqual([1, 2]);
    expect(props.gl).toEqual({ antialias: true, preserveDrawingBuffer: true, toneMappingExposure: 1.15 });
    expect(props.onCreated).toBeUndefined();
    expect(screen.getByRole("button", { name: "Ekran görüntüsü" })).toBeTruthy();
    expect(screen.getByText(/Sol tık \+ sürükle: Döndür/)).toBeTruthy();
  });

  it("lowPower: istek üzerine çizim, gölge ve kenar yumuşatma kapalı, dpr ≤ 2, ekran görüntüsü yok", () => {
    render(<Venue3DScene {...base} lowPower />);
    const props = lastCanvas();
    expect(props.frameloop).toBe("demand");
    expect(props.shadows).toBe(false);
    expect(props.dpr).toEqual([1, 2]);
    expect(props.gl).toEqual({ antialias: false, preserveDrawingBuffer: false, powerPreference: "low-power", toneMappingExposure: 1.15 });
    expect(screen.queryByRole("button", { name: "Ekran görüntüsü" })).toBeNull();
    expect(screen.getByText(/Tek parmak: Döndür/)).toBeTruthy();
  });

  it("webglcontextlost: varsayılan engellenir ve onContextLost çağrılır", () => {
    const onContextLost = vi.fn();
    render(<Venue3DScene {...base} lowPower onContextLost={onContextLost} />);
    const onCreated = lastCanvas().onCreated as (state: { gl: { domElement: HTMLCanvasElement } }) => void;
    expect(typeof onCreated).toBe("function");
    const domElement = document.createElement("canvas");
    onCreated({ gl: { domElement } });
    const event = new Event("webglcontextlost", { cancelable: true });
    domElement.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(onContextLost).toHaveBeenCalledTimes(1);
  });
});
