"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  type Material,
  type Texture,
} from "three";
import type { DecorElement } from "../schemas";
import type { CameraPreset } from "./venue-3d-layout";

/** Satış sitesi (`satis/src/features/plan/three/scene-data.ts`) ile birebir aynı Diamond ölçek sabitleri. */
export const DIAMOND_PX_PER_METER = 15;
export const DIAMOND_LOCA_FLOOR_Y = 4.35;

export const DIAMOND_PALETTE = {
  background: "#18130f",
  travertine: "#aaa08c",
  cream: "#dfcbb0",
  panel: "#877762",
  trim: "#b99768",
  riser: "#382b22",
  stage: "#211d21",
  glassPanel: "#a89981",
  goldLight: "#f6c78a",
  carpet: "#514941",
  carpetFlecks: ["#6d6255", "#5e5146", "#473e36", "#716659"] as const,
  carpetLine: "#786c5e",
  hemiSky: "#fff1df",
  hemiGround: "#5e4631",
  warmLight: "#fff0d3",
  fillLight: "#d1ddff",
  tableWhite: "#fff9f0",
} as const;

/**
 * Satış sitesi (`satis/src/features/plan/three/scene-data.ts`) ile birebir aynı Diamond eşleşme kuralı:
 * 960×710 tuval + ana sahnenin konumu (349.5, 27.75), genişliği (261) ve dönüşü (0).
 */
export function isDiamondPlan(
  canvas: { width: number; height: number },
  elements: readonly DecorElement[],
): boolean {
  return (
    canvas.width === 960 &&
    canvas.height === 710 &&
    elements.some(
      (d) =>
        d.kind === "stage" &&
        Math.abs(d.width - 261) < 1 &&
        Math.abs(d.x - 349.5) < 1 &&
        Math.abs(d.y - 27.75) < 1 &&
        (d.rotation ?? 0) === 0,
    )
  );
}

/** Diamond tuval pikselini (960×710; sıfır noktası 480,330) metreye çevirir. */
export function diamondToWorld(x: number, y: number): [number, number] {
  return [(x - 480) / DIAMOND_PX_PER_METER, (y - 330) / DIAMOND_PX_PER_METER];
}

/** Satış sitesi (`satis/src/features/plan/three/camera.ts`) ile uyumlu Diamond kamera açıları. */
export function diamondCameraPresets(): CameraPreset[] {
  return [
    { id: "overview", label: "Genel", position: [17, 58, 65], target: [0, 1, 1] },
    { id: "stage", label: "Sahne Önü", position: [0, 8, 10.5], target: [0, 2.12, -17.65] },
    { id: "loca", label: "Loca Balkonu", position: [0, 8.5, 19.3], target: [0, 2.12, -17.65] },
    { id: "top", label: "Üstten", position: [0, 81, 2], target: [0, 1, 1] },
  ];
}

function useDiamondCarpetTexture(): CanvasTexture | null {
  const gl = useThree((s) => s.gl);
  const texture = useMemo(() => {
    if (typeof document === "undefined") return null;
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = DIAMOND_PALETTE.carpet;
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 320; i++) {
      ctx.fillStyle = DIAMOND_PALETTE.carpetFlecks[i % 4]!;
      ctx.fillRect((i * 7919) % 256, (i * i * 167 + i * 3) % 256, 6 + (i % 17), 2 + (i % 8));
    }
    ctx.strokeStyle = DIAMOND_PALETTE.carpetLine;
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.translate((i % 2) * 128 + 64, Math.floor(i / 2) * 128 + 64);
      ctx.rotate(Math.PI / 4);
      ctx.strokeRect(-34, -34, 68, 68);
      ctx.strokeRect(-26, -26, 52, 52);
      ctx.restore();
    }
    const tex = new CanvasTexture(c);
    tex.wrapS = RepeatWrapping;
    tex.wrapT = RepeatWrapping;
    tex.repeat.set(13, 9);
    tex.colorSpace = SRGBColorSpace;
    const maxAniso = gl?.capabilities?.getMaxAnisotropy?.() ?? 1;
    tex.anisotropy = Math.min(4, maxAniso);
    return tex;
  }, [gl]);

  useEffect(() => () => texture?.dispose(), [texture]);
  return texture;
}

