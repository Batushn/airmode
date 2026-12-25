//! Port of `common/sdft.c` and `flight/dyn_notch_filter.c`: a sliding DFT per axis tracks the strongest noise peaks and
//! moves notches onto them. The work is spread over the PID loops: every loop updates a slice of the DFT bins, and one
//! of the four analysis steps of one axis runs on the following twelve loops.
use crate::filter::{pt1_gain, Notch};
use crate::maths::sin_cos_approx;
use am_core::clampf;

const SAMPLE_SIZE: usize = 72;
const BIN_COUNT: usize = SAMPLE_SIZE / 2;
/// Damping factor that keeps the recursive DFT stable.
const SDFT_R: f32 = 0.9999;

const COUNT_MAX: usize = 5;
const SMOOTH_HZ: f32 = 4.0;
const STEP_COUNT: u32 = 4;
const CALC_TICKS: u32 = 3 * STEP_COUNT;
/// Below this PID rate the filter is switched off, as in Betaflight.
const UPDATE_MIN_HZ: f32 = 2000.0;
/// Excludes the motion of the quad itself from the noise floor estimate.
const FLOOR_MIN_HZ: f32 = 60.0;

struct Sdft {
    idx: usize,
    samples: [f32; SAMPLE_SIZE],
    re: [f32; BIN_COUNT],
    im: [f32; BIN_COUNT],
}

#[derive(Clone, Copy, Default)]
struct Peak {
    bin: usize,
    value: f32,
}

/// Everything that follows from the parameters. Kept apart so that a new setting which leaves it alone also leaves the DFT alone.
#[derive(Clone, Copy, PartialEq, Default)]
struct Config {
    count: usize,
    q: f32,
    min_hz: f32,
    max_hz: f32,
    rate_hz: f32,
    /// PID loops averaged into one DFT sample.
    sample_count: usize,
    resolution_hz: f32,
    start: usize,
    end: usize,
    floor_start: usize,
    batch: usize,
}

pub struct DynNotch {
    cfg: Config,
    twiddle: [[f32; 2]; BIN_COUNT],
    r_pow_n: f32,
    sdft: [Sdft; 3],
    center: [[f32; COUNT_MAX]; 3],
    notch: [[Notch; COUNT_MAX]; 3],
    sample_index: usize,
    acc: [f32; 3],
    avg: [f32; 3],
    tick: u32,
    step: u32,
    axis: usize,
    power: [f32; BIN_COUNT],
    threshold: f32,
    peaks: [Peak; COUNT_MAX],
}

impl DynNotch {
    pub fn new() -> Self {
        let mut twiddle = [[0.0; 2]; BIN_COUNT];
        for (i, t) in twiddle.iter_mut().enumerate() {
            let (s, c) = sin_cos_approx(2.0 * core::f32::consts::PI / SAMPLE_SIZE as f32 * i as f32);
            *t = [SDFT_R * c, SDFT_R * s];
        }
        DynNotch {
            cfg: Config::default(),
            twiddle,
            r_pow_n: SDFT_R.powi(SAMPLE_SIZE as i32),
            sdft: core::array::from_fn(|_| Sdft { idx: 0, samples: [0.0; SAMPLE_SIZE], re: [0.0; BIN_COUNT], im: [0.0; BIN_COUNT] }),
            center: [[0.0; COUNT_MAX]; 3],
            notch: [[Notch::default(); COUNT_MAX]; 3],
            sample_index: 0,
            acc: [0.0; 3],
            avg: [0.0; 3],
            tick: 0,
            step: 0,
            axis: 0,
            power: [0.0; BIN_COUNT],
            threshold: 0.0,
            peaks: [Peak::default(); COUNT_MAX],
        }
    }

