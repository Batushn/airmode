// Contact sheets of the asset pipeline. Views (query string or `__app.show(view, options)`):
//   ?view=textures&ids=group|id,id&cols=6      flat panels, two repeats, raking sun
//   ?view=sky&id=noon_clouds&yaw=0             the sky as a photograph with a small test scene in its light
//   ?view=skies&ids=...                        many skies, sun ahead
//   ?view=models&ids=tag|id,id&lod=0&cols=8    every model framed to fit, lit by a sky
//   ?view=lods&id=boulder_01                   one model: all LODs next to each other and the collider
import * as THREE from 'three';
import { Assets, SKY_GLSL } from '../src/core/assets-loader';
import type { LoadedModel, LoadedSky } from '../src/core/assets';

type Options = Record<string, string | number | undefined>;
declare global { interface Window { __ready?: boolean; __app?: unknown } }

const canvas = document.getElementById('c') as HTMLCanvasElement;
const labels = document.getElementById('labels') as HTMLDivElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(devicePixelRatio);
renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.AgXToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.setScissorTest(true);
const assets = await Assets.load(renderer);
const pmrem = new THREE.PMREMGenerator(renderer);

function label(x: number, y: number, w: number, text: string): void {
  const d = document.createElement('div');
  d.style.cssText = `left:${x}px;top:${y}px;max-width:${w - 10}px`;
  d.textContent = text;
  labels.append(d);
}
function cell(x: number, y: number, w: number, h: number): void {
  renderer.setViewport(x, innerHeight - y - h, w, h);
  renderer.setScissor(x, innerHeight - y - h, w, h);
}
function begin(): void {
  labels.replaceChildren();
  cell(0, 0, innerWidth, innerHeight);
  renderer.setClearColor(0x17181a, 1);
  renderer.clear();
}

/** Scene in the light of a sky, with the sky itself behind it. */
function litScene(sky: LoadedSky, opts: { background?: boolean; shadow?: number } = {}): { scene: THREE.Scene; sun: THREE.DirectionalLight; free: () => void } {
  const scene = new THREE.Scene();
  const env = pmrem.fromEquirectangular(sky.light);
  scene.environment = env.texture;
  const sun = new THREE.DirectionalLight(0xffffff, 0);
  if (sky.info.sun) {
    sun.color.setRGB(...sky.info.sun.color);
    sun.intensity = sky.info.sun.intensity;
    sun.position.set(...sky.info.sun.dir).multiplyScalar(30);
    const s = opts.shadow ?? 0;
    if (s) {
      sun.castShadow = true;
      Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 80 });
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.normalBias = 0.02;
    }
    scene.add(sun, sun.target);
  }
  if (opts.background !== false) {
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { base: { value: sky.background }, gain: { value: sky.gain } },
      vertexShader: 'varying vec3 vDir; void main() { gl_Position = vec4(position.xy, 0.0, 1.0); vec3 v = vec3(position.x / projectionMatrix[0][0], position.y / projectionMatrix[1][1], -1.0); vDir = transpose(mat3(viewMatrix)) * v; }',
      fragmentShader: `varying vec3 vDir; uniform sampler2D base; uniform sampler2D gain; ${SKY_GLSL}
        void main() { gl_FragColor = vec4(skyBackground(base, gain, normalize(vDir)), 1.0); \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }`,
    }));
    mesh.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    mesh.frustumCulled = false;
    mesh.renderOrder = -1;
    scene.add(mesh);
  }
  return { scene, sun, free: () => { env.dispose(); } };
}

function pick(kind: 'textures' | 'models' | 'skies', ids: string | undefined): string[] {
  const all = assets.manifest[kind] as Record<string, { tags: string[] }>;
  if (!ids) return Object.keys(all);
  return ids.split(',').flatMap((q) => {
    if (q in all) return [q];
    const byTag = Object.keys(all).filter((id) => all[id].tags.includes(q));
    if (byTag.length) return byTag;
    const byPrefix = Object.keys(all).filter((id) => id.startsWith(q));
    return byPrefix.length ? byPrefix : [q];
  });
}

