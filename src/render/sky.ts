// Sky, sun and everything that is derived from them: environment light, exposure, haze and the units of lamps.
import * as THREE from 'three';
import { SKY_GLSL } from '../core/assets-loader';
import type { LoadedSky, SkyInfo } from '../core/assets';
import type { EnvDef } from '../core/types';
import type { FrameBlock } from './frame';
import { FOG_GLSL, FRAME_GLSL, HDR_GLSL } from './glsl';

/** Illuminance in lux a camera would meet under each kind of sky. Only used to put lamps in proportion to daylight. */
const LUX: Record<SkyInfo['kind'], number> = { day: 60000, golden: 14000, overcast: 11000, dusk: 180, night: 14, indoor: 350 };
/** Luminous intensity in candela of a PrefabLight with intensity 1, "a bright LED bar". */
const LAMP_CANDELA = 90;
/** Haze of a clear day when the map does not ask for any: far hills need to recede. */
const AERIAL: Record<SkyInfo['kind'], number> = { day: 0.00016, golden: 0.00022, overcast: 0.00032, dusk: 0.00022, night: 0.00018, indoor: 0 };
const GLOW: Record<SkyInfo['kind'], number> = { day: 0.012, golden: 0.016, overcast: 0.004, dusk: 0.02, night: 0.02, indoor: 0 };

/** Exposure of a camera that lets the brightest clouds clip a little, relative to white paper = 1. */
const KEY: Record<SkyInfo['kind'], number> = { day: 1.5, golden: 1.4, overcast: 1.35, dusk: 1.15, night: 0.95, indoor: 1.35 };

/** Turns nine RGB coefficients (basis of THREE.SphericalHarmonics3) around the vertical axis, like Vector3.applyAxisAngle((0, 1, 0), angle). */
export function rotateSh(src: readonly (readonly number[])[], angle: number, scale = 1): number[][] {
  const c = Math.cos(angle), s = Math.sin(angle), r3 = Math.sqrt(3), c2 = c * c, s2 = s * s, sc = s * c;
  const mix = (...t: [number, number][]) => [0, 1, 2].map((q) => scale * t.reduce((a, [i, w]) => a + (src[i]?.[q] ?? 0) * w, 0));
  // Order of the basis: 1, y, z, x, xy, yz, 3zz-1, xz, xx-yy.
  return [
    mix([0, 1]), mix([1, 1]), mix([2, c], [3, -s]), mix([3, c], [2, s]), mix([4, c], [5, s]), mix([5, c], [4, -s]),
    mix([6, c2 - 0.5 * s2], [7, -r3 * sc], [8, (r3 / 2) * s2]), mix([6, r3 * sc], [7, c2 - s2], [8, -sc]), mix([6, (r3 / 2) * s2], [7, sc], [8, 1 - 0.5 * s2]),
  ];
}

export interface SkyState {
  info: SkyInfo;
  /** World direction towards the sun or moon; straight up without one. */
  sunDir: THREE.Vector3;
  hasSun: boolean;
  /** Scene units -> display units before eye adaptation. */
  exposure: number;
  /** Multiply the colour * intensity of a PrefabLight with this to get scene units (candela). */
  lampScale: number;
  /** Irradiance / pi of the open sky on level ground, scene units. */
  skyUp: THREE.Color;
}

