//! Battery: open circuit voltage over charge, ohmic resistance with temperature and charge, two RC pairs for the transient sag.
use am_core::*;

/// Cell voltage at rest for 0, 5, 10, 20 .. 100 % charge.
const SOC: [f64; 12] = [0.0, 0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0];
const OCV: [[f64; 12]; 3] = [
    [3.27, 3.60, 3.69, 3.73, 3.77, 3.80, 3.84, 3.88, 3.95, 4.02, 4.11, 4.20],
    [3.30, 3.62, 3.71, 3.75, 3.79, 3.83, 3.88, 3.95, 4.04, 4.13, 4.23, 4.35],
    [2.75, 3.03, 3.19, 3.36, 3.47, 3.56, 3.64, 3.73, 3.84, 3.94, 4.05, 4.20],
];

#[derive(Clone, Copy, Debug, Default)]
pub struct BatterySpec {
    cells: f64,
    capacity: f64,
    r25: f64,
    chem: usize,
    mode: u8,
    heat_cap: f64,
    /// Constant power of flight controller, video link and camera, W.
    pub avionics: f64,
}

impl BatterySpec {
    pub fn new(q: &Params) -> BatterySpec {
        let g = |i: usize| q[i] as f64;
        let cells = g(p::BATT_CELLS).max(1.0);
        let cap = g(p::BATT_CAPACITY_AH).max(0.01);
        BatterySpec {
            cells,
            capacity: cap,
            r25: g(p::BATT_R_CELL).max(1e-5) * cells,
            chem: (g(p::BATT_CHEM).max(0.0) as usize).min(2),
            mode: q[p::OPT_BATTERY].max(0.0) as u8,
            // about 26 g per Ah and cell for LiPo, 17 g for Li-ion, 1000 J/(kg K)
            heat_cap: cells * cap * if q[p::BATT_CHEM] > 1.5 { 17.0 } else { 26.0 },
            // Flight controller, receiver, camera and video transmitter: about 3 W for a whoop with analog video, 11 W for a 5 inch with digital video
            avionics: (1.0 + 12.0 * g(p::VEH_MASS).max(0.0).sqrt()).min(16.0),
        }
    }
    pub fn ocv(&self, soc: f64) -> f64 {
        let t = &OCV[self.chem];
        let mut i = 0;
        while i + 2 < SOC.len() && soc > SOC[i + 1] {
            i += 1;
        }
        // extrapolates below zero: an empty pack collapses quickly
        let slope = if soc < 0.0 { 25.0 } else { (t[i + 1] - t[i]) / (SOC[i + 1] - SOC[i]) };
        ((t[i] + slope * (soc - SOC[i])) * self.cells).max(0.5 * self.cells)
    }
}

#[derive(Clone, Debug)]
pub struct Battery {
    pub soc: f64,
    pub temp: f64,
    /// Polarisation voltages of the RC pairs.
    v1: f64,
    v2: f64,
    pub volts: f64,
    pub amps: f64,
    pub mah: f64,
}

/// Fast pair (charge transfer) and slow pair (diffusion): share of the DC resistance and time constant in s.
const RC: [(f64, f64); 2] = [(0.36, 0.35), (0.50, 25.0)];
const OHMIC: f64 = 0.70;

impl Battery {
    pub fn new(s: &BatterySpec, soc: f64, temp: f64) -> Battery {
        let soc = clamp(soc, 0.0, 1.0);
        Battery { soc, temp, v1: 0.0, v2: 0.0, volts: s.ocv(if s.mode == 0 { 1.0 } else { soc }), amps: 0.0, mah: 0.0 }
    }

    /// DC resistance of the pack now. Cold and nearly empty packs sag.
    pub fn resistance(&self, s: &BatterySpec) -> f64 {
        if s.mode == 0 {
            return 1e-4;
        }
        let t = 1.0 / (self.temp.max(-40.0) + 273.15) - 1.0 / 298.15;
        let low = (-self.soc.max(0.0) / 0.06).exp();
        s.r25 * (1900.0 * t).exp() * (1.0 + 1.2 * low)
    }

    /// Source voltage behind the ohmic part, and that ohmic resistance.
    pub fn source(&self, s: &BatterySpec) -> (f64, f64) {
        let soc = if s.mode == 0 { 1.0 } else { self.soc };
        (s.ocv(soc) - self.v1 - self.v2, self.resistance(s) * OHMIC)
    }

    /// Book the current of this step.
    pub fn advance(&mut self, s: &BatterySpec, volts: f64, amps: f64, dt: f64) {
        self.volts = volts;
        self.amps = amps;
        self.mah += amps * dt / 3.6;
        if s.mode == 0 {
            self.v1 = 0.0;
            self.v2 = 0.0;
            return;
        }
        let r = self.resistance(s);
        self.v1 += (amps * r * RC[0].0 - self.v1) * (dt / RC[0].1).min(1.0);
        self.v2 += (amps * r * RC[1].0 - self.v2) * (dt / RC[1].1).min(1.0);
        if s.mode == 2 {
            self.soc = clamp(self.soc - amps * dt / (3600.0 * s.capacity), -0.05, 1.0);
        }
        self.temp = clamp(self.temp + amps * amps * r * dt / s.heat_cap, -40.0, 90.0);
    }
}
