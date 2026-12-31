# AIRMODE architecture

AIRMODE is an open source (GPL-3.0-or-later) acro FPV simulator that runs in a browser tab: Rust/WebAssembly physics and flight
controller, three.js WebGL2 renderer, Preact UI, no server of its own. The reference points are Uncrashed and Liftoff. It is a finished game, not a tech demo:
training first, deep drone building and Betaflight-grade tuning, 29 maps, a map designer.

## Conventions

- World frame = three.js: +Y up, right handed, metres, seconds. Body frame: +X right, +Y up, **-Z forward**, origin at the CG.
- Pilot axes `[roll, pitch, yaw]` in deg/s: + roll right, + nose **down** (stick forward), + yaw right.
- Motors in Betaflight order: 0 rear right, 1 front right, 2 rear left, 3 front left.
- Flat parameter/state/input blocks come from `schema/params.mjs` -> `npm run gen`. Never hard-code an index.
- All user-visible text is bilingual `L10n {en, tr}`. Turkish is written like a Turkish FPV pilot would say it, with proper ç ğ ı İ ö ş ü.
- The other ten languages are catalogs in `src/locales/<lang>.json`, keyed by the English text and loaded only when chosen (`src/core/i18n.ts`). English put together at run time is found by patterns (`Prop {0} broken`); where that cannot work, build the text with `X(key, values, en, tr)`. After changing texts run `node tools/i18n.mjs keys` and `node tools/i18n.mjs check`; `todo` and `merge` hand the missing keys to a translator and take them back. A missing key shows English.
- The OSD speaks English (and Turkish): its pixel letters have no other alphabets, and real goggles do the same.
- Brands and part names are invented, specs are realistic. No real trademarks (protocol names such as ELRS-like "ELR 250 Hz" are fine, Betaflight may be named as the origin of the control loop).
- Assets are CC0 only and are listed in the manifest credits.
- Comments explain why, not what. No dead code, no TODOs left behind.

## Source tree and owners

| Path | Content |
| --- | --- |
| `schema/` | parameter schema, codegen source |
| `sim/crates/am-core` | generated tables, math, traits |
| `sim/crates/am-fc` | flight controller (Betaflight port) |
| `sim/crates/am-vehicle` | rigid body, motors, props, battery, aero, IMU, contacts |
| `sim/crates/am-world` | heightfield + BVH collision, moving objects, irradiance probe baker |
| `sim/crates/am-terrain` | terrain generation and erosion |
| `sim/crates/am-wasm` | C ABI, radio link, main loop, blackbox ring |
| `src/sim/` | TypeScript bridge to the wasm module and its worker |
| `src/core/` | types, event bus, i18n, storage, settings, asset loader (`assets-loader.ts`) |
| `src/render/` | Engine: renderer, sky, light, shadows, fog, probes, post, goggles feed, quality |
| `src/world/` | map -> scene: `build.ts`, `terrain/`, `water/`, `vegetation/`, `prefabs/`, `gates.ts` |
| `src/drone/` | parts database, presets, 3D model, DroneConfig -> sim params |
| `src/input/`, `src/audio/`, `src/osd/` | sticks, sound, on-screen display |
| `src/game/` | session loop, cameras, race, training, freestyle, ghosts, replay |
| `src/net/` | rooms: finding each other, connections, room state, motion of the others |
| `src/editor/` | map designer |
| `src/ui/` | screens and design system |
| `src/maps/` | the built-in maps |
| `dev/` | one test page per module (`dev/<module>.html` + `.ts`), only imports that module |
| `tools/` | codegen, wasm build, asset pipeline, screenshots |

Work only in the paths you own. If a contract file has to change, make the smallest additive change and say so in your report.
Several people edit this tree at once: never run `git commit/stash/checkout/reset`, never run a formatter over the whole tree, never delete files you did not create.

## Module APIs

