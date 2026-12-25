import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Lens, clampFov, lensAngle, lensRadius } from '../src/render/lens';
import { gradeLut } from '../src/render/lut';
import { rotateSh } from '../src/render/sky';
import { rng } from '../src/render/noise';

const setup = (fovDeg: number, fisheye: number, w = 1920, h = 1080): Lens => { const l = new Lens(); l.setup({ fovDeg, fisheye }, w, h, 0.03, 4000, 1); return l; };

describe('lens', () => {
  it('maps the picture to rays and back', () => {
    for (const [fov, fish] of [[90, 0.1], [120, 0.5], [155, 0.7], [165, 1]] as const) {
      const l = setup(fov, fish), d = new THREE.Vector3(), p = new THREE.Vector2();
      for (const x of [-1, -0.4, 0, 0.7, 1]) for (const y of [-1, 0, 0.3, 1]) {
        l.direction(x, y, d);
        expect(d.length()).toBeCloseTo(1, 6);
        expect(l.picture(d, p)).toBe(true);
        expect(p.x).toBeCloseTo(x, 5); expect(p.y).toBeCloseTo(y, 5);
      }
    }
  });
  it('shows exactly the diagonal field of view', () => {
    for (const [fov, fish] of [[100, 0.3], [155, 0.6], [170, 1]] as const) {
      const d = setup(fov, fish).direction(1, 1, new THREE.Vector3());
      expect(THREE.MathUtils.radToDeg(Math.acos(-d.z)) * 2).toBeCloseTo(clampFov(fov, fish), 4);
    }
  });
  it('covers every point of the picture with a view, with a margin for bilinear taps', () => {
    for (const [fov, fish, w, h] of [[80, 0.2, 1920, 1080], [120, 0.5, 1920, 1080], [155, 0.6, 1920, 1080], [165, 1, 2560, 1080], [150, 0.5, 640, 480], [165, 0.9, 480, 900]] as const) {
      const l = setup(fov, fish, w, h), d = new THREE.Vector3(), q = new THREE.Vector3();
      for (let i = 0; i <= 20; i++) for (let j = 0; j <= 20; j++) {
        const x = i / 10 - 1;
        l.direction(x, j / 10 - 1, d);
        const v = l.views.length === 1 ? l.views[0]! : l.views[x < 0 ? 0 : 1]!, e = v.camera.extent;
        q.copy(d).applyAxisAngle(new THREE.Vector3(0, 1, 0), -v.yaw);
        expect(q.z).toBeLessThan(-0.05);
        expect(q.x / -q.z).toBeGreaterThan(e.x); expect(q.x / -q.z).toBeLessThan(e.y);
        expect(q.y / -q.z).toBeGreaterThan(e.z); expect(q.y / -q.z).toBeLessThan(e.w);
      }
      const pixels = l.views.reduce((s, v) => s + v.width * v.height, 0);
      expect(pixels).toBeLessThan(w * h * 1.18);
    }
  });
  it('has inverse radius functions for every projection', () => {
    for (const k of [0, 0.3, 0.5, 1]) for (const t of [0.01, 0.6, 1.3]) expect(lensAngle(lensRadius(t, k), k)).toBeCloseTo(t, 9);
  });
});

describe('sky light', () => {
  it('turns with the sky', () => {
    const r = rng(3), src = Array.from({ length: 9 }, () => [r() - 0.5, r() - 0.5, r() - 0.5]);
    const make = (c: readonly (readonly number[])[]) => { const s = new THREE.SphericalHarmonics3(); c.forEach((v, i) => s.coefficients[i]!.set(v[0]!, v[1]!, v[2]!)); return s; };
    for (const a of [0.4, 2.1, -1.2]) {
      const before = make(src), after = make(rotateSh(src, a, 2)), d = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3();
      for (let i = 0; i < 40; i++) {
        d.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize();
        before.getAt(d, x);
        after.getAt(d.applyAxisAngle(new THREE.Vector3(0, 1, 0), a), y);
        for (const k of ['x', 'y', 'z'] as const) expect(y[k]).toBeCloseTo(2 * x[k], 5);
      }
    }
  });
});

describe('grade', () => {
  const at = (lut: THREE.Data3DTexture, r: number, g: number, b: number): number[] => {
    const { data, width: n } = lut.image as unknown as { data: Uint16Array; width: number }, o = ((b * n + g) * n + r) * 4;
    return [0, 1, 2].map((k) => THREE.DataUtils.fromHalfFloat(data[o + k]!));
  };
  it('keeps grey neutral, rising and inside the display range', () => {
    const lut = gradeLut();
    let last = -1;
    for (let i = 0; i < 40; i++) {
      const c = at(lut, i, i, i);
      expect(Math.max(...c) - Math.min(...c)).toBeLessThan(0.004);
      expect(c[1]!).toBeGreaterThanOrEqual(last); last = c[1]!;
    }
    expect(at(lut, 0, 0, 0)[0]).toBeLessThan(0.04);
    expect(last).toBeGreaterThan(0.97);
  });
  it('stays inside the gamut for saturated light', () => {
    const lut = gradeLut({ saturation: 1.5, contrast: 1.3 });
    for (let i = 0; i < 40; i += 3) for (let j = 0; j < 40; j += 3) for (const v of at(lut, i, j, 39 - i)) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
  });
  it('warms up and cools down', () => {
    const grey = 25, warm = at(gradeLut({ temperature: 0.6 }), grey, grey, grey), cold = at(gradeLut({ temperature: -0.6 }), grey, grey, grey);
    expect(warm[0]!).toBeGreaterThan(warm[2]!); expect(cold[2]!).toBeGreaterThan(cold[0]!);
  });
});
