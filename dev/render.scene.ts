// Test scene of the renderer page: ground, material balls, a room with a window, foliage, lamps, a moving object and far markers.
import * as THREE from 'three';
import type { Vec3 } from '../src/core/types';
import type { Engine, MapLight } from '../src/render/engine';
import { rng } from '../src/render/noise';
import type { ProbeVolumeData } from '../src/sim/api';
import { MATERIAL_ID } from '../src/sim/gen';
import { simTools } from '../src/sim/tools';

/** Box that takes part in the light bake. */
export interface Solid { box: THREE.Box3; material: number }
export interface TestScene { root: THREE.Group; solids: Solid[]; update(t: number): void }

/** Cutout leaf cluster drawn on a canvas, with real alpha. */
function leafAtlas(): THREE.CanvasTexture {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, r = rng(5);
  c.width = c.height = 512;
  g.fillStyle = 'rgba(66,84,30,0)'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 120; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 200, x = 256 + Math.cos(a) * d, y = 256 + Math.sin(a) * d, l = 22 + r() * 26;
    g.save(); g.translate(x, y); g.rotate(a + (r() - 0.5) * 1.4);
    const v = 0.75 + r() * 0.5;
    g.fillStyle = `rgb(${70 * v},${98 * v},${28 * v})`;
    g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -l * 0.55, l, 0); g.quadraticCurveTo(0, l * 0.55, -l, 0); g.fill();
    g.strokeStyle = `rgba(${130 * v},${150 * v},${70 * v},.7)`; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l, 0); g.stroke();
    g.restore();
  }
  // Transparent texels keep the colour of leaves, otherwise mipmaps get dark rims.
  const d = g.getImageData(0, 0, 512, 512);
  for (let i = 0; i < d.data.length; i += 4) if (d.data[i + 3]! < 8) { d.data[i] = 66; d.data[i + 1] = 88; d.data[i + 2] = 28; d.data[i + 3] = 1; }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export function buildScene(engine: Engine, pick: (...ids: string[]) => string): TestScene {
  const m = engine.materials, root = new THREE.Group(), solids: Solid[] = [];
  const mesh = (g: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh => {
    const o = new THREE.Mesh(g, mat); o.position.set(x, y, z); o.castShadow = !mat.transparent; root.add(o); return o;
  };
  const box = (sx: number, sy: number, sz: number, mat: THREE.Material, x: number, y: number, z: number, solid?: keyof typeof MATERIAL_ID): THREE.Mesh => {
    if (solid) solids.push({ material: MATERIAL_ID[solid], box: new THREE.Box3(new THREE.Vector3(x - sx / 2, y - sy / 2, z - sz / 2), new THREE.Vector3(x + sx / 2, y + sy / 2, z + sz / 2)) });
    return mesh(new THREE.BoxGeometry(sx, sy, sz), mat, x, y, z);
  };

  const grass = pick('leafy_grass', 'sparse_grass'), rock = pick('rock_face_03', 'cliff_side'), wall = pick('brick_wall_001', 'red_brick_03', 'quarry_wall', 'rock_wall_10');
  const concrete = pick('concrete_floor_worn_001', 'concrete_wall_004', 'concrete_moss', 'gravel_ground_01');

  const ground = mesh(new THREE.PlaneGeometry(3000, 3000, 1, 1).rotateX(-Math.PI / 2), m.material(grass, { variation: 0.7, overlay: { texture: pick('dry_ground_rocks', 'forrest_ground_01'), amount: 0.45 }, wetness: 1 }), 0, 0, 0);
  ground.castShadow = false;
  box(9, 0.12, 9, m.material(concrete, { variation: 0.6 }), 0, 0.02, 0);

  // Material balls. Left to right: mirror, brushed steel, gold, wet black plastic, white paper, rubber, car paint, rock, brick.
  const ball = new THREE.SphereGeometry(0.42, 48, 32);
  const looks = [
    m.plain({ color: '#ffffff', roughness: 0.02, metalness: 1 }), m.plain({ color: '#c6c8cc', roughness: 0.35, metalness: 1 }), m.plain({ color: '#e8b55c', roughness: 0.22, metalness: 1 }),
    m.plain({ color: '#0b0c0e', roughness: 0.12 }), m.plain({ color: '#e8e8e4', roughness: 0.95 }), m.plain({ color: '#1a1a1b', roughness: 0.85 }),
    m.plain({ color: '#b5121b', roughness: 0.45, clearcoat: 1 }), m.material(rock, { scale: 1.2 }), m.material(wall, { scale: 1.2 }),
  ];
  looks.forEach((mat, i) => { mesh(ball, mat, -3.6 + i * 0.9, 0.5, 2.6 - Math.abs(i - 4) * 0.12); });
  mesh(ball, m.plain({ color: '#d8ecef', roughness: 0.03, transparent: true, opacity: 0.12 }), 2.4, 0.5, 3.9);

  // Room: 6 x 3 x 5 m, door towards +z, window towards +x, white plaster and a red wall that should colour the light.
  const plaster = m.material(pick('white_plaster_02', 'painted_plaster_wall', 'beige_wall_001', concrete), { variation: 0.5, scale: 2 }), red = m.plain({ color: '#a03024', roughness: 0.85 });
  const X = -9, Z = -3, W = 6, H = 3, D = 5, T = 0.22;
  box(W, 0.1, D, m.material(pick('oak_planks', 'laminate_floor_02', 'wood_floor', concrete), { scale: 1.5 }), X, 0.05, Z, 'wood');
  box(W + 2 * T, T, D + 2 * T, plaster, X, H + T / 2, Z, 'concrete');
  box(T, H, D, red, X - W / 2 - T / 2, H / 2, Z, 'brick');
  box(W + 2 * T, H, T, plaster, X, H / 2, Z - D / 2 - T / 2, 'concrete');
  box(2.2, H, T, plaster, X - W / 2 + 1.1 - T, H / 2, Z + D / 2 + T / 2, 'concrete'); box(2.6, H, T, plaster, X + W / 2 - 1.3 + T, H / 2, Z + D / 2 + T / 2, 'concrete'); box(W, 0.8, T, plaster, X, H - 0.4, Z + D / 2 + T / 2, 'concrete');
  box(T, 0.9, D, plaster, X + W / 2 + T / 2, 0.45, Z, 'concrete'); box(T, 0.6, D, plaster, X + W / 2 + T / 2, H - 0.3, Z, 'concrete');
  box(T, H, 1.4, plaster, X + W / 2 + T / 2, H / 2, Z - D / 2 + 0.7, 'concrete'); box(T, H, 1.4, plaster, X + W / 2 + T / 2, H / 2, Z + D / 2 - 0.7, 'concrete');
  box(1.6, 0.06, 0.8, m.material(pick('oak_veneer_01', 'plywood', concrete), { scale: 1 }), X - 0.6, 0.78, Z - 1.2, 'wood');
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) box(0.05, 0.75, 0.05, m.plain({ color: '#222', metalness: 1, roughness: 0.4 }), X - 0.6 + a * 0.74, 0.4, Z - 1.2 + b * 0.34);
  mesh(new THREE.SphereGeometry(0.16, 32, 20), looks[4]!, X - 0.9, 0.97, Z - 1.2); mesh(new THREE.SphereGeometry(0.16, 32, 20), looks[1]!, X - 0.45, 0.97, Z - 1.1);
  box(0.6, 0.6, 0.6, m.plain({ color: '#3b6ea8', roughness: 0.6 }), X + 1.8, 0.4, Z - 1.4, 'fabric');
  box(0.02, 1.5, 2.2, m.plain({ color: '#cfe4e8', roughness: 0.02, transparent: true, opacity: 0.08 }), X + W / 2 + T / 2, 1.65, Z);

  // Wall with vertex dirt, containers and a gate with LED tube.
  const back = new THREE.BoxGeometry(10, 3.2, 0.3, 40, 12, 1), n = back.attributes.position!.count, wear = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const y = back.attributes.position!.getY(i) + 1.6, x = Math.abs(back.attributes.position!.getX(i)); wear.set([Math.max(0, 1 - y / 0.5), Math.max(y > 3.15 ? 1 : 0, x > 4.95 ? 1 : 0), 0.5], i * 3); }
  back.setAttribute('aWear', new THREE.BufferAttribute(wear, 3));
  mesh(back, m.material(wall, {}), 5, 1.6, -7); solids.push({ material: MATERIAL_ID.brick, box: new THREE.Box3(new THREE.Vector3(0, 0, -7.15), new THREE.Vector3(10, 3.2, -6.85)) });
  for (let i = 0; i < 3; i++) box(6, 2.6, 2.4, m.plain({ color: ['#2c5a78', '#a8482a', '#d5d2c8'][i]!, roughness: 0.55, metalness: 0.2 }), 16 + (i % 2) * 1.2, 1.3 + (i > 1 ? 2.6 : 0), -8 - (i % 2) * 3.4);
  const led = m.plain({ color: '#101010', emissive: '#18a0ff', emissiveIntensity: 7 }), hot = m.plain({ color: '#101010', emissive: '#ff2a18', emissiveIntensity: 7 });
  const gate = (x: number, z: number, mat: THREE.Material) => {
    const r = 0.035; mesh(new THREE.CylinderGeometry(r, r, 2, 8), mat, x - 1, 1.2, z); mesh(new THREE.CylinderGeometry(r, r, 2, 8), mat, x + 1, 1.2, z);
    mesh(new THREE.CylinderGeometry(r, r, 2, 8).rotateZ(Math.PI / 2), mat, x, 2.2, z); mesh(new THREE.CylinderGeometry(r, r, 2, 8).rotateZ(Math.PI / 2), mat, x, 0.2, z);
  };
  gate(2, -4, led); gate(6, -14, hot);

  // Trees: real trunk, crossed leaf cards with wind and translucency.
  const leaves = m.patch(new THREE.MeshStandardMaterial({ map: leafAtlas(), alphaTest: 0.42, roughness: 0.75, side: THREE.DoubleSide, alphaToCoverage: engine.settings.antialias === 'msaa' }), { wind: true, translucency: 0.9 });
  const bark = m.material(pick('bark_brown_02', 'pine_bark', rock), { scale: 1 });
  const tree = (x: number, z: number, s: number, seed: number) => {
    const r = rng(seed), pos: number[] = [], nor: number[] = [], uv: number[] = [], wind: number[] = [], idx: number[] = [];
    const o = new THREE.Object3D(), v = new THREE.Vector3(), c = new THREE.Vector3(0, 3.6, 0);
    for (let i = 0; i < 260; i++) {
      const a = r() * 6.283, e = Math.acos(r() * 2 - 1), d = 0.75 + 0.35 * r();
      o.position.set(Math.sin(e) * Math.cos(a) * 1.7 * d, 3.6 + Math.cos(e) * 1.5 * d, Math.sin(e) * Math.sin(a) * 1.7 * d);
      o.rotation.set(r() * 6, r() * 6, r() * 6); o.scale.setScalar(0.5 + r() * 0.45); o.updateMatrix();
      const b = pos.length / 3, ph = r();
      for (const [px, py] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        v.set(px * 0.6, py * 0.6, 0).applyMatrix4(o.matrix); pos.push(v.x, v.y, v.z);
        v.sub(c).normalize(); v.y += 0.25; v.normalize(); nor.push(v.x, v.y, v.z);
        uv.push(px * 0.5 + 0.5, py * 0.5 + 0.5); wind.push(0.35, 0.7, ph, 0.5);
      }
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aWind', new THREE.Float32BufferAttribute(wind, 4)); g.setIndex(idx);
    mesh(g, leaves, x, 0, z).scale.setScalar(s);
    mesh(new THREE.CylinderGeometry(0.09, 0.16, 3.2, 10).translate(0, 1.6, 0), bark, x, 0, z).scale.setScalar(s);
  };
  tree(-2.5, -8, 1.2, 1); tree(9, 4, 1, 2); tree(-14, 6, 1.4, 3); tree(24, -24, 1.7, 4); tree(-22, -28, 1.8, 5);

  // Thin things, near and far: poles every 60 m, a tower at 900 m, hills at 2.5 km.
  const steel = m.plain({ color: '#8e9499', roughness: 0.4, metalness: 1 });
  for (let i = 1; i <= 14; i++) { mesh(new THREE.CylinderGeometry(0.05, 0.07, 6, 8), steel, 12 + i * 2, 3, -60 * i); box(1.8, 0.05, 0.05, steel, 12 + i * 2, 5.8, -60 * i); }
  box(30, 120, 30, m.plain({ color: '#9aa0a4', roughness: 0.6 }), -160, 60, -900);
  // Two coplanar signs 4 mm apart at 300 m: flickers when the depth buffer is too coarse.
  box(12, 6, 0.2, m.plain({ color: '#f0f0f0' }), -30, 5, -300); box(8, 3, 0.2, m.plain({ color: '#c02020' }), -30, 5, -299.996);
  const hill = new THREE.PlaneGeometry(7000, 1600, 160, 24).rotateX(-Math.PI / 2), hp = hill.attributes.position!;
  for (let i = 0; i < hp.count; i++) { const x = hp.getX(i), z = hp.getZ(i); hp.setY(i, Math.max(0, 1 - Math.abs(z) / 800) ** 0.8 * (150 + 90 * Math.sin(x / 410) + 60 * Math.sin(x / 173 + 1) + 34 * Math.sin(x / 71 + z / 90))); }
  hill.computeVertexNormals();
  const far = mesh(hill, m.material(rock, { scale: 60, variation: 1 }), 0, -4, -2900); far.castShadow = false;

  // Moving object with local mapping, and a propeller blade 6 cm in front of the camera (added by the page).
  const spinner = new THREE.Group(); root.add(spinner); spinner.position.set(0.2, 1.7, -1.6);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.16, 0.24), m.material(wall, { scale: 1, local: true })); bar.castShadow = true; spinner.add(bar);
  spinner.add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.7, 12).translate(0, -0.85, 0), steel));

  engine.scene.add(root);
  return { root, solids, update: (t) => { bar.rotation.y = t * 1.6; } };
}