```ts
// src/core/assets-loader.ts
class Assets {
  static load(renderer: THREE.WebGLRenderer, base?: string): Promise<Assets>;  // reads assets/manifest.json, sets up KTX2/meshopt decoders
  readonly manifest: Manifest;
  texture(id: TextureId): Promise<LoadedTextureSet>;   // cached, repeat wrapping, anisotropy set. Unknown id -> neutral checker set + console.warn
  model(id: ModelId): Promise<LoadedModel>;            // cached; { info, lods: {distance, parts:{geometry, material, matrix}[]}[], collider?, bounds }
  sky(id: SkyId): Promise<{ info: SkyInfo; light: THREE.Texture; background: THREE.Texture }>;
  json<T>(path: string): Promise<T>;
  dispose(ids?: string[]): void;
}

// src/render/engine.ts
class Engine {
  static create(canvas: HTMLCanvasElement, settings: GraphicsSettings): Promise<Engine>;   // also loads Assets
  readonly renderer; readonly scene; readonly camera: THREE.PerspectiveCamera; readonly assets: Assets; readonly materials: Materials;
  setEnvironment(env: EnvDef): Promise<void>;            // sky, sun, fog, exposure, grade, weather uniforms
  setProbes(v: ProbeVolumeData | null): void;            // src/world/probes.ts produces it
  setLens(l: { fovDeg: number; fisheye: number; aspect?: number }): void;  // fov is the diagonal field of view of the FPV camera
  setFeed(f: { style: 'clean'|'digital'|'analog'; signal: number /* 0..1 */; vignette; grain; sharpen }): void;
  applySettings(g: GraphicsSettings): void;
  render(dt: number): void;                              // camera transform is set by the caller
  resize(): void;
  readonly stats: { fps; frameMs; gpuMs; calls; triangles; scale };
  screenshot(w?: number, h?: number): Promise<Blob>;
  // Additions: world
  setLights(list: MapLight[]): void;                     // real-time lamps of the map, the nearest ones light the scene. engine.lights (LightPool) adds and moves single lamps
  setWind(x, z, turbulence, gust); setWetness(v); setGround(color);                 // change while flying without setEnvironment
  readonly sun: { dir, color, visible }; readonly environmentSh; readonly lampScale; readonly exposure;   // for bakers and custom shaders
  invalidateShadows(): void;                             // after something large appeared or vanished
  // Additions: camera. setLens(null) = flat picture with camera.fov (editor, garage). setFeed also takes multipath 0..1 (reflections, analog ghosts),
  // standard 'pal'|'ntsc' and drops 0..1 (water on the lens, pass Weather.lens)
  cut(): void;                                           // the camera jumped: no smear across the cut, exposure fits at once
  project(world, out): boolean; ray(x, y, out): Ray;     // through the lens, picture coordinates 0..1 from the top left
  // Additions: life cycle
  precompile(root?): Promise<void>;                      // compiles in the background, then draws one picture. Call it before a map is shown
  onContext(cb: (e: 'lost' | 'restored') => void); readonly contextLost; readonly timings;   // GPU ms per pass (medians)
  dispose(): void;
}
class Materials {                                         // src/render/materials.ts, implements the material part of PrefabContext
  material(texture: TextureId, opts?: MaterialOpts): THREE.MeshStandardMaterial;   // sync: textures stream in, average colour until then
  plain(opts): THREE.MeshStandardMaterial;
  patch<T extends THREE.Material>(m: T, opts?: MaterialOpts & { wind?: boolean }): T;   // fog, probes, cascaded shadows, LOD dither; call for EVERY custom material in the world
  adopt(model: LoadedModel): LoadedModel;                // patches all parts of a glTF model
  settled(): Promise<void>; trim(scene): void;           // all requested textures arrived; forget materials nobody draws any more (after a map was disposed)
  // patch() and material() also take translucency 0..1, glass, fade (distance range by fadeRange(geometry, near, far, band)), local (mapping sticks to a moving object)
}

// src/world/build.ts
function buildWorld(def: MapDef, engine: Engine, sim: Sim | null, onProgress?: (p: number, label: L10n) => void): Promise<LiveWorld>;
interface LiveWorld extends BuiltWorld {                  // edits a running map: addObject, updateObject, removeObject, batch, pick, raycast, objectBounds, setEnvironment,
  /* ... */                                               // rebuildTerrain/Water/Grass, refreshCourses, refreshScatter, syncPhysics, rebake, problems (see the comments in the file)
}
// src/world/gates.ts               gateCrossed(gate, p0, p1, radius): 'pass' | 'wrong_way' | null
// src/world/validate.ts            readMap(json: unknown): { map, problems } | null   untrusted input, clamps everything;  validateMap(def, info?): MapProblem[]
// src/world/prefabs/context.ts     prefabs that keep materials or textures of their own free them with ctx.onDispose(fn) and ctx.onTrim(used => ...)
// dev/world.html                   viewer for every module: ?prefab=<id>;<param>=<value>,<id2>  ?category=<category or tag>  ?map=<id or url>  ?stress=4000  (more in dev/world.ts)
// src/world/prefabs/registry.ts
function registerPrefabs(defs: PrefabDef[]): void; function getPrefab(id: string): PrefabDef | undefined; const allPrefabs: () => PrefabDef[];
// src/world/terrain/terrain.ts
class Terrain {
  static create(def: TerrainDef, engine: Engine, env: EnvDef, sim: SimTools): Promise<Terrain>;
  root; n; size; heights: Float32Array; materialIds: Uint8Array;      // n*n samples, row major x then z, live arrays
  height(x, z): number;                                               // exact collision surface; beyond the square it follows the horizon scenery
  normal(x, z, out): out;
  layerWeight(layer, x, z): number; grassDensity(x, z): number;       // 0..1; density = sum of layer.grass * weight
  color(x, z, out: THREE.Color): out;                                 // mean linear ground albedo, to tint grass roots and far foliage
  readonly generated: Float32Array; readonly paintData: Uint8Array;   // heights before sculpting; 512*512 RGBA8 paint channels
  sculpt(stroke: (grid: { n; size; heights }) => Rect | null): Rect | null;       // e.g. terrain.sculpt((g) => sculptor.dab('raise', brush, dt))
  paint(stroke: (data: Uint8Array, size: number) => Rect | null): Rect | null;    // Rect = inclusive sample range {x0,z0,x1,z1}
  refreshHeights(rect?: Rect); refreshPaint(rect?: Rect);             // after changing the arrays directly (undo)
  setLayers(layers: TerrainLayer[]): Promise<void>;                   // new rules or textures without generating again
  serialize(): { sculpt?: string; paint?: string };                   // fields of TerrainDef
  update(dt, t, camera); dispose();
  readonly ready: Promise<void>;                                      // woods, hedges and skylines beyond the square; create() does not wait for them, a loading screen should
  readonly albedo: THREE.Color;                                       // mean ground colour for engine.setGround
  readonly version: number;                                           // grows with every change of heights or layers
  setBrushRing(x, z, radius);                                         // editor cursor drawn on the ground, radius 0 hides it
  setWater({ y, sigma, still } | null); colorMap(): DataArrayTexture; uniforms;    // used by Water and Grass
}
// src/world/terrain/shader.ts      TERRAIN_HEIGHT: GLSL `float terHeight(vec2 lattice)`, the height the ground really has inside and outside the square (with Terrain.uniforms)
//                                  lateFunctions(material, glsl): puts GLSL that uses declarations of the material patch in front of main(), call after materials.patch
// src/world/water/water.ts         class Water { constructor(def: WaterDef, engine: Engine, terrain?: Terrain); root; update(dt, t, camera); dispose() }
//                                  WaterDef.frozen = ice with cracks and blown snow. Physics: heights below water.y are ice, so collision takes max(height, water.y) and env.water_y stays off
// src/world/weather/weather.ts     class Weather { constructor(engine: Engine, env: EnvDef, terrain?: Terrain); root; setEnvironment(env); lens: number /* 0..1 drops on the lens */; update(dt, t, camera, velocity?: Vector3); dispose() }
// src/world/vegetation/index.ts    registers tree/bush/rock prefabs; class Grass { constructor(terrain, def, engine); root; update(...); dispose() }

// src/drone/index.ts
const PARTS: Part[]; const PRESETS: DroneConfig[]; part<T>(id): T;
function toSimParams(c: DroneConfig, g?: GameplaySettings): Float32Array;             // full PARAM_COUNT block
function buildDroneModel(c: DroneConfig, engine: Engine): Promise<DroneModel>;
function checkCompatibility(c: DroneConfig): DroneStats['issues'];

// src/sim/sim.ts                   class Sim (main thread) and class SimTools (worker: terrain, probes, bench)
// src/input/index.ts               class Input { constructor(c: ControlSettings); poll(dt: number): InputFrame; gamepads(): ...; startCalibration(): Calibration; dispose() }
// src/audio/index.ts               class GameAudio { constructor(a: AudioSettings); resume(); setDrone(c: DroneConfig); update(state: Float32Array, listener, dt); setAmbience(ids); play(name, gain?, pos?); dispose() }
// src/osd/index.ts                 class Osd { constructor(canvas: HTMLCanvasElement, s: OsdSettings); draw(state: Float32Array, extra: OsdExtra): void; resize() }
```

