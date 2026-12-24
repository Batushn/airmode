//! Radio link: samples the sticks at the packet rate of the receiver protocol and delivers them late, with jitter.
use am_core::{p, Params, Rng};

#[derive(Clone, Copy, Default)]
struct Packet {
    at: f64,
    ch: [f32; 4],
}

pub struct RadioLink {
    rng: Rng,
    next_send: f64,
    queue: [Packet; 64],
    head: usize,
    len: usize,
    last: [f32; 4],
}

impl RadioLink {
    pub fn new(seed: u64) -> Self {
        RadioLink { rng: Rng::new(seed, 77), next_send: 0.0, queue: [Packet::default(); 64], head: 0, len: 0, last: [0.0; 4] }
    }
    pub fn reset(&mut self, now: f64) {
        self.next_send = now;
        self.len = 0;
        self.head = 0;
        self.last = [0.0; 4];
    }
    /// `sticks` are roll, pitch, yaw, throttle at time `now`. Returns the channels the receiver holds and whether a packet just arrived.
    pub fn tick(&mut self, now: f64, sticks: [f32; 4], params: &Params) -> ([f32; 4], bool) {
        if now >= self.next_send {
            let period = 1.0 / (params[p::RX_RATE_HZ] as f64).max(10.0);
            self.next_send += period;
            if self.next_send < now {
                self.next_send = now + period;
            }
            let jitter = (self.rng.normal() * params[p::RX_JITTER_MS] as f64 * 1e-3).abs();
            let mut at = now + params[p::RX_LATENCY_MS] as f64 * 1e-3 + jitter;
            if self.len > 0 {
                // packets never overtake each other
                at = at.max(self.queue[(self.head + self.len - 1) % 64].at);
            }
            if self.len == 64 {
                self.head = (self.head + 1) % 64;
                self.len -= 1;
            }
            self.queue[(self.head + self.len) % 64] = Packet { at, ch: sticks };
            self.len += 1;
        }
        let mut fresh = false;
        while self.len > 0 && self.queue[self.head].at <= now {
            self.last = self.queue[self.head].ch;
            self.head = (self.head + 1) % 64;
            self.len -= 1;
            fresh = true;
        }
        (self.last, fresh)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn delivers_with_latency_at_packet_rate() {
        let mut pr = am_core::PARAM_DEFAULTS;
        pr[p::RX_RATE_HZ] = 250.0;
        pr[p::RX_LATENCY_MS] = 10.0;
        pr[p::RX_JITTER_MS] = 0.0;
        let mut l = RadioLink::new(1);
        let (mut n, mut first) = (0, None);
        for i in 0..8000 {
            let t = i as f64 / 8000.0;
            let (ch, fresh) = l.tick(t, [if t >= 0.1 { 1.0 } else { 0.0 }, 0.0, 0.0, 0.0], &pr);
            n += fresh as u32;
            if ch[0] > 0.5 && first.is_none() {
                first = Some(t);
            }
        }
        assert!((245..=250).contains(&n), "{n}");
        let lag = first.unwrap() - 0.1;
        assert!((0.0099..0.0145).contains(&lag), "{lag}");
    }
}