    /// `rate` is what the gyro shows at the moment, new notches start with it.
    pub fn configure(&mut self, count: f32, q: f32, min_hz: f32, max_hz: f32, rate_hz: f32, rate: [f32; 3]) {
        let old = self.cfg;
        let min_hz = clampf(min_hz, 1.0, rate_hz * 0.5);
        let max_cfg = max_hz.max(min_hz);
        let max_hz = max_cfg.min(rate_hz * 0.5);
        let on = rate_hz >= UPDATE_MIN_HZ;
        let sample_count = ((rate_hz / (2.0 * max_cfg) + 1e-3) as usize).max(1);
        let resolution_hz = rate_hz / sample_count as f32 / SAMPLE_SIZE as f32;
        let to_bin = |hz: f32| (hz / resolution_hz).round_ties_even() as usize;
        let start = to_bin(min_hz).clamp(1, BIN_COUNT - 1);
        let end = to_bin(max_hz).clamp(start, BIN_COUNT - 1);
        let mut floor_start = start.max(to_bin(FLOOR_MIN_HZ));
        if floor_start + 3 > end {
            floor_start = start;
        }
        self.cfg = Config {
            count: if on { (count.max(0.0) as usize).min(COUNT_MAX) } else { 0 },
            q: (q / 100.0).max(0.01),
            min_hz,
            max_hz,
            rate_hz,
            sample_count,
            resolution_hz,
            start,
            end,
            floor_start,
            batch: (end - start + 1) / sample_count,
        };
        let c = self.cfg;
        if c == old {
            return;
        }
        if (c.sample_count, c.start, c.end, c.rate_hz) != (old.sample_count, old.start, old.end, old.rate_hz) {
            // the DFT bins mean different frequencies now
            for s in &mut self.sdft {
                s.idx = 0;
                s.samples = [0.0; SAMPLE_SIZE];
                s.re = [0.0; BIN_COUNT];
                s.im = [0.0; BIN_COUNT];
            }
            self.sample_index = 0;
            self.tick = 0;
            self.step = 0;
            self.axis = 0;
            self.acc = [0.0; 3];
            self.avg = [0.0; 3];
        }
        if (c.count, c.min_hz, c.max_hz) != (old.count, old.min_hz, old.max_hz) {
            for axis in 0..3 {
                for p in 0..c.count {
                    // evenly spread notches find the peaks sooner
                    self.center[axis][p] = (p as f32 + 0.5) * (c.max_hz - c.min_hz) / c.count as f32 + c.min_hz;
                    if p >= old.count {
                        self.notch[axis][p] = Notch::settled(rate[axis]);
                    }
                }
            }
        }
        for axis in 0..3 {
            for p in 0..c.count {
                self.notch[axis][p].set(self.center[axis][p], 1.0 / rate_hz, c.q);
            }
        }
    }

    pub fn is_on(&self) -> bool {
        self.cfg.count > 0
    }

    /// Notch frequencies of an axis.
    #[cfg(test)]
    pub fn centers(&self, axis: usize) -> &[f32] {
        &self.center[axis][..self.cfg.count]
    }

    /// Filters one gyro sample and feeds it to the analysis.
    #[inline]
    pub fn apply(&mut self, x: [f32; 3]) -> [f32; 3] {
        let mut out = x;
        for axis in 0..3 {
            self.acc[axis] += x[axis];
            for n in &mut self.notch[axis][..self.cfg.count] {
                out[axis] = n.apply(out[axis]);
            }
        }
        out
    }

    /// The part of the analysis that is due on this loop.
    pub fn update(&mut self) {
        if self.sample_index >= self.cfg.sample_count {
            self.sample_index = 0;
            let rcp = 1.0 / self.cfg.sample_count as f32;
            for axis in 0..3 {
                self.avg[axis] = self.acc[axis] * rcp;
                self.acc[axis] = 0.0;
            }
            self.tick = CALC_TICKS;
        }
        self.push_batch();
        self.sample_index += 1;
        if self.tick > 0 {
            self.process();
            self.tick -= 1;
        }
    }