export class Sky {
  /** Follows the sky for materials that do not pass through the patch; casts no shadow. */
  readonly sun = new THREE.DirectionalLight(0xffffff, 0);
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  environment: THREE.WebGLRenderTarget | null = null;
  state: SkyState | null = null;
  private pmrem: THREE.PMREMGenerator;
  private ground = new THREE.Color(0.15, 0.14, 0.11);
  private loaded: LoadedSky | null = null;
  private env: EnvDef | null = null;
  /** Irradiance of the sun on a surface facing it, scene units. */
  readonly irradiance = new THREE.Color();
  private rotation = 0;
  private fromBelow = new THREE.Color();
  private compose: THREE.ShaderMaterial;

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, private frame: FrameBlock) {
    this.pmrem = new THREE.PMREMGenerator(renderer);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const mat = new THREE.ShaderMaterial({
      name: 'Sky', depthWrite: false, depthTest: true, side: THREE.DoubleSide,
      uniforms: {
        tBase: { value: null }, tGain: { value: null }, amEnvMap: { value: null }, uGround: { value: new THREE.Color() }, uDisc: { value: new THREE.Color() }, uFade: { value: 1 },
      },
      vertexShader: /* glsl */ `
        varying highp vec3 vDir;
        void main() {
          // Far plane, so the sky only fills what the world left open.
          #ifdef USE_REVERSED_DEPTH_BUFFER
            gl_Position = vec4(position.xy, 0.0, 1.0);
          #else
            gl_Position = vec4(position.xy, 1.0, 1.0);
          #endif
          vec3 v = vec3((position.x + projectionMatrix[2][0]) / projectionMatrix[0][0], (position.y + projectionMatrix[2][1]) / projectionMatrix[1][1], -1.0);
          vDir = transpose(mat3(viewMatrix)) * v;
        }`,
      fragmentShader: /* glsl */ `
        ${FRAME_GLSL}
        varying highp vec3 vDir;
        uniform highp sampler2D tBase; uniform highp sampler2D tGain; uniform samplerCube amEnvMap; uniform vec3 uGround; uniform vec3 uDisc; uniform float uFade;
        #define AM_ENV amEnvMap
        ${HDR_GLSL}
        ${FOG_GLSL}
        ${SKY_GLSL}
        void main() {
          vec3 d = normalize(vDir);
          vec3 c = skyBackground(tBase, tGain, amEnvDir(d)) * amExpo.w;
          float mu = dot(d, amSun.xyz);
          // Disc with darker rim and an aureole that thin haze always has.
          float rim = clamp((mu - 0.9999892) / (1.0 - 0.9999892), 0.0, 1.0);
          c += uDisc * smoothstep(0.0, 0.12, rim) * (0.45 + 0.55 * sqrt(rim));
          // Below the horizon: ground in the light of this sky, hidden by haze with distance.
          float below = smoothstep(0.004, -0.004, d.y);
          float reach = d.y < -0.0005 ? min((max(amCam.y - amFogA.z, 1.5)) / -d.y, 9000.0) : 9000.0;
          c = mix(c, uGround, below);
          gl_FragColor = vec4(amEncode(amApplyFog(c, amCam.xyz + d * reach)), 0.0);
        }`,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1000;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.raycast = () => undefined;
    frame.attach(mat);
    this.compose = new THREE.ShaderMaterial({
      name: 'SkyLight', depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      uniforms: { tLight: { value: null }, uGround: { value: new THREE.Color() } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      // The lower half of a sky picture is empty. Sunlit ground there gives walls and ceilings their warm light from below.
      fragmentShader: 'varying vec2 vUv; uniform sampler2D tLight; uniform vec3 uGround; void main() { float y = sin((vUv.y - 0.5) * 3.14159265); gl_FragColor = vec4(mix(uGround, textureLod(tLight, vUv, 0.0).rgb, smoothstep(-0.10, 0.015, y)), 1.0); }',
    });
    this.sun.name = 'sun';
    scene.add(this.sun, this.sun.target, this.mesh);
  }

  /** Mean albedo of the surroundings, for the light that comes from below. */
  setGround(c: THREE.Color): void {
    if (this.ground.equals(c)) return;
    this.ground.copy(c);
    if (this.loaded && this.env) this.bakeLight();
  }

  apply(sky: LoadedSky, env: EnvDef): SkyState {
    this.loaded = sky;
    this.env = env;
    const info = sky.info, k = info.kind, f = this.frame;
    this.rotation = THREE.MathUtils.degToRad(env.sky_rotation ?? 0);
    const sunDir = new THREE.Vector3(0, 1, 0);
    if (info.sun) sunDir.set(...info.sun.dir).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), this.rotation);
    let hasSun = !!info.sun && info.sun.intensity > 0 && sunDir.y > 0.005 && (env.sun_intensity ?? 1) > 0;
    this.irradiance.setRGB(0, 0, 0);
    if (hasSun) this.irradiance.setRGB(...info.sun!.color).multiplyScalar(info.sun!.intensity * (env.sun_intensity ?? 1));
    const flood = env.floodlight;
    if (flood) {
      if (flood.azimuth !== undefined) { const az = THREE.MathUtils.degToRad(flood.azimuth); sunDir.set(Math.sin(az), 0, -Math.cos(az)); }
      const flat = Math.hypot(sunDir.x, sunDir.z), up = THREE.MathUtils.degToRad(flood.elevation), k2 = flat > 1e-4 ? Math.cos(up) / flat : 0;
      sunDir.set(sunDir.x * k2, Math.sin(up), sunDir.z * k2).normalize();
      this.irradiance.set(flood.color ?? '#ffffff').multiplyScalar((flood.lux * Math.PI) / (info.lux ?? LUX[k]));
      hasSun = flood.lux > 0;
    }
    f.setAt('prDim', 3, flood ? 1 / flood.radius : 0);

    const sh = new THREE.SphericalHarmonics3();
    info.sh.forEach((c, i) => { sh.coefficients[i]?.set(c[0]!, c[1]!, c[2]!); });
    const up = sh.getIrradianceAt(new THREE.Vector3(0, 1, 0), new THREE.Vector3()).multiplyScalar(1 / Math.PI);
    const exposure = KEY[k] * info.exposure * 2 ** (env.exposure ?? 0);
    const state: SkyState = {
      info, sunDir, hasSun, exposure, skyUp: new THREE.Color(Math.max(up.x, 0), Math.max(up.y, 0), Math.max(up.z, 0)),
      // White paper in this light has radiance 1, so an irradiance of pi stands for `lux`.
      lampScale: (LAMP_CANDELA * Math.PI) / (info.lux ?? LUX[k]),
    };
    this.state = state;

    const u = this.mesh.material.uniforms;
    u.tBase!.value = sky.background; u.tGain!.value = sky.gain;
    this.bakeLight();

    const c = Math.cos(this.rotation), s = Math.sin(this.rotation);
    f.set('env0', c, 0, -s, 0); f.set('env1', 0, 1, 0, 0); f.set('env2', s, 0, c, 0);
    this.scene.environmentRotation.set(0, this.rotation, 0);

    const fog = env.fog;
    const base = AERIAL[k];
    const density = Math.max(fog?.density ?? 0, base);
    f.set('fogA', density, fog?.height_falloff ?? (fog ? 0.012 : 0.0012), fog?.base_y ?? 0, 1 - (fog?.max_opacity ?? 1));
    const tint = new THREE.Color(fog?.color ?? '#000000');
    f.set('fogB', tint.r, tint.g, tint.b, fog?.color ? 0.65 : 0);
    // Droplets of real fog scatter all colours alike, clean air prefers blue.
    f.set('fogC', 3.2, 0.72, density < 0.0015 ? 1 : 0.25, env.weather?.type === 'rain' ? env.weather.amount : 0);
    f.set('sun', sunDir.x, sunDir.y, sunDir.z, hasSun ? GLOW[k] * (flood ? flood.glow ?? 0 : 1) : 0);
    this.sun.position.copy(sunDir).multiplyScalar(100);
    this.sun.updateMatrixWorld();
    f.setAt('misc', 2, sunDir.y);
    this.expose(exposure);
    return state;
  }

  /** Cloud shadows only make sense where the sky shows separate clouds. */
  get cloudShadow(): number {
    const s = this.state;
    if (!s?.hasSun || s.info.kind === 'night') return 0;
    return s.info.tags.some((t) => /cloudy|partly|clouds/.test(t)) ? 0.55 : 0;
  }

  /** Everything the camera sees is exposed while drawing, so half floats and the MSAA resolve work around display white. */
  expose(e: number): void {
    const f = this.frame, s = this.state;
    if (!s) return;
    const ambient = this.env?.ambient_intensity ?? 1, sun = this.irradiance;
    const night = s.info.kind === 'night' || s.info.kind === 'dusk' ? 1.5 : s.info.kind === 'indoor' ? 1.2 : 1;
    f.setAt('expo', 0, e); f.setAt('expo', 1, night * (e / s.exposure) ** 0.5); f.setAt('expo', 3, e * ambient);
    f.set('sunCol', sun.r * e, sun.g * e, sun.b * e, this.cloudShadow);
    this.sun.color.setRGB(1, 1, 1);
    this.sun.color.copy(sun);
    this.sun.intensity = e;
    this.sun.visible = true;
    this.scene.environmentIntensity = e * ambient;
    const u = this.mesh.material.uniforms;
    // Radiance of the disc from its irradiance and solid angle, limited to what the bloom can digest.
    (u.uDisc!.value as THREE.Color).copy(sun).multiplyScalar(this.env?.floodlight ? 0 : Math.min(e / 6.8e-5, 2500 / Math.max(sun.r, sun.g, sun.b, 1e-6)));
    (u.uGround!.value as THREE.Color).copy(this.groundRadiance()).multiplyScalar(e);
  }

  /** World space SH of the sky light, rotated with the sky. */
  get sh(): number[][] { return rotateSh(this.state?.info.sh ?? [], this.rotation, this.env?.ambient_intensity ?? 1); }
  private groundRadiance(): THREE.Color {
    // Floodlights reach only a small part of the ground that this stands for.
    const s = this.state!, sun = this.irradiance, sin = this.env?.floodlight ? 0 : Math.max(s.sunDir.y, 0) / Math.PI;
    // Not all of the ground is in the sun.
    return this.fromBelow.setRGB((s.skyUp.r + sun.r * sin * 0.75) * this.ground.r, (s.skyUp.g + sun.g * sin * 0.75) * this.ground.g, (s.skyUp.b + sun.b * sin * 0.75) * this.ground.b);
  }

  private bakeLight(): void {
    const r = this.renderer, src = this.loaded!.light, img = src.image as { width: number; height: number };
    const w = Math.min(1024, img.width || 512), h = w / 2;
    const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping });
    this.compose.uniforms.tLight!.value = src;
    (this.compose.uniforms.uGround!.value as THREE.Color).copy(this.groundRadiance());
    const quad = new THREE.Mesh(this.mesh.geometry, this.compose);
    quad.frustumCulled = false;
    const before = r.getRenderTarget();
    r.setRenderTarget(rt);
    r.render(quad, new THREE.OrthographicCamera());
    rt.texture.mapping = THREE.EquirectangularReflectionMapping;
    const old = this.environment;
    this.environment = this.pmrem.fromEquirectangular(rt.texture) as THREE.WebGLRenderTarget;
    r.setRenderTarget(before);
    rt.dispose();
    this.scene.environment = this.environment.texture;
    this.mesh.material.uniforms.amEnvMap!.value = this.environment.texture;
    old?.dispose();
  }

  dispose(): void {
    this.environment?.dispose();
    this.pmrem.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.compose.dispose();
  }
}