/** Bounce light of the room from the real baker. */
export async function bakeRoom(engine: Engine, solids: Solid[], lamps: MapLight[]): Promise<ProbeVolumeData> {
  // Samples fall into the middle of the walls, where the baker marks them. A sample close to a surface would step out to the wrong side.
  const cell: Vec3 = [0.4147, 0.395, 0.4015], dims: Vec3 = [20, 10, 18], min: Vec3 = [-12.11 - 2 * cell[0], -0.05, -5.61 - 2 * cell[2]];
  const byMaterial = new Map<number, THREE.Box3[]>();
  for (const s of solids) byMaterial.set(s.material, [...(byMaterial.get(s.material) ?? []), s.box]);
  byMaterial.set(MATERIAL_ID.dirt, [new THREE.Box3(new THREE.Vector3(-60, -1, -60), new THREE.Vector3(60, 0, 60))]);
  const meshes = [...byMaterial].map(([material, boxes]) => {
    const positions: number[] = [], indices: number[] = [];
    for (const b of boxes) {
      const base = positions.length / 3;
      for (let i = 0; i < 8; i++) positions.push(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z);
      indices.push(...[0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5].map((v) => v + base));
    }
    return { material, positions: new Float32Array(positions), indices: new Uint32Array(indices) };
  });
  const sun = engine.sun, k = engine.lampScale;
  const volume = await simTools().bake({ meshes, dynamics: [] }, {
    min, cell, dims, rays: 512, bounces: 3, sunDir: sun.dir.toArray(), sunColor: sun.visible ? (sun.color.toArray() as Vec3) : [0, 0, 0], skySh: engine.environmentSh,
    // A negative range says that the renderer draws the direct light itself.
    points: lamps.filter((l) => l.type === 'point').map((l) => ({ pos: l.pos.toArray(), color: [l.color.r * k, l.color.g * k, l.color.b * k], range: -l.range })),
  });
  fillMarked(volume);
  return volume;
}