    /// Feeds the averaged sample to one slice of the bins of every axis.
    fn push_batch(&mut self) {
        let c = self.cfg;
        let batch_idx = self.sample_index;
        let last = batch_idx + 1 >= c.sample_count;
        let from = (c.start + c.batch * batch_idx).min(BIN_COUNT);
        let to = if last { c.end + 1 } else { from + c.batch }.min(BIN_COUNT);
        for (s, &sample) in self.sdft.iter_mut().zip(&self.avg) {
            let i = s.idx % SAMPLE_SIZE;
            let delta = sample - self.r_pow_n * s.samples[i];
            if last {
                s.samples[i] = sample;
                s.idx = (i + 1) % SAMPLE_SIZE;
            }
            let rotate = |re: &mut f32, im: &mut f32, t: &[f32; 2]| {
                let a = *re + delta;
                let b = *im;
                *re = t[0] * a - t[1] * b;
                *im = t[0] * b + t[1] * a;
            };
            if from < to {
                for ((re, im), t) in s.re[from..to].iter_mut().zip(&mut s.im[from..to]).zip(&self.twiddle[from..to]) {
                    rotate(re, im, t);
                }
            }
            // the bins next to the range, needed by the window
            if batch_idx == 0 && c.start > 0 {
                rotate(&mut s.re[c.start - 1], &mut s.im[c.start - 1], &self.twiddle[c.start - 1]);
            }
            if last && c.end + 1 < BIN_COUNT {
                rotate(&mut s.re[c.end + 1], &mut s.im[c.end + 1], &self.twiddle[c.end + 1]);
            }
        }
    }

    fn process(&mut self) {
        match self.step {
            0 => self.window(),
            1 => self.detect_peaks(),
            2 => self.calc_frequencies(),
            _ => {
                let c = self.cfg;
                for p in 0..c.count {
                    if self.peaks[p].bin != 0 && self.peaks[p].value > self.threshold {
                        self.notch[self.axis][p].set(self.center[self.axis][p], 1.0 / c.rate_hz, c.q);
                    }
                }
                self.axis = (self.axis + 1) % 3;
            }
        }
        self.step = (self.step + 1) % STEP_COUNT;
    }

    /// Power spectrum with a Hann window applied in the frequency domain, and the sum for the noise floor.
    fn window(&mut self) {
        let c = self.cfg;
        let s = &self.sdft[self.axis];
        for k in c.start..=c.end {
            let win = |x: &[f32; BIN_COUNT]| {
                if k == BIN_COUNT - 1 {
                    x[k] - x[k - 1]
                } else {
                    x[k] - 0.5 * (x[k - 1] + x[k + 1])
                }
            };
            let (re, im) = (win(&s.re), win(&s.im));
            self.power[k] = re * re + im * im;
        }
        self.threshold = self.power[c.floor_start..=c.end].iter().sum();
    }

    /// Finds the `count` biggest local maxima and sorts them by frequency, unused entries (bin 0) last.
    fn detect_peaks(&mut self) {
        let c = self.cfg;
        let d = &self.power;
        let peaks = &mut self.peaks[..c.count];
        peaks.fill(Peak::default());
        let mut bin = c.start + 1;
        while bin < c.end {
            if d[bin] > d[bin - 1] && d[bin] > d[bin + 1] {
                if let Some(p) = peaks.iter().position(|p| d[bin] > p.value) {
                    peaks[p..].rotate_right(1);
                    peaks[p] = Peak { bin, value: d[bin] };
                }
                bin += 1; // the neighbour of a peak cannot be one
            }
            bin += 1;
        }
        for p in (1..c.count).rev() {
            for k in 0..p {
                if peaks[k].bin > peaks[k + 1].bin && peaks[k + 1].bin != 0 {
                    peaks.swap(k, k + 1);
                }
            }
        }
    }

