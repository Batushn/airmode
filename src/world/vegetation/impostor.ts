// Far trees: pictures of the real mesh from 8 or more sides and 4 heights, with normals and sky visibility, so that they are lit like the mesh.
import * as THREE from 'three';
import type { PrefabContext } from '../../core/types';
import { atlasTarget, bake, drawAtlas } from './bake';
import { type LeafLookup, LEAF_LIGHT, TREE_HASH, extend, patchWith, swap } from './foliage';

/** Height angles of the rows. Drones look at trees from the side and from above, never from far below. */
const TILT = [0, 24, 48, 76].map((a) => (a * Math.PI) / 180);
export const VIEWS = 8;
const ROWS = TILT.length;

export interface ImpostorShape { /** Half width, half height and height of the centre of the plant. */ radius: number; half: number; center: number }
export interface ImpostorLayer { geometry: THREE.BufferGeometry; /** null: bark, drawn in one colour */ atlas: THREE.WebGLRenderTarget | null; color: THREE.Color }

/** Holds up to `slots` plants that share one material. */
export class ImpostorAtlas {
  readonly target: THREE.WebGLRenderTarget;
  readonly material: THREE.MeshStandardMaterial;
  /** Draws nothing in the picture, but throws the shadow of the card that faces the sun. */
  readonly shadowMaterial: THREE.Material;
  private readonly columns: number;
  private readonly lines: number;
  private used = 0;

  constructor(ctx: PrefabContext, readonly slots: number, readonly tile: [w: number, h: number], look: LeafLookup) {
    this.columns = slots > 1 ? 2 : 1;
    this.lines = Math.ceil(slots / this.columns);
    this.target = atlasTarget(this.columns * VIEWS * tile[0], this.lines * ROWS * tile[1]);
    this.material = impostorMaterial(ctx, this.target, [this.columns, this.lines], look);
    this.shadowMaterial = shadowCard(ctx, this.target, [this.columns, this.lines]);
  }
  get full(): boolean { return this.used >= this.slots; }
  private slot(): number { return this.used < this.slots ? this.used++ : this.slots - 1; }