`window.__ready = true` marks a page as ready for screenshots; `window.__app` exposes whatever is handy for scripted checks.

## Interface

- `src/ui/index.tsx`: `mountUi(root)` draws the start screen at once (`bootProgress(0..1, label)`, `bootError({kind, detail})`), the menu follows when the store is loaded. `loadContent()` gives it maps, drones and lessons; `launch(req)` in `src/ui/content.ts` starts a session behind the loading screen.
- Screens are `route.value.screen` (`go`, `back` in `src/core/store.ts`). A screen shows the engine picture behind it: ask for a view with `app.showroom(drone, view)`.
- **Design kit**: import from `src/ui/kit` only (buttons, fields, sliders, tabs, lists, dialogs, toasts, graphs, icons). Colours, type and spacing are the variables in `src/ui/theme.css`. Colour has one meaning everywhere: yellow = main action or needle, red = danger or slower, green = done or faster, blue = information or ghost, white plate = selected. Keyboard, gamepad and radio navigation work by themselves for everything focusable; a panel that must catch the pointer needs `data-hit`.
- **In flight** the game writes the signals of `src/ui/hud-state.ts` and calls `showLap`, `showSplit`, `pushTrick`, `note`; the interface only reads them. `resetHud()` before a new run. `sticks` is a plain object that is written every frame without garbage.
- Map pictures are `public/assets/maps/<id>.webp` (1600x900) and `<id>-s.webp` (480x270). Without one the interface shows a plain ground.
- Lazy modules by convention: `src/ui/garage` exports `Garage`, `Tune` and optionally `TunePanel` (tuning in the pause menu); `src/ui/blackbox` exports `Blackbox`, `BlackboxView`, `BlackboxActions`; `src/ui/replays` exports `ReplayAnalysis`.
- `dev/ui.html` shows every screen and overlay by address: `?screen=maps`, `?overlay=race`, `?setup`, `?boot`, `?kit`, plus `&lang=tr&bg=track&pad=touch`.