function useDiamondScreenTexture(): CanvasTexture | null {
  const texture = useMemo(() => {
    if (typeof document === "undefined") return null;
    const width = 1152;
    const height = 440;
    const c = document.createElement("canvas");
    c.width = width;
    c.height = height;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, "#08142c");
    grad.addColorStop(0.64, "#14345e");
    grad.addColorStop(1, "#0b1831");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = "#cba15e";
    ctx.lineWidth = 2;
    ctx.strokeRect(19, 19, width - 38, height - 38);
    ctx.textAlign = "left";
    ctx.fillStyle = "#f2c67c";
    ctx.font = "bold 33px sans-serif";
    ctx.fillText("MERIT ENTERTAINMENT", 63, 116, 440);
    ctx.fillStyle = "#fff4df";
    ctx.font = "bold 92px Georgia, serif";
    ctx.fillText("Merit Royal Diamond", 63, 290, 1010);
    ctx.fillStyle = "#cba15e";
    ctx.fillRect(64, 323, 156, 3);
    const tex = new CanvasTexture(c);
    tex.colorSpace = SRGBColorSpace;
    return tex;
  }, []);

  useEffect(() => () => texture?.dispose(), [texture]);
  return texture;
}

function buildHall(carpet: Texture | null, screenMap: Texture | null) {
  const scene = new Group();
  const layout = { width: 64, front: -22, back: 20, balcony: 23 };
  const material = (color: string, metalness = 0, roughness = 0.81) =>
    new MeshStandardMaterial({ color, roughness, metalness });
  const palette = {
    travertine: material(DIAMOND_PALETTE.travertine),
    cream: material(DIAMOND_PALETTE.cream),
    panel: material(DIAMOND_PALETTE.panel),
    trim: material(DIAMOND_PALETTE.trim, 0.46),
    riser: material(DIAMOND_PALETTE.riser),
    stage: material(DIAMOND_PALETTE.stage),
    glass: material(DIAMOND_PALETTE.glassPanel, 0.32, 0.32),
    goldLight: new MeshBasicMaterial({ color: DIAMOND_PALETTE.goldLight }),
    screen: new MeshBasicMaterial({ map: screenMap, toneMapped: false }),
  };

  const blocks = new Map<Group, Map<Material, Matrix4[]>>();
  function block(parent: Group, mat: Material, w: number, h: number, d: number, x: number, y: number, z: number) {
    const materials = blocks.get(parent) ?? new Map<Material, Matrix4[]>();
    blocks.set(parent, materials);
    const matrices = materials.get(mat) ?? [];
    materials.set(mat, matrices);
    matrices.push(new Matrix4().makeScale(w, h, d).setPosition(x, y, z));
  }

  const floorWidth = layout.width;
  const floorDepth = layout.back - layout.front;
  const floorCenter = (layout.back + layout.front) / 2;
  block(scene, palette.riser, floorWidth + 0.8, 0.55, floorDepth + 8, 0, -0.47, floorCenter + 2.6);
  block(scene, palette.travertine, floorWidth, 0.2, floorDepth, 0, -0.14, floorCenter);
  const rug = new Mesh(
    new PlaneGeometry(floorWidth - 2.25, floorDepth - 1.55),
    new MeshStandardMaterial({ map: carpet, roughness: 0.81 }),
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0, -0.025, floorCenter);
  scene.add(rug);
  for (const x of [-31.1, 31.1]) block(scene, palette.trim, 0.12, 0.032, floorDepth - 1, x, -0.015, floorCenter);
  block(scene, palette.trim, 62, 0.032, 0.14, 0, -0.015, 19.45);

  function buildWall(x: number, z: number, angle: number, width: number, bays: number, doors: boolean) {
    const wall = new Group();
    wall.position.set(x, 0, z);
    wall.rotation.y = angle;
    scene.add(wall);
    block(wall, palette.panel, width, 7.75, 0.42, 0, 3.8, 0);
    for (const height of [0.23, 3.4, 7.57]) block(wall, palette.cream, width, 0.27, 0.76, 0, height, 0.3);
    const spacing = width / bays;
    for (let i = 0; i <= bays; i++) {
      const at = i * spacing - width / 2;
      block(wall, palette.cream, 0.43, 7.3, 0.55, at, 3.75, 0.37);
      block(wall, palette.trim, 0.12, 4.7, 0.06, at, 4.4, 0.675);
      block(wall, palette.cream, 0.66, 0.23, 0.75, at, 7.32, 0.44);
      if (i === bays) continue;
      const center = at + spacing / 2;
      block(
        wall,
        doors && i % 4 === 0 ? palette.stage : palette.travertine,
        spacing * 0.74,
        2.35,
        0.1,
        center,
        1.58,
        0.25,
      );
      block(wall, palette.glass, spacing * 0.56, 2.4, 0.09, center, 5.31, 0.26);
      block(wall, palette.trim, spacing * 0.62, 0.11, 0.15, center, 4.07, 0.31);
      if (i % 2 === 0) block(wall, palette.goldLight, 0.18, 0.47, 0.16, center, 3.3, 0.56);
    }
    return wall;
  }

  const walls = [
    buildWall(0, layout.front, 0, 64, 13, false),
    buildWall(-32, -0.8, Math.PI / 2, 42, 8, true),
    buildWall(32, -0.8, -Math.PI / 2, 42, 8, true),
    buildWall(0, layout.balcony + 2.25, Math.PI, 64, 12, true),
  ] as const;

  const stage = new Group();
  scene.add(stage);
  block(stage, palette.stage, 15.6, 6.25, 0.35, 0, 3.6, -20.35);
  const screen = new Mesh(new PlaneGeometry(13.9, 5.25), palette.screen);
  screen.position.set(0, 3.56, -20.1);
  stage.add(screen);
  block(stage, palette.stage, 16.7, 0.26, 0.42, 0, 6.65, -19.89);
  for (const x of [-8, -6, -4, -2, 0, 2, 4, 6, 8])
    block(stage, palette.goldLight, 0.27, 0.14, 0.25, x, 6.43, -19.63);
  for (const x of [-8.06, 8.06]) {
    block(stage, palette.stage, 0.55, 2.4, 0.63, x, 4.9, -19.39);
    for (const y of [4.15, 4.75, 5.35]) block(stage, palette.panel, 0.44, 0.05, 0.65, x, y, -19.35);
  }
  for (const wall of [walls[1], walls[2]]) {
    block(wall, palette.stage, 13.1, 5.1, 0.4, 0, 4.18, 0.56);
    block(wall, palette.trim, 12.85, 4.86, 0.09, 0, 4.18, 0.79);
    const sideScreen = new Mesh(new PlaneGeometry(12.6, 4.64), palette.screen);
    sideScreen.position.set(0, 4.18, 0.85);
    wall.add(sideScreen);
  }

  block(scene, palette.riser, 10, 0.56, 4.65, 1.4, 0.28, 15.85);
  block(scene, palette.glass, 8, 0.14, 2.7, 1.4, 0.62, 15.85);

  const balcony = new Group();
  scene.add(balcony);
  block(balcony, palette.cream, 62.9, 0.75, 5.8, 0, 3.94, 21.7);
  block(balcony, palette.trim, 62.9, 0.12, 0.18, 0, 4.19, 18.9);
  block(balcony, palette.panel, 62.5, 0.09, 5.55, 0, 4.34, 21.75);

  const roof = new Group();
  scene.add(roof);
  block(roof, palette.cream, 64, 0.3, 46, 0, 7.85, 0.5);
  for (const x of [-22.8, -8, 8, 22.8]) block(roof, palette.trim, 0.13, 0.16, 40, x, 7.61, 0);
  for (const z of [-16, -5, 7, 17]) block(roof, palette.trim, 60, 0.16, 0.13, 0, 7.61, z);
  const hanging = new Group();
  scene.add(hanging);
  const chandelier = new CylinderGeometry(0.85, 0.44, 0.38, 14);
  for (const [x, z] of [
    [0, -9],
    [-17, -4],
    [17, -4],
    [-17, 10],
    [17, 10],
    [0, 14],
  ] as const) {
    block(hanging, palette.trim, 0.04, 0.62, 0.04, x, 7.3, z);
    const lamp = new Mesh(chandelier, palette.goldLight);
    lamp.position.set(x, 6.84, z);
    hanging.add(lamp);
    block(hanging, palette.trim, 1.42, 0.07, 0.2, x, 6.98, z);
  }

  const box = new BoxGeometry();
  for (const [group, materials] of blocks) {
    for (const [mat, matrices] of materials) {
      const mesh = new InstancedMesh(box, mat, matrices.length);
      matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      group.add(mesh);
    }
  }

  function dispose() {
    const geometries = new Set<Mesh["geometry"]>();
    const materials = new Set<Material>();
    scene.traverse((obj) => {
      if (!(obj instanceof Mesh)) return;
      geometries.add(obj.geometry);
      materials.add(obj.material);
      if (obj instanceof InstancedMesh) obj.dispose();
    });
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  }

  return { scene, walls, roof, hanging, dispose };
}

