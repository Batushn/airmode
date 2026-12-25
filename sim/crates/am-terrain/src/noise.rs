//! Gradient noise with analytic derivatives and the fractal sums built on it.
use crate::simd::{F4, U4};

#[inline(always)]
fn mix(mut h: U4) -> U4 {
    h = h.xor(h.shr(15)).wmul(U4::splat(0x2C1B_3C6D));
    h = h.xor(h.shr(12)).wmul(U4::splat(0x297A_2D39));
    h.xor(h.shr(15))
}
/// 0..1
pub fn rand2(x: i32, z: i32, seed: u32) -> f32 {
    let mut h = (x as u32).wrapping_mul(0x9E37_79B1) ^ (z as u32).wrapping_mul(0x85EB_CA77) ^ seed.wrapping_mul(0xC2B2_AE3D);
    h = (h ^ (h >> 15)).wrapping_mul(0x2C1B_3C6D);
    h = (h ^ (h >> 12)).wrapping_mul(0x297A_2D39);
    ((h ^ (h >> 15)) >> 8) as f32 * (1.0 / 16_777_216.0)
}

pub struct Noise {
    pub seed: u32,
}

#[derive(Clone, Copy)]
pub struct Sample {
    pub v: F4,
    pub dx: F4,
    pub dz: F4,
}

impl Noise {
    pub fn new(seed: u32) -> Self {
        Noise { seed }
    }
    /// Four values in about -1..1 with their derivatives (quintic fade, so the slope is continuous too).
    /// Gradients are random points of a square: varying length gives calm and busy regions, as in nature.
    #[inline(always)]
    pub fn at4(&self, x: F4, z: F4, layer: u32) -> Sample {
        let (fx, fz) = (x.floor(), z.floor());
        let (u, w) = (x - fx, z - fz);
        let s = U4::splat(self.seed.wrapping_add(layer.wrapping_mul(0x1F12_3BB5)).wrapping_mul(0xC2B2_AE3D));
        let kx = fx.to_int().wmul(U4::splat(0x9E37_79B1));
        let kz = fz.to_int().wmul(U4::splat(0x85EB_CA77)).xor(s);
        let kx1 = kx.wadd(U4::splat(0x9E37_79B1));
        let kz1 = fz.to_int().wadd(U4::splat(1)).wmul(U4::splat(0x85EB_CA77)).xor(s);
        // 1.45 / 32768 brings the usual extremes close to -1..1
        const N: f32 = 1.45 / 32768.0;
        let g = |a: U4, b: U4| {
            let h = mix(a.xor(b));
            (h.low16() * N - 1.45, h.shr(16).low16() * N - 1.45)
        };
        let (a, b, c, d) = (g(kx, kz), g(kx1, kz), g(kx, kz1), g(kx1, kz1));
        let (u1, w1) = (u - 1.0, w - 1.0);
        let va = a.0 * u + a.1 * w;
        let vb = b.0 * u1 + b.1 * w;
        let vc = c.0 * u + c.1 * w1;
        let vd = d.0 * u1 + d.1 * w1;
        let fu = u * u * u * (u * (u * 6.0 - 15.0) + 10.0);
        let fw = w * w * w * (w * (w * 6.0 - 15.0) + 10.0);
        let du = u * u * 30.0 * (u * (u - 2.0) + 1.0);
        let dw = w * w * 30.0 * (w * (w - 2.0) + 1.0);
        let k1 = vb - va;
        let k2 = vc - va;
        let k3 = va - vb - vc + vd;
        let fuw = fu * fw;
        Sample {
            v: va + fu * k1 + fw * k2 + fuw * k3,
            dx: a.0 + fu * (b.0 - a.0) + fw * (c.0 - a.0) + fuw * (a.0 - b.0 - c.0 + d.0) + du * (k1 + fw * k3),
            dz: a.1 + fu * (b.1 - a.1) + fw * (c.1 - a.1) + fuw * (a.1 - b.1 - c.1 + d.1) + dw * (k2 + fu * k3),
        }
    }
    /// Up to four independent lookups for the price of one: `p` holds (x, z), all on the same layer.
    #[inline(never)]
    pub fn values(&self, p: [(f32, f32); 4], layer: u32) -> [f32; 4] {
        self.at4(F4::new([p[0].0, p[1].0, p[2].0, p[3].0]), F4::new([p[0].1, p[1].1, p[2].1, p[3].1]), layer).v.array()
    }
    /// Plain fractal sum of four octaves for masks and frayed outlines, about -1..1.
    pub fn simple(&self, x: f32, z: f32) -> f32 {
        let v = self.values([(x, z), (x * 2.03 + 17.3, z * 2.03 - 9.1), (x * 4.1 + 34.6, z * 4.1 - 18.2), (x * 8.3 + 51.9, z * 8.3 - 27.3)], 0);
        (v[0] + 0.5 * v[1] + 0.25 * v[2] + 0.125 * v[3]) / 1.875
    }
}

/// Shared settings of the three fractal ops.
#[derive(Clone, Copy)]
pub struct Fractal {
    /// Cycles per metre.
    pub freq: f32,
    /// Fractional: the last octave is faded in, which avoids a jump between grids of different cell size.
    pub octaves: f32,
    pub gain: f32,
    pub lacunarity: f32,
    pub warp: f32,
}

/// Rotation between octaves hides the lattice directions.
const ROT: [f32; 2] = [0.8, 0.6];