## Flying together

A static site has no server, so one browser is the host and the others connect to it (star, not mesh: seven connections at most for one, one for the rest).

- **Finding each other** (`exchange.ts`, `meet.ts`, `secret.ts`): short signed notes over six public Nostr relays, ephemeral kind 24517, asked for with `limit: 0` because some relays keep them for minutes. Listed rooms announce themselves on one common topic every 20 s and when somebody asks. The topic of a room and the key that locks every note there come from its code (PBKDF2), so a relay learns neither the code nor who knocks. WebRTC descriptions, which contain IP addresses, are sealed again for the one browser they are for (ECDH, AES-GCM). `@noble/secp256k1` (MIT) signs the notes.
- **Connection** (`link.ts`): one ordered channel for JSON messages, one unordered channel without repeats for flight data. STUN only, no TURN.
- **Room** (`room.ts`, `protocol.ts`): the host holds `RoomState` and sends all of it after every change. Phases: lobby, loading, race, results, or free. Whatever arrives was written by a stranger: `protocol.ts` copies known fields and clamps them, the host limits messages, packets, drones and map requests of each guest. Messages about a flight carry its round. Raise `PROTOCOL` when old and new pages cannot play together.
- **Flight** (`src/game/online.ts`, `src/game/pilot.ts`): every pilot simulates only the own drone and sends 33 bytes 30 times a second. `track.ts` shows the others 50 to 150 ms in the past, between known packets. The race clock is the clock of the host (`SharedClock`), it does not stop for a pause.
- **Interface** (`src/ui/online.ts`): `room` is a signal, `hud.together` says whether the running flight belongs to it. An own map of the host travels packed as in a share link and flies as `room-<hash>` at the guests, without records.

`tests/net.test.ts` runs whole rooms over a wire in memory. For the real thing open two private windows.

## Rendering contract