/** Satış sitesi (`satis/src/features/plan/three/diamond-hall.tsx`) ile birebir MERR Royal Diamond 3B salonu. */
export function DiamondHall() {
  const root = useRef<Group>(null);
  const hall = useRef<ReturnType<typeof buildHall> | null>(null);
  const carpet = useDiamondCarpetTexture();
  const screenMap = useDiamondScreenTexture();

  useLayoutEffect(() => {
    const parent = root.current!;
    const model = buildHall(carpet, screenMap);
    hall.current = model;
    parent.add(model.scene);
    return () => {
      parent.remove(model.scene);
      model.dispose();
      hall.current = null;
    };
  }, [carpet, screenMap]);

  useFrame(({ camera }) => {
    const model = hall.current;
    if (!model) return;
    const { x, y, z } = camera.position;
    const [back, left, right, front] = model.walls;
    back.visible = z > -21;
    left.visible = x > -19;
    right.visible = x < 19;
    front.visible = z < 17;
    const inside = y < 7.6 && Math.abs(x) < 31 && z < 24 && z > -22;
    model.hanging.visible = inside;
    model.roof.visible = inside;
  });

  return <group ref={root} />;
}

export function DiamondLights() {
  return (
    <>
      <hemisphereLight args={[DIAMOND_PALETTE.hemiSky, DIAMOND_PALETTE.hemiGround, 2.15]} />
      <directionalLight color={DIAMOND_PALETTE.warmLight} position={[-8, 22, 6]} intensity={2.3} />
      <directionalLight color={DIAMOND_PALETTE.fillLight} position={[9, 13, -24]} intensity={0.65} />
    </>
  );
}