  /** Schedules the pictures of one plant and returns its card. */
  add(layers: ImpostorLayer[], shape: ImpostorShape): THREE.BufferGeometry {
    const slot = this.slot();
    const { target, columns, lines, tile } = this;
    const list = layers.map((l) => ({ ...l, geometry: l.geometry.clone() }));
    void bake(Promise.resolve(), (r) => {
      drawSlot(r, target, slot, columns, lines, tile, list, shape);
      for (const l of list) l.geometry.dispose();
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
    const card = [shape.radius, shape.half, shape.center, slot];
    g.setAttribute('aCard', new THREE.BufferAttribute(new Float32Array([...card, ...card, ...card, ...card]), 4));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    return g;
  }
  dispose(): void { this.target.dispose(); this.material.dispose(); this.shadowMaterial.dispose(); }
}

// ───────────────────────────── Baking

let bakeMaterial: THREE.ShaderMaterial | null = null;
const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera();
const first = new WeakSet<THREE.WebGLRenderTarget>();
let empty: THREE.DataTexture | null = null;

/** Draws one plant from all sides. The other slots of the atlas stay as they are. */
function drawSlot(r: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget, slot: number, columns: number, lines: number, tile: [number, number], layers: ImpostorLayer[], shape: ImpostorShape): void {
  empty ??= Object.assign(new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1), { needsUpdate: true });
  bakeMaterial ??= new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide,
    uniforms: { map: { value: null }, data: { value: null }, tint: { value: new THREE.Color() }, leaf: { value: 1 }, size: { value: new THREE.Vector2(1, 1) } },
    vertexShader: /* glsl */ `
      in vec4 aLeaf; in vec4 aWear; uniform float leaf;
      out vec2 vUv; out vec3 vN; out vec4 vL; out vec3 vP;
      void main() { vUv = uv; vN = normalMatrix * normal; vL = leaf > 0.5 ? aLeaf : vec4(aWear.w, 0.5, 0.0, 0.0); vec4 p = modelViewMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * p; }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D map, data; uniform vec3 tint; uniform float leaf; uniform vec2 size;
      in vec2 vUv; in vec3 vN; in vec4 vL; in vec3 vP;
      layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;
      void main() {
        vec3 n = normalize(vN), c = tint; float trans = 0.0;
        if (leaf > 0.5) {
          vec4 t = texture(map, vUv);
          vec2 x = dFdx(vUv) * size, y = dFdy(vUv) * size;
          float a = t.a * (1.0 + clamp(0.5 * log2(max(dot(x, x), dot(y, y))), 0.0, 5.0) * 0.3);
          if (a < 0.42) discard;
          vec3 g = normalize(cross(dFdx(vP), dFdy(vP))); if (g.z < 0.0) g = -g;
          float hue = vL.y - 0.5;
          c = t.rgb * tint * vec3(1.0 + hue * 0.22, 1.0 + hue * 0.08, 1.0 - hue * 0.1) * (1.0 + (fract(vL.y * 7.7) - 0.5) * 0.3);
          n = normalize(mix(g, n, 0.72));
          trans = texture(data, vUv).a;
        } else { if (n.z < 0.0) n = -n; c *= 0.5 + 0.5 * vL.x; }
        o0 = vec4(c, 1.0);
        // view space normal, sky visibility and share of leaves in one channel (0..0.5 wood, 0.5..1 leaf)
        o1 = vec4(n.xy * 0.5 + 0.5, vL.x, trans);
      }`,
  });
  const m = bakeMaterial;
  const w = VIEWS * tile[0], h = ROWS * tile[1];
  const x = (slot % columns) * w, y = Math.floor(slot / columns) * h;
  if (!first.has(target)) {
    first.add(target);
    r.setRenderTarget(target);
    r.setClearColor(0x000000, 0);
    r.clear(true, false, false);
  }
  const over = 2;
  const meshes = layers.map((l) => {
    const own = m.clone();
    own.uniforms.map!.value = l.atlas?.textures[0] ?? empty;
    own.uniforms.data!.value = l.atlas?.textures[1] ?? empty;
    if (l.atlas) (own.uniforms.size!.value as THREE.Vector2).set(l.atlas.width, l.atlas.height);
    (own.uniforms.tint!.value as THREE.Color).copy(l.color);
    own.uniforms.leaf!.value = l.atlas ? 1 : 0;
    const mesh = new THREE.Mesh(l.geometry, own);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  });
  drawAtlas(r, target, over, (raw) => {
    raw.scissorTest = true;
    for (let k = 0; k < ROWS * VIEWS; k++) {
      const row = Math.floor(k / VIEWS), i = k % VIEWS;
      const e = TILT[row]!, a = (i / VIEWS) * Math.PI * 2;
      const hh = shape.half * Math.cos(e) + shape.radius * Math.sin(e);
      const reach = Math.hypot(shape.radius, shape.half) + 2;
      camera.left = -shape.radius; camera.right = shape.radius; camera.top = hh; camera.bottom = -hh; camera.near = 0.1; camera.far = reach * 2;
      camera.position.set(Math.cos(e) * Math.cos(a) * reach, shape.center + Math.sin(e) * reach, Math.cos(e) * Math.sin(a) * reach);
      camera.lookAt(0, shape.center, 0);
      camera.updateMatrixWorld();
      camera.updateProjectionMatrix();
      raw.viewport.set(i * tile[0] * over, row * tile[1] * over, tile[0] * over, tile[1] * over);
      raw.scissor.copy(raw.viewport);
      // one set of mipmaps after the last picture is enough
      for (const t of raw.textures) t.generateMipmaps = k === ROWS * VIEWS - 1;
      r.setRenderTarget(raw);
      r.render(scene, camera);
    }
  }, [x, y, w, h]);
  for (const mesh of meshes) { scene.remove(mesh); mesh.material.dispose(); }
}

// ───────────────────────────── Drawing