const views: Record<string, (o: Options) => Promise<unknown>> = {
  async textures(o) {
    const from = Number(o.from ?? 0), ids = pick('textures', o.ids as string).slice(from, from + Number(o.count ?? 200));
    const cols = Number(o.cols ?? Math.ceil(Math.sqrt(ids.length * innerWidth / innerHeight)));
    const w = innerWidth / cols, h = Math.min(w, innerHeight / Math.ceil(ids.length / cols));
    const sky = await assets.sky('noon_clouds');
    const { scene, sun, free } = litScene(sky, { background: false });
    sun.position.set(-1, 0.9, 1);
    const camera = new THREE.OrthographicCamera(-1, 1, h / w, -h / w, 0.1, 10);
    camera.position.z = 5;
    renderer.toneMappingExposure = 1.15;
    const repeat = Number(o.repeat ?? 2);
    const geometry = new THREE.PlaneGeometry(2, 2);
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * repeat, uv.getY(i) * repeat);
    for (const [i, id] of ids.entries()) {
      const set = await assets.texture(id);
      const m = new THREE.MeshStandardMaterial({ map: set.albedo, normalMap: set.normal, aoMap: set.arm, roughnessMap: set.arm, metalnessMap: set.arm, metalness: 1, roughness: 1 });
      const mesh = new THREE.Mesh(geometry, m);
      scene.add(mesh);
      const x = (i % cols) * w, y = Math.floor(i / cols) * h;
      cell(x, y, w - 2, h - 2);
      renderer.render(scene, camera);
      scene.remove(mesh);
      m.dispose();
      const t = set.info;
      label(x + 2, y + 2, w, `${id}  ${t.size_m} m  ${t.res ?? '?'}px  ${((t.bytes ?? 0) / 1048576).toFixed(1)} MB  r${t.rough}`);
      if (Number(o.keep ?? 0) === 0) assets.dispose([id]);
    }
    free();
    return { count: ids.length, memoryMB: Math.round(assets.memory.textures / 1048576) };
  },

  async skies(o) {
    const ids = pick('skies', o.ids as string);
    const cols = Number(o.cols ?? 4), w = innerWidth / cols, h = innerHeight / Math.ceil(ids.length / cols);
    for (const [i, id] of ids.entries()) {
      await drawSky(id, { ...o }, (i % cols) * w, Math.floor(i / cols) * h, w - 2, h - 2);
      assets.dispose([id]);
    }
  },
  async sky(o) { await drawSky(String(o.id), o, 0, 0, innerWidth, innerHeight); },

  async models(o) {
    const from = Number(o.from ?? 0), ids = pick('models', o.ids as string).slice(from, from + Number(o.count ?? 400));
    const cols = Number(o.cols ?? Math.ceil(Math.sqrt(ids.length * innerWidth / innerHeight)));
    const w = innerWidth / cols, h = innerHeight / Math.ceil(ids.length / cols);
    const sky = await assets.sky(String(o.sky ?? 'noon_clouds'));
    const { scene, sun, free } = litScene(sky, { background: false, shadow: 1 });
    scene.background = new THREE.Color(0.32, 0.33, 0.35);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.45 }));
    floor.receiveShadow = true;
    scene.add(floor);
    renderer.toneMappingExposure = 1.1;
    const lod = Number(o.lod ?? 0);
    for (const [i, id] of ids.entries()) {
      const model = await assets.model(id);
      const group = lodGroup(model, Math.min(lod, model.lods.length - 1));
      const size = model.bounds.getSize(new THREE.Vector3()), centre = model.bounds.getCenter(new THREE.Vector3());
      const r = size.length() / 2;
      const camera = new THREE.PerspectiveCamera(30, w / (h - 32), r * 0.02, r * 40);
      const yaw = THREE.MathUtils.degToRad(Number(o.yaw ?? 32)), pitch = THREE.MathUtils.degToRad(Number(o.pitch ?? 18));
      const dist = (r / Math.sin(THREE.MathUtils.degToRad(15))) * Number(o.zoom ?? 0.84) * Math.max(1, (h - 32) / w);
      camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(dist).add(centre);
      camera.lookAt(centre);
      sun.position.set(-0.5, 0.9, 0.75).normalize().multiplyScalar(r * 4).add(centre);
      sun.target.position.copy(centre);
      sun.intensity = 2.6;
      Object.assign(sun.shadow.camera, { left: -r * 1.2, right: r * 1.2, top: r * 1.2, bottom: -r * 1.2, near: r, far: r * 8 });
      sun.shadow.camera.updateProjectionMatrix();
      sun.shadow.normalBias = r * 0.004;
      sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
      floor.position.y = model.bounds.min.y - r * 0.002;
      scene.add(group);
      const x = (i % cols) * w, y = Math.floor(i / cols) * h;
      cell(x, y + 32, w - 2, h - 34);
      renderer.render(scene, camera);
      scene.remove(group);
      label(x + 2, y + 2, w, `${id}  ${size.toArray().map((v) => v.toFixed(v < 1 ? 2 : 1)).join('x')} m`);
      label(x + 2, y + 17, w, `${model.info.lods.map((l) => (l.tris < 1000 ? l.tris : `${(l.tris / 1000).toFixed(1)}k`)).join(' / ')}  ${((model.info.bytes ?? 0) / 1024).toFixed(0)} KB${model.collider ? '  col' : ''}`);
      if (Number(o.keep ?? 0) === 0) assets.dispose([id]);
    }
    free();
    return { count: ids.length };
  },

  async lods(o) {
    const id = String(o.id), model = await assets.model(id);
    const sky = await assets.sky(String(o.sky ?? 'noon_clouds'));
    const { scene, free } = litScene(sky, { background: false });
    scene.background = new THREE.Color(0.32, 0.33, 0.35);
    const n = model.lods.length + (model.collider ? 1 : 0), w = innerWidth / n;
    const size = model.bounds.getSize(new THREE.Vector3()), centre = model.bounds.getCenter(new THREE.Vector3()), r = size.length() / 2;
    const yaw = THREE.MathUtils.degToRad(Number(o.yaw ?? 32));
    for (let i = 0; i < n; i++) {
      const group = i < model.lods.length ? lodGroup(model, i) : new THREE.Group().add(new THREE.Mesh(model.collider!.toNonIndexed(), new THREE.MeshStandardMaterial({ color: 0x8899aa, flatShading: true, side: THREE.DoubleSide })));
      scene.add(group);
      const ch = Math.min(innerHeight, w * 1.4) , camera = new THREE.PerspectiveCamera(30, w / ch, r * 0.02, r * 40);
      const dist = (r / Math.sin(THREE.MathUtils.degToRad(15))) * Number(o.zoom ?? 0.8) * Math.max(1, ch / w);
      camera.position.set(Math.sin(yaw) * 0.94, 0.33, Math.cos(yaw) * 0.94).multiplyScalar(dist).add(centre);
      camera.lookAt(centre);
      cell(i * w, 0, w - 2, ch);
      renderer.render(scene, camera);
      scene.remove(group);
      label(i * w + 4, 4, w, i < model.lods.length ? `LOD${i} ${model.info.lods[i].tris} tris from ${model.lods[i].distance} m` : `collider ${model.collider!.index!.count / 3} tris`);
    }
    free();
  },
};