- WebGL2 through `THREE.WebGLRenderer`, linear HDR half float targets, reversed or logarithmic depth is up to the engine (near 0.02 m on whoops, far 4 km on mountains: no z-fighting on props and gates).
- Every material in the world passes through `Materials.patch`. The patch adds: cascaded sun shadows, aerial perspective (fog colour sampled from the blurred sky in view direction, height falloff), probe volume GI, specular occlusion from the probes, screen-door LOD cross-fade.
- **Probe volume**: three RGBA16F 3D textures for R, G, B holding `(L0, L1x, L1y, L1z)`; irradiance/pi for normal n is close to `L0 + dot(L1, n)`, sky light included. The shader evaluates it with a curve of the same mean and direction that cannot turn negative (`amProbeEval`); it is black when L0 is 0, so the baker keeps `|L1| <= 2 L0`. Inside the volume (soft 1-cell border) it replaces the ambient diffuse of the environment map; the specular of the environment map is multiplied with `clamp(lum(probe)/lum(sky irradiance), 0, 1)`. Outside, the plain environment light is used. Data: `ProbeVolumeData { min: Vec3; max: Vec3; dims: Vec3; r: Uint16Array; g: Uint16Array; b: Uint16Array }` (half floats).
  The shader does not evaluate that sum literally: next to a patch of sunlight it turns negative and stains the wall black. It uses a curve with the same mean and direction that stays above zero (`amProbeEval` in `src/render/glsl.ts`), and samples the volume 0.45 cells along the normal plus 0.3 cells towards the camera. The border fades over one cell outside `min`/`max`, so fit the volume to the room, not larger. Probes inside walls (L0 < 0 from the baker) must be filled before `setProbes`.
- **Instancing** (`src/world/instancing.ts`): every prefab object is drawn by `InstanceBatch` meshes, `isBatchedMesh === true`, one instanced multi-draw per material. Custom vertex code must honour `USE_BATCHING` (`batchingMatrix`, exactly like the three.js chunks) and `USE_BATCHING_COLOR`. The LOD cross-fade of an instance comes from `float getBatchingFade()`, which the patched chunk `batching_pars_vertex` defines together with the macro `AM_BATCH_FADE`: `v` in -1..1, pass it through a (flat) varying and with a screen-door threshold `b` in 0..1 keep the pixel when `v >= 0.0 ? b < v : b >= 1.0 + v` (1 = opaque, no fade). Without the macro the fade is 1.
- Light-view passes that do not run through three's own shadow map set `camera.userData.shadow = true`, so that the batches use their shadow LODs and light culling. Materials with alpha test or vertex motion put a matching depth material in `material.userData.depthMaterial` (it becomes `customDepthMaterial`).
- **Vertex attributes** the patch reads when they exist: `aWear` vec3 (dirt in cavities 0..1, worn edges 0..1, 0.5), `aWind` vec4 (sway, flutter, phase, all 0..1, then 0.5; needs `wind: true`), `aRange` vec4 (written by `fadeRange`; needs `fade: true`).
- **Cutouts**: opaque standard materials with `alphaTest` get alpha to coverage as long as MSAA is on. The engine owns `alphaToCoverage` and the blend state of those materials, setting them by hand has no effect.
- **Custom shaders** (`ShaderMaterial` through `Materials.patch`): write linear light that is already exposed, 1 = display white, to `gl_FragColor` at the end of `main()`. The patch adds the haze and the encoding of highlights behind it. The uniform block `AmFrame` (camera, sun, exposure, wind, wetness, see `src/render/frame.ts`) and `vAmPos` (world position) are there. Multiply scene radiance with `amExpo.x` and emitters with `amExpo.y`. The alpha of an opaque material is the share of ambient light that the occlusion pass may darken: 0 = none.
- **Layers**: objects on `LAYER_SHADOW_ONLY` (from `src/render/engine.ts`) cast shadows and are not drawn.
- Lights: one shadowed sun or moon with cascades, up to 8 real-time point/spot lights near the camera, everything else is baked into the probes or emissive with bloom.
- Look: photographic. Correct exposure, neutral AgX/ACES-like tone curve, real texel density (metres, never stretched), contact shadows, dirt and edge wear, no pure black, no plastic look, no empty horizons.

## Budgets

