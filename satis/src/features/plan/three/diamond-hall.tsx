"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useRef } from "react";
import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  type Material,
  type Texture,
} from "three";
import { useCarpetTexture } from "./ballroom";
import { useScreenTexture } from "./screen";
import { BALLROOM } from "./palette";

// MERR royal-demo/hall.js: sabit mimari, metre cinsinden. Satılabilir birimler ayrı çizilir.
function buildHall(carpet: Texture | null, artwork: Texture | null) {
  const scene = new Group();
  const layout = { width: 64, front: -22, back: 20, balcony: 23 };
  const material = (color: string, metalness = 0, roughness = 0.81) =>
    new MeshStandardMaterial({ color, roughness, metalness });
  const palette = {
    travertine: material(BALLROOM.travertine),
    cream: material(BALLROOM.cream),
    panel: material(BALLROOM.panel),
    trim: material(BALLROOM.trim, 0.46),
    riser: material(BALLROOM.riser),
    stage: material(BALLROOM.stage),
    glass: material(BALLROOM.glassPanel, 0.32, 0.32),
    goldLight: new MeshBasicMaterial({ color: BALLROOM.goldLight }),
    screen: new MeshBasicMaterial({ map: artwork, toneMapped: false }),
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

  const walls = [
    buildWall(0, layout.front, 0, 64, 13, false),
    buildWall(-32, -0.8, Math.PI / 2, 42, 8, true),
    buildWall(32, -0.8, -Math.PI / 2, 42, 8, true),
    buildWall(0, layout.balcony + 2.25, Math.PI, 64, 12, true),
  ] as const;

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
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((mat) => mat.dispose());
  }
  return { scene, walls, roof, hanging, dispose };
}

export function DiamondHall({
  title,
  artworkUrl,
  pov,
}: {
  title?: string;
  artworkUrl?: string | null;
  pov: boolean;
}) {
  const root = useRef<Group>(null);
  const hall = useRef<ReturnType<typeof buildHall> | null>(null);
  const invalidate = useThree((state) => state.invalidate);
  const carpet = useCarpetTexture(13, 9);
  const artwork = useScreenTexture(title || "Merit Entertainment", artworkUrl);
  useLayoutEffect(() => {
    const parent = root.current!;
    const model = buildHall(carpet, artwork);
    hall.current = model;
    parent.add(model.scene);
    invalidate();
    return () => {
      parent.remove(model.scene);
      model.dispose();
      hall.current = null;
    };
  }, [artwork, carpet, invalidate]);
  useFrame(({ camera }) => {
    const model = hall.current;
    if (!model) return;
    const { x, y, z } = camera.position;
    const [back, left, right, front] = model.walls;
    back.visible = pov || z > -21;
    left.visible = pov || x > -19;
    right.visible = pov || x < 19;
    front.visible = pov || z < 17;
    model.hanging.visible = pov;
    model.roof.visible = pov && y < 7.6 && Math.abs(x) < 31 && z < 24 && z > -22;
  });
  return <group ref={root} />;
}