function lodGroup(model: LoadedModel, lod: number): THREE.Group {
  const g = new THREE.Group();
  for (const p of model.lods[lod].parts) {
    const m = new THREE.Mesh(p.geometry, p.material);
    m.applyMatrix4(p.matrix);
    m.castShadow = m.receiveShadow = true;
    m.customDepthMaterial = p.material.userData.depthMaterial as THREE.Material | undefined;
    g.add(m);
  }
  return g;
}

async function drawSky(id: string, o: Options, x: number, y: number, w: number, h: number): Promise<void> {
  const sky = await assets.sky(id), info = sky.info;
  const { scene, free } = litScene(sky, { shadow: 8 });
  const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x77736a, roughness: 0.95 }));
  ground.receiveShadow = true;
  if (Number(o.ground ?? 1)) scene.add(ground);
  const ball = (px: number, m: THREE.MeshStandardMaterialParameters) => {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.6, 48, 24), new THREE.MeshStandardMaterial(m));
    b.position.set(px, 0.6, 0);
    b.castShadow = b.receiveShadow = true;
    return b;
  };
  const row = new THREE.Group().add(ball(-2.1, { color: 0xbababa, roughness: 1 }), ball(-0.7, { color: 0x777777, roughness: 1 }), ball(0.7, { color: 0xffffff, metalness: 1, roughness: 0.05 }), ball(2.1, { color: 0xb02a18, roughness: 0.35 }));
  const fov = Number(o.fov ?? 75);
  const camera = new THREE.PerspectiveCamera(fov, w / h, 0.05, 200);
  // Default heading: the sun is 55 degrees to the right.
  const sunYaw = info.sun ? Math.atan2(-info.sun.dir[0], -info.sun.dir[2]) : 0;
  const yaw = sunYaw + THREE.MathUtils.degToRad(Number(o.yaw ?? 55));
  camera.rotation.set(THREE.MathUtils.degToRad(Number(o.pitch ?? 8)), yaw, 0, 'YXZ');
  camera.position.y = 1.4;
  row.position.set(-Math.sin(yaw) * 5.5, 0, -Math.cos(yaw) * 5.5);
  row.rotation.y = yaw;
  if (Number(o.balls ?? 1)) scene.add(row);
  renderer.toneMappingExposure = info.exposure * 2 ** Number(o.ev ?? 0);
  cell(x, y, w, h);
  renderer.render(scene, camera);
  label(x + 2, y + 2, w, `${id} (${info.kind})  ev ${Math.log2(info.exposure).toFixed(1)}  ${info.sun ? `sun ${info.sun.intensity.toFixed(2)} [${info.sun.color.map((c) => c.toFixed(2)).join(' ')}] ${THREE.MathUtils.radToDeg(Math.asin(info.sun.dir[1])).toFixed(0)}°` : 'no sun'}  ${((info.bytes ?? 0) / 1048576).toFixed(1)} MB`);
  free();
}

async function show(view: string, o: Options = {}): Promise<unknown> {
  begin();
  return views[view](o);
}
window.__app = { show, assets, renderer };
const query = Object.fromEntries(new URLSearchParams(location.search));
console.info('[dev]', JSON.stringify(await show(query.view ?? 'textures', query) ?? {}));
window.__ready = true;