| | low | medium | high | ultra |
| --- | --- | --- | --- | --- |
| target | integrated GPU 60 fps 720p-900p | GTX 1060 90 fps 1080p | RTX 3060 144 fps 1080p | everything on |
| triangles per frame | 0.4 M | 0.9 M | 1.8 M | 3.5 M |
| draw calls (with shadows) | 250 | 450 | 700 | 1000 |

First load (menu) under 6 MB transferred, a map under 25 MB, wasm under 400 KB, sim step under 1.5 ms per 16 ms frame. No per-frame garbage in the flight loop.

How the budgets are kept:

- The FPV lens draws two views. Everything with many triangles is culled per view: prefab batches on their own, terrain, grass and woods through `engine.beforeDraw`.
- Shadow views take the level of detail that fits the size of their texels, not the one the camera sees. What lies flat on the ground (roads, paving) and window frames cast nothing (`Build.shadow(false, ...)`, `caster` of a part names a simpler shape). Patches of the ground that are nowhere as steep as the sun is high are left out as well (`rise` in `terrain/lod.ts`).
- `Assets.setLimit()` cuts textures at download: the levels of a KTX2 file are stored from small to large, `mips` in the manifest says where each one ends, a `Range` request brings only the beginning (`src/core/ktx2-cut.ts`, also handled by `tools/sw.js`). Low loads about a quarter, medium half, high leaves out levels beyond 490 pixels per metre. A better preset chosen in flight loads the missing levels, the ones of the ground included.
- The scene, its effects and the goggles are drawn at `engine.drawn`, smaller than the canvas (`engine.size`) when the resolution setting
  is below 100 % or the pacer saves. `src/render/upscale.ts` enlarges the finished picture with FSR 1 (EASU, then RCAS) or a plain stretch.
  Passes that size their own targets after the picture (water mirror, rain) use `drawn`.
- `src/render/pace.ts` moves the resolution. It gives up when a lower one does not help (the processor is the limit), checks that verdict on the way back up, and waits longer after every failed step up, so it cannot swing.
- The first preset comes from the name of the graphics chip (`src/ui/lib/gpu.ts`), an unknown name gets medium or low, a software renderer
  the safe settings. Phones and tablets (`src/core/device.ts`) take `presetFor()` in `src/core/defaults.ts` and a pixel cap in the engine.
- `src/game/trouble.ts` remembers a lost graphics context and, on phones, a map that never showed its first picture; the next start lowers
  the preset one step. Eight seconds below 20 fps in flight do the same (`App.relieve`).
- Nothing in the flight loop waits for the graphics card. Reading pixels back is a round trip through the browser's GPU process, which
  waits for whole frames when the card is the limit (20 ms per read on a busy machine). The light meter of the eye adaptation therefore
  answers through occlusion queries (`src/render/meter.ts`, 16 bits of the mean, two control draws, the old read back as fallback).
- The engine leaves out draws that have no instance to draw (`isEmpty` in `src/render/engine.ts`): batches with nothing in a view, the
  half of the ground and grass that belongs to the other eye. three.js would set up their material first, a third of all draws in a city.
  Still pictures draw everything, so the picture behind the loading screen still compiles every program.
- Loading: `CarBody.of()` keeps one body per car model (its distance tables were built again for every colour and for the dry run), and
  batches copy vertices straight from the arrays instead of through `getX()`; `tests/perf.test.ts` holds both to the old results.

## Working on this machine

- Dev server: `http://localhost:5199` is already running (hot reload off, just reload the page). Do not start another one.
- Pictures: `node tools/shot.mjs --url "/dev/<page>.html?..." --out .cache/shots/<name>.png` then look at the file. It waits for a browser slot, RAM is tight: never launch browsers in another way. Take few, purposeful pictures (use `--shots` for several views of one load) and look at every one critically. `--profile <prefix>` writes a CPU and allocation profile of the `--shots` steps whose name starts like that.
- The GPU is shared with other programs, so fps numbers are noisy. Judge cost with draw calls, triangles and `EXT_disjoint_timer_query` medians.
- Rust: `node tools/cargo.mjs test --release -p am-xx`, wasm: `npm run sim`. Types: `npx tsc --noEmit` (ignore errors in files of other owners).
- Unit tests in `tests/*.test.ts`, run with `npx vitest run tests/<file>`.