const CARD_PARS = /* glsl */ `
attribute vec4 aCard;
varying vec4 vCardUv; varying float vCardMix; varying float vTree;
varying vec3 vCardX; varying vec3 vCardZ;
uniform vec2 cardGrid;
${TREE_HASH}
// Turns the unit quad towards the viewer (or the light in a shadow pass) and picks the pictures for that side.
vec3 cardPlace(vec2 q, mat4 M, vec3 toView, out vec3 normalW) {
  mat3 R = mat3(M);
  float s = length(R[1]);
  vec3 v = normalize(transpose(R) * toView);
  float tilt = clamp(asin(clamp(v.y, -1.0, 1.0)), 0.0, 1.4);
  float jitter = (treeHash(M[3].xz * 3.1) - 0.5) * 0.12;
  float row = tilt + jitter < ${((TILT[0]! + TILT[1]!) / 2).toFixed(4)} ? 0.0 : tilt + jitter < ${((TILT[1]! + TILT[2]!) / 2).toFixed(4)} ? 1.0 : tilt + jitter < ${((TILT[2]! + TILT[3]!) / 2).toFixed(4)} ? 2.0 : 3.0;
  float e = row < 0.5 ? ${TILT[0]!.toFixed(4)} : row < 1.5 ? ${TILT[1]!.toFixed(4)} : row < 2.5 ? ${TILT[2]!.toFixed(4)} : ${TILT[3]!.toFixed(4)};
  float hh = aCard.y * cos(e) + aCard.x * sin(e);
  // axes of the card in the frame of the plant
  vec2 flatV = length(v.xz) > 1e-3 ? normalize(v.xz) : vec2(1.0, 0.0);
  vec3 z = vec3(cos(e) * flatV.x, sin(e), cos(e) * flatV.y);
  vec3 x = vec3(z.z, 0.0, -z.x) / max(cos(e), 1e-3);
  vec3 y = cross(z, x);
  float turn = atan(flatV.y, flatV.x) / 6.2831853 * ${VIEWS.toFixed(1)};
  turn = mod(turn + ${VIEWS.toFixed(1)}, ${VIEWS.toFixed(1)});
  float a = floor(turn);
  vCardMix = turn - a;
  float b = mod(a + 1.0, ${VIEWS.toFixed(1)});
  vec2 slot = vec2(mod(aCard.w, cardGrid.x), floor(aCard.w / cardGrid.x));
  vec2 k = q * 0.5 + 0.5;
  vec2 cell = 1.0 / (cardGrid * vec2(${VIEWS.toFixed(1)}, ${ROWS.toFixed(1)}));
  vec2 origin = slot / cardGrid;
  vCardUv = vec4(origin + (vec2(a, row) + k) * cell, origin + (vec2(b, row) + k) * cell);
  vCardX = normalize(R * x); vCardZ = normalize(R * z);
  normalW = normalize(R * z);
  return (M * vec4(vec3(0.0, aCard.z, 0.0) + x * q.x * aCard.x + y * q.y * hh, 1.0)).xyz;
}
mat4 cardModel() {
  #ifdef USE_BATCHING
    return modelMatrix * getBatchingMatrix(getIndirectIndex(gl_DrawID));
  #elif defined(USE_INSTANCING)
    return modelMatrix * instanceMatrix;
  #else
    return modelMatrix;
  #endif
}
`;

/** Replaces <project_vertex> and keeps the variables later chunks read. */
const project = (toView: string): string => /* glsl */ `
mat4 cardM = cardModel();
vec3 cardC = (cardM * vec4(0.0, aCard.z, 0.0, 1.0)).xyz;
vec3 cardNormalW;
vec3 cardW = cardPlace(position.xy, cardM, ${toView}, cardNormalW);
vTree = treeHash(floor(cardM[3].xz * 8.0));
vec4 mvPosition = viewMatrix * vec4(cardW, 1.0);
gl_Position = projectionMatrix * mvPosition;
`;