    fn calc_frequencies(&mut self) {
        let c = self.cfg;
        let d = &self.power;
        // noise floor: mean power without the peaks
        let mut found = 0;
        for p in &self.peaks[..c.count] {
            if p.bin > c.floor_start {
                // one after the other: the peaks can be a million times higher than the floor, where rounding decides
                self.threshold -= 0.75 * d[p.bin - 1];
                self.threshold -= d[p.bin];
                self.threshold -= 0.75 * d[p.bin + 1];
                found += 1;
            }
        }
        self.threshold /= (c.end as i32 - c.floor_start as i32 - found + 1).max(1) as f32;
        self.threshold *= 2.0;
        for (p, center) in self.peaks[..c.count].iter().zip(&mut self.center[self.axis]) {
            if p.bin == 0 || p.value <= self.threshold {
                continue;
            }
            // vertex of the parabola through the peak and its neighbours
            let (y0, y1, y2) = (d[p.bin - 1], d[p.bin], d[p.bin + 1]);
            let denom = 2.0 * (y0 - 2.0 * y1 + y2);
            let mut bin = p.bin as f32;
            if denom != 0.0 {
                bin += (y0 - y2) / denom;
            }
            let hz = clampf(bin * c.resolution_hz, c.min_hz, c.max_hz);
            // Big peaks are followed up to ten times faster. Peaks that share a neighbour can push the floor below zero, which
            // ends up as the slow rate here like in the C code.
            let mult = clampf(p.value / self.threshold, 1.0, 10.0);
            *center += pt1_gain(SMOOTH_HZ * mult, CALC_TICKS as f32 / c.rate_hz) * (hz - *center);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn run(n: &mut DynNotch, hz: [f32; 2], seconds: f32) -> f32 {
        let mut rng = am_core::Rng::new(3, 0);
        let mut sum = 0.0;
        let steps = (seconds * 8000.0) as usize;
        for i in 0..steps {
            let t = i as f64 / 8000.0;
            let s = |f: f32| (2.0 * core::f64::consts::PI * f as f64 * t).sin() as f32;
            let noise = rng.normal() as f32 * 0.5;
            let y = n.apply([20.0 * s(hz[0]) + 10.0 * s(hz[1]) + noise, noise, 0.0]);
            n.update();
            if i > steps / 2 {
                sum += y[0] * y[0];
            }
        }
        (sum / (steps / 2) as f32).sqrt()
    }

    #[test]
    fn tracks_two_peaks_and_follows_them() {
        let mut n = DynNotch::new();
        n.configure(3.0, 300.0, 100.0, 600.0, 8000.0, [0.0; 3]);
        assert_eq!((n.cfg.sample_count, n.cfg.start, n.cfg.end), (6, 5, 32));
        let rms = run(&mut n, [223.0, 447.0], 1.0);
        let near = |n: &DynNotch, hz: f32| n.centers(0).iter().any(|c| (c - hz).abs() < 6.0);
        assert!(near(&n, 223.0) && near(&n, 447.0), "{:?}", n.centers(0));
        // 15.8 deg/s rms go in
        assert!(rms < 1.6, "left over {rms}");
        run(&mut n, [260.0, 520.0], 1.0);
        assert!(near(&n, 260.0) && near(&n, 520.0), "{:?}", n.centers(0));
    }

    #[test]
    fn is_off_below_2_khz_and_with_no_notches() {
        let mut n = DynNotch::new();
        n.configure(3.0, 300.0, 100.0, 600.0, 1000.0, [0.0; 3]);
        assert!(!n.is_on());
        n.configure(0.0, 300.0, 100.0, 600.0, 8000.0, [0.0; 3]);
        assert!(!n.is_on());
        // odd ranges must not index out of the table
        for (lo, hi, rate) in [(250.0, 200.0, 2000.0), (20.0, 1000.0, 8000.0), (20.0, 1000.0, 2000.0), (240.0, 260.0, 4000.0)] {
            n.configure(5.0, 1.0, lo, hi, rate, [0.0; 3]);
            run(&mut n, [150.0, 333.0], 0.1);
            assert!(n.centers(0).iter().all(|c| c.is_finite()));
        }
    }
}