/** Diamond 2. kat loca bölmeleri, ön korkuluk, pirinç küpeşte ve arka sehpa (satis/ballroom.tsx ile aynı). */
export function DiamondLocaDividers({
  locas,
}: {
  locas: readonly { key: string; x: number; z: number; width: number; depth: number; rot: number }[];
}) {
  const materials = useMemo(() => {
    const creamMat = new MeshStandardMaterial({ color: DIAMOND_PALETTE.cream, roughness: 0.6, metalness: 0.08, side: DoubleSide });
    const trimMat = new MeshStandardMaterial({ color: DIAMOND_PALETTE.trim, roughness: 0.28, metalness: 0.82 });
    const travertineMat = new MeshStandardMaterial({ color: DIAMOND_PALETTE.travertine, roughness: 0.81, metalness: 0.05 });
    return { creamMat, trimMat, travertineMat };
  }, []);

  useEffect(
    () => () => {
      materials.creamMat.dispose();
      materials.trimMat.dispose();
      materials.travertineMat.dispose();
    },
    [materials],
  );

  if (locas.length === 0) return null;

  return (
    <group>
      {locas.map((t) => {
        const w = Math.max(2.4, t.width);
        const d = Math.max(2.2, t.depth);
        const railZ = -d / 2 - 0.25;
        return (
          <group key={t.key} position={[t.x, DIAMOND_LOCA_FLOOR_Y, t.z]} rotation={[0, t.rot, 0]}>
            <mesh position={[0, 0.31, railZ]} material={materials.creamMat}>
              <boxGeometry args={[w + 0.07, 0.56, 0.24]} />
            </mesh>
            <mesh position={[0, 0.61, railZ]} material={materials.trimMat}>
              <boxGeometry args={[w + 0.15, 0.07, 0.28]} />
            </mesh>
            <mesh position={[-w / 2 - 0.08, 0.43, -0.08]} material={materials.creamMat}>
              <boxGeometry args={[0.12, 0.83, d + 0.1]} />
            </mesh>
            <mesh position={[0, 0.31, d / 2 - 0.57]} material={materials.travertineMat}>
              <boxGeometry args={[Math.min(1.15, w * 0.35), 0.49, 0.52]} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}