function impostorMaterial(ctx: PrefabContext, target: THREE.WebGLRenderTarget, grid: [number, number], o: LeafLookup): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: target.textures[0]!, roughness: o.roughness, alphaTest: 0.42 });
  m.alphaToCoverage = true;
  const uniforms = {
    cardGrid: { value: new THREE.Vector2(...grid) }, cardData: { value: target.textures[1]! }, cardSize: { value: new THREE.Vector2(target.width, target.height) },
    leafThroughK: { value: o.through }, leafK: { value: new THREE.Vector4(o.round, o.self, o.snow ?? 0, 0) },
  };
  extend(m, 'veg-card', (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = swap(s.vertexShader, '#include <clipping_planes_pars_vertex>', `#include <clipping_planes_pars_vertex>\n${CARD_PARS}`);
    s.vertexShader = swap(s.vertexShader, '#include <project_vertex>', `${project('cameraPosition - cardC')}\nvNormal = normalize((viewMatrix * vec4(cardNormalW, 0.0)).xyz);`);
    let f = s.fragmentShader;
    f = swap(f, '#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${LEAF_LIGHT}`);
    f = swap(f, '#include <common>', `#include <common>
      varying vec4 vCardUv; varying float vCardMix; varying float vTree; varying vec3 vCardX; varying vec3 vCardZ;
      uniform sampler2D cardData; uniform vec2 cardSize; uniform vec3 leafThroughK; uniform vec4 leafK;`);
    f = swap(f, '#include <map_fragment>', /* glsl */ `
      vec4 cardA = texture2D(map, vCardUv.xy), cardB = texture2D(map, vCardUv.zw);
      float cardK = smoothstep(0.15, 0.85, vCardMix);
      vec4 leafTex = mix(cardA, cardB, cardK);
      {
        vec2 x = dFdx(vCardUv.xy) * cardSize, y = dFdy(vCardUv.xy) * cardSize;
        leafTex.a *= 1.0 + clamp(0.5 * log2(max(dot(x, x), dot(y, y))), 0.0, 5.0) * 0.22;
      }
      float tree = vTree - 0.5;
      leafTex.rgb *= vec3(1.0 + tree * 0.24, 1.0 + tree * 0.14, 1.0);
      diffuseColor *= leafTex;`);
    f = swap(f, '#include <normal_fragment_begin>', /* glsl */ `
      float faceDirection = 1.0;
      vec4 leafD = mix(texture2D(cardData, vCardUv.xy), texture2D(cardData, vCardUv.zw), cardK);
      vec3 cardN = vec3(leafD.xy * 2.0 - 1.0, 0.0);
      cardN.z = sqrt(max(1.0 - dot(cardN.xy, cardN.xy), 0.0));
      vec3 cardY = cross(vCardZ, vCardX);
      vec3 normal = normalize((viewMatrix * vec4(vCardX * cardN.x + cardY * cardN.y + vCardZ * cardN.z, 0.0)).xyz);
      vec3 nonPerturbedNormal = normal;
      float leafSky = leafD.z;
      leafSun = mix(1.0, smoothstep(0.02, 0.62, leafSky), leafK.y);
      vec3 leafC = diffuseColor.rgb;
      #ifdef LEAF_SNOW
      {
        float up = dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        float snow = smoothstep(0.62, 0.8, leafK.z * smoothstep(0.05, 0.5, up * 0.7) * (0.75 + 0.5 * leafSky) + dot(leafC, vec3(0.8)));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.82, 0.88), snow);
        leafC *= 1.0 - snow;
      }
      #endif
      leafThrough = pow(max(leafC, vec3(0.0)), vec3(0.88)) * leafThroughK * leafD.a;`);
    f = swap(f, '#include <aomap_fragment>', /* glsl */ `#include <aomap_fragment>
      {
        float leafAo = 0.14 + 0.86 * leafSky;
        reflectedLight.indirectDiffuse *= leafAo * (1.0 + 0.45 * leafD.a);
        reflectedLight.indirectSpecular *= leafAo * leafAo * 0.5;
      }`);
    s.fragmentShader = o.snow ? `#define LEAF_SNOW\n${f}` : f;
  });
  patchWith(ctx)(m);
  m.userData.depthMaterial = cardDepth(ctx, target, grid);
  return m;
}

function cardDepth(ctx: PrefabContext, target: THREE.WebGLRenderTarget, grid: [number, number]): THREE.Material {
  const d = new THREE.MeshDepthMaterial({ map: target.textures[0]!, alphaTest: 0.42 });
  extend(d, 'veg-card-depth', (s) => {
    s.uniforms.cardGrid = { value: new THREE.Vector2(...grid) };
    s.vertexShader = swap(s.vertexShader, '#include <clipping_planes_pars_vertex>', `#include <clipping_planes_pars_vertex>\n${CARD_PARS}`);
    // the third row of the view matrix points from the scene to the light
    s.vertexShader = swap(s.vertexShader, '#include <project_vertex>', project('vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2])'));
    s.fragmentShader = swap(s.fragmentShader, '#include <common>', '#include <common>\nvarying vec4 vCardUv; varying float vCardMix;');
    s.fragmentShader = swap(s.fragmentShader, '#include <map_fragment>', 'diffuseColor.a = mix(texture2D(map, vCardUv.xy).a, texture2D(map, vCardUv.zw).a, smoothstep(0.15, 0.85, vCardMix));');
  });
  return patchWith(ctx)(d);
}

/** Main pass: every vertex is thrown away. Shadow pass: the light sees the silhouette of the plant for two triangles. */
function shadowCard(ctx: PrefabContext, target: THREE.WebGLRenderTarget, grid: [number, number]): THREE.Material {
  const m = new THREE.MeshBasicMaterial({ map: target.textures[0]!, alphaTest: 0.42, colorWrite: false, depthWrite: false });
  extend(m, 'veg-shadow-card', (s) => {
    s.vertexShader = swap(s.vertexShader, '#include <project_vertex>', 'vec4 mvPosition = vec4(0.0, 0.0, 1.0, 1.0); gl_Position = vec4(2.0, 2.0, 2.0, 1.0);');
  });
  m.userData.depthMaterial = cardDepth(ctx, target, grid);
  return m;
}