/** Probes inside walls that the baker left marked (negative L0) take the darkest valid neighbour, so no light leaks through. */
function fillMarked(v: ProbeVolumeData): void {
  const [X, Y, Z] = v.dims, bad = (i: number): boolean => v.r[i * 4]! > 0x8000, { fromHalfFloat: unpack } = THREE.DataUtils;
  for (let round = 0; round < 8; round++) {
    const next: [number, number][] = [];
    for (let z = 0, i = 0; z < Z; z++) for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++, i++) {
      if (!bad(i)) continue;
      let best = -1, low = Infinity;
      for (let c = 0; c < 27; c++) {
        const a = x + (c % 3) - 1, b = y + (Math.floor(c / 3) % 3) - 1, d = z + Math.floor(c / 9) - 1, j = (d * Y + b) * X + a;
        if (a >= 0 && b >= 0 && d >= 0 && a < X && b < Y && d < Z && !bad(j) && unpack(v.g[j * 4]!) < low) { best = j; low = unpack(v.g[j * 4]!); }
      }
      if (best >= 0) next.push([i, best]);
    }
    if (!next.length) return;
    for (const [i, j] of next) for (const t of [v.r, v.g, v.b]) t.copyWithin(i * 4, j * 4, j * 4 + 4);
  }
}