/// v^(1 + s) without `powf`, exact for whole numbers and close in between.
#[inline(always)]
fn sharpen(v: F4, s: f32) -> F4 {
    let v2 = v * v;
    if s <= 1.0 {
        v * (1.0 - s) + v2 * s
    } else {
        let t = (s - 1.0).min(2.0) * 0.5;
        v2 * (1.0 - t) + v2 * v2 * t
    }
}

impl Fractal {
    /// Octaves finer than two cells only alias, so they are cut.
    pub fn limited(mut self, cell: f32) -> Self {
        let max = (1.0 / (self.freq * cell * 2.0)).max(1.0).log2() / self.lacunarity.max(1.2).log2() + 1.0;
        self.octaves = self.octaves.min(max).max(1.0);
        self
    }
    // once per sum and four noises long: inlined into every op it would be a tenth of the whole wasm
    #[inline(never)]
    fn start(&self, n: &Noise, x: F4, z: F4) -> (F4, F4) {
        let (mut px, mut pz) = (x * self.freq, z * self.freq);
        if self.warp > 0.0 {
            // two warp octaves on offset layers: large bends plus a smaller fold
            let a = n.at4(px * 0.5 + 31.7, pz * 0.5 - 11.9, 101).v;
            let b = n.at4(px * 0.5 - 7.3, pz * 0.5 + 43.1, 102).v;
            let c = n.at4(px * 1.3 + 3.1, pz * 1.3 + 8.7, 103).v;
            let d = n.at4(px * 1.3 - 21.7, pz * 1.3 - 5.3, 104).v;
            px = px + (a + c * 0.4) * self.warp;
            pz = pz + (b + d * 0.4) * self.warp;
        }
        (px, pz)
    }
    #[inline(always)]
    fn next(&self, px: F4, pz: F4) -> (F4, F4) {
        ((px * ROT[0] + pz * ROT[1]) * self.lacunarity + 5.17, (pz * ROT[0] - px * ROT[1]) * self.lacunarity - 3.71)
    }
    /// Hills: slopes damp the finer octaves (as erosion does) and valleys stay smoother than ridges. About -1..1.
    #[inline(always)]
    pub fn fbm(&self, n: &Noise, x: F4, z: F4) -> F4 {
        let one = F4::splat(1.0);
        let (mut px, mut pz) = self.start(n, x, z);
        let (mut sum, mut gx, mut gz) = (F4::splat(0.0), F4::splat(0.0), F4::splat(0.0));
        let (mut amp, mut f) = (1.0f32, 1.0f32);
        // rotation accumulated so far, derivatives are turned back into world space with it
        let (mut c, mut s) = (1.0f32, 0.0f32);
        for o in 0..self.octaves.ceil() as u32 {
            let fade = (self.octaves - o as f32).min(1.0);
            let q = n.at4(px, pz, o);
            let mut a = one.div((gx * gx + gz * gz) * 0.55 + 1.0) * (amp * fade);
            if o >= 2 {
                a = a * (sum * 0.5 + 0.75).max(F4::splat(0.3)).min(F4::splat(1.25));
            }
            sum = sum + a * q.v;
            let k = amp * f * 0.5;
            gx = gx + (q.dx * c - q.dz * s) * k;
            gz = gz + (q.dx * s + q.dz * c) * k;
            (px, pz) = self.next(px, pz);
            (c, s) = (c * ROT[0] - s * ROT[1], s * ROT[0] + c * ROT[1]);
            amp *= self.gain;
            f *= self.lacunarity;
        }
        sum
    }
    /// Ridged multifractal: crests get detail, valleys stay smooth. 0..1.
    #[inline(always)]
    pub fn ridged(&self, n: &Noise, x: F4, z: F4, sharpness: f32) -> F4 {
        let (zero, one) = (F4::splat(0.0), F4::splat(1.0));
        let (mut px, mut pz) = self.start(n, x, z);
        let (mut sum, mut w) = (zero, one);
        let (mut amp, mut total) = (1.0f32, 0.0f32);
        for o in 0..self.octaves.ceil() as u32 {
            let fade = (self.octaves - o as f32).min(1.0);
            let q = n.at4(px, pz, o + 40).v;
            // a rounded abs keeps the crest from being a razor blade of a single cell
            let r = sharpen((one - (q * q + 0.0016).sqrt()).max(zero), sharpness.max(0.0));
            sum = sum + r * w * (amp * fade);
            total += amp;
            w = (r * 1.7).min(one);
            (px, pz) = self.next(px, pz);
            amp *= self.gain;
        }
        (sum * (1.4 / total)).min(F4::splat(1.15))
    }
    /// Rounded lumps with creases between them: dunes, boulder fields, badlands. 0..1.
    #[inline(always)]
    pub fn billow(&self, n: &Noise, x: F4, z: F4) -> F4 {
        let (mut px, mut pz) = self.start(n, x, z);
        let mut sum = F4::splat(0.0);
        let (mut amp, mut total) = (1.0f32, 0.0f32);
        for o in 0..self.octaves.ceil() as u32 {
            let fade = (self.octaves - o as f32).min(1.0);
            let q = n.at4(px, pz, o + 80).v;
            sum = sum + (q * q + 0.0025).sqrt() * (amp * fade);
            total += amp;
            (px, pz) = self.next(px, pz);
            amp *= self.gain;
        }
        sum * (1.7 / total)
    }
}
