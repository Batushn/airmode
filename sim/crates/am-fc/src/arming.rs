//! What `fc/core.c`, `fc/rc_controls.c`, `rx/rx.c` and `flight/failsafe.c` decide per radio packet: arming and its rules, turtle
//! mode, launch control, when the I term may work, and what happens without a link.
use crate::rc::MIN_CHECK;

const AIRMODE_ACTIVATE_PERCENT: i32 = 25;
/// Packets with the switch off before the motors stop, so that a single bad one does not end the flight.
const DISARM_PACKETS: u32 = 3;

// Everything below is microseconds since the last packet.

/// The signal counts as lost after `RXLOSS_TRIGGER_INTERVAL`, and from then on it is looked at again every so often.
const SIGNAL_LOST_US: u32 = 150_000;
const RECHECK_US: u32 = 50_000;
/// The last sticks stay in force this long before they are centred with the throttle closed, `MAX_INVALID_PULSE_TIME_MS`.
const HOLD_US: u32 = 300_000;
/// Failsafe stage 1, `failsafe_delay` of 15: after this time without a link the drone drops.
const STAGE1_US: u32 = 1_500_000;
/// The link has to be good again for this long before arming is possible, `failsafe_recovery_delay` of 5.
const RECOVERY_US: u32 = 500_000;
const FOREVER_US: u32 = 60_000_000;

/// Values of `FcOutput::arm_block`.
pub mod block {
    pub const NONE: u8 = 0;
    pub const THROTTLE: u8 = 1;
    pub const TILTED: u8 = 2;
    pub const TURTLE: u8 = 3;
    pub const BATTERY: u8 = 4;
    /// A failed attempt or a failsafe: the arm switch has to go off first.
    pub const SWITCH: u8 = 5;
    pub const LINK: u8 = 6;
}

/// What reaches the flight controller on a gyro loop.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Reception {
    Nothing,
    Packet,
    /// No signal: the last sticks once more.
    Repeat,
    /// No signal for too long: centred sticks and a closed throttle.
    Centred,
}

#[derive(Clone, Copy, PartialEq, Eq, Default)]
enum Launch {
    #[default]
    Disabled,
    Active,
    Triggered,
}

#[derive(Clone, Copy, Default)]
pub struct Switches {
    pub arm: bool,
    pub turtle: bool,
    pub launch: bool,
    /// No levelling mode selected, a condition of launch control.
    pub acro: bool,
}

/// One packet, and what the arming rules want to know about the craft.
#[derive(Clone, Copy, Default)]
pub struct Packet {
    /// `None` leaves them where they were: the substitute of a missing packet.
    pub switches: Option<Switches>,
    pub throttle: f32,
    pub upright: bool,
    pub battery_ok: bool,
}

/// Radio link and failsafe.
#[derive(Clone, Copy)]
struct Link {
    /// Since the last packet, and since the signal was last found missing.
    silent_us: u32,
    failed_us: u32,
    recheck_us: u32,
    /// The signal was lost, and is not back for long enough.
    blocked: bool,
    /// Stage 1 is over: the failsafe has disarmed the drone, and holds the switches until the link is good again.
    dropped: bool,
    recovered_us: u32,
}

pub struct Arming {
    pub armed: bool,
    pub turtle: bool,
    /// The throttle was above a quarter since arming: airmode and the hold modes work from here on.
    pub throttle_raised: bool,
    pub reset_iterm: bool,
    pub airmode: bool,
    launch_percent: i32,
    launch: Launch,
    airmode_active: bool,
    /// Switches of the last packet: the firmware looks at the arm switch before it takes over the new positions.
    switches: Switches,
    off_packets: u32,
    user_disarmed: bool,
    turtle_block: bool,
    switch_block: bool,
    throttle_block: bool,
    tilt_block: bool,
    battery_block: bool,
    link: Link,
}

impl Arming {
    pub fn new() -> Self {
        Arming {
            armed: false,
            turtle: false,
            throttle_raised: false,
            reset_iterm: true,
            airmode: true,
            launch_percent: 0,
            launch: Launch::Disabled,
            airmode_active: false,
            switches: Switches::default(),
            off_packets: 0,
            user_disarmed: false,
            turtle_block: false,
            switch_block: false,
            throttle_block: false,
            tilt_block: false,
            battery_block: false,
            // starts with a link that was good for a while, a real receiver needs half a second after power up
            link: Link { silent_us: 0, failed_us: FOREVER_US, recheck_us: SIGNAL_LOST_US, blocked: false, dropped: false, recovered_us: 0 },
        }
    }

    pub fn configure(&mut self, airmode: bool, launch_throttle: f32) {
        self.airmode = airmode;
        self.launch_percent = launch_throttle as i32;
    }

    /// Reason why arming is not possible, see `FcOutput::arm_block`.
    pub fn block(&self) -> u8 {
        if self.armed {
            block::NONE
        } else if self.turtle_block {
            block::TURTLE
        } else if self.link.blocked || self.link.dropped {
            block::LINK
        } else if self.throttle_block {
            block::THROTTLE
        } else if self.tilt_block {
            block::TILTED
        } else if self.battery_block {
            block::BATTERY
        } else if self.switch_block {
            block::SWITCH
        } else {
            block::NONE
        }
    }
    pub fn launch_active(&self) -> bool {
        self.launch == Launch::Active
    }
    /// The failsafe has disarmed the drone. It levels and ignores the switches until the link has recovered.
    pub fn dropped(&self) -> bool {
        self.link.dropped
    }

    fn disarm(&mut self) {
        self.armed = false;
        self.turtle = false;
        self.throttle_raised = false;
        self.airmode_active = false;
        self.reset_iterm = true;
    }

    /// `rxFrameCheck()` and `failsafeUpdateState()`, on every gyro loop. Packets may stay out for any time while `link_ok` is true.
    pub fn receive(&mut self, dt_us: u32, packet: bool, link_ok: bool) -> Reception {
        let l = &mut self.link;
        l.silent_us = (l.silent_us + dt_us).min(FOREVER_US);
        l.failed_us = (l.failed_us + dt_us).min(FOREVER_US);
        if packet && link_ok {
            l.silent_us = 0;
            l.recheck_us = SIGNAL_LOST_US;
            if l.failed_us > RECOVERY_US {
                l.blocked = false;
            }
        } else if link_ok {
            l.silent_us = l.silent_us.min(SIGNAL_LOST_US);
        }
        if l.dropped {
            // the second half of the recovery
            l.recovered_us = if l.blocked { 0 } else { l.recovered_us + dt_us };
            l.dropped = l.recovered_us <= RECOVERY_US;
        }
        if l.silent_us > STAGE1_US && self.armed {
            self.link.dropped = true;
            self.link.recovered_us = 0;
            self.disarm();
        }
        let l = &mut self.link;
        if l.silent_us == 0 {
            return Reception::Packet;
        }
        if l.silent_us <= l.recheck_us {
            return Reception::Nothing;
        }
        l.recheck_us = l.recheck_us.saturating_add(RECHECK_US);
        l.failed_us = 0;
        l.blocked = true;
        if l.silent_us < HOLD_US {
            Reception::Repeat
        } else {
            Reception::Centred
        }
    }

    /// `updateArmingStatus()`
    fn update_status(&mut self, s: Switches, c: &Packet) {
        if self.armed {
            if self.turtle && !s.turtle {
                // the motors go back to their normal direction, the pilot has to arm again
                self.disarm();
                self.turtle_block = true;
                self.user_disarmed = false;
            }
            return;
        }
        if self.user_disarmed {
            self.turtle_block = false;
        }
        self.throttle_block = c.throttle >= MIN_CHECK;
        self.tilt_block = !c.upright && !s.turtle;
        self.battery_block = !c.battery_ok;
        if !s.arm {
            self.switch_block = false;
        } else if self.block() != block::NONE {
            self.switch_block = true;
        }
    }

    /// `tryArm()`
    fn try_arm(&mut self, s: Switches, c: &Packet) {
        self.update_status(s, c);
        if self.armed || self.block() != block::NONE {
            return;
        }
        self.armed = true;
        self.turtle = s.turtle;
        if s.launch && s.acro && !s.turtle && self.launch == Launch::Disabled {
            self.launch = Launch::Active;
        }
    }

    /// `processRx()`, `processRcStickPositions()` and `updateArmingStatus()`, also for the substitutes of missing packets.
    /// True when launch control lets go: the I terms start over.
    pub fn packet(&mut self, c: &Packet) -> bool {
        let last = self.switches;
        let throttle_low = c.throttle < MIN_CHECK;
        let percent = (((c.throttle - MIN_CHECK) / (1.0 - MIN_CHECK)).clamp(0.0, 1.0) * 100.0) as i32;
        let launching = self.launch_active();
        let mut launched = false;
        if self.armed {
            if percent >= AIRMODE_ACTIVATE_PERCENT {
                self.throttle_raised = true;
            }
            if self.airmode && !launching {
                self.airmode_active = self.throttle_raised;
            }
            if launching && percent > self.launch_percent {
                self.launch = Launch::Triggered;
                launched = true;
            }
        } else if self.launch != Launch::Triggered || !last.launch {
            // a second start needs the switch to go off in between
            self.launch = Launch::Disabled;
        }
        self.reset_iterm = !(self.armed && (self.airmode_active || !throttle_low || launching));

        if last.arm {
            self.off_packets = 0;
            self.try_arm(last, c);
        } else {
            self.user_disarmed = true;
            self.off_packets = self.off_packets.saturating_add(1);
            if self.armed && self.off_packets > DISARM_PACKETS {
                self.disarm();
            }
        }
        if let (Some(s), false) = (c.switches, self.link.dropped) {
            self.switches = s;
        }
        self.update_status(self.switches, c);
        launched
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const ON: Switches = Switches { arm: true, turtle: false, launch: false, acro: true };
    const OK: Packet = Packet { switches: Some(ON), throttle: 0.0, upright: true, battery_ok: true };
    const OFF: Packet = with(Switches { arm: false, ..ON });
    const DT_US: u32 = 125;

    const fn with(switches: Switches) -> Packet {
        Packet { switches: Some(switches), ..OK }
    }
    fn arming() -> Arming {
        let mut a = Arming::new();
        a.configure(true, 20.0);
        a
    }
    fn feed(a: &mut Arming, n: usize, c: Packet) {
        for _ in 0..n {
            a.packet(&c);
        }
    }
    /// The link for a while, with a packet every 4 ms if there is one.
    fn time(a: &mut Arming, ms: u32, link_ok: bool, c: Packet) -> Vec<Reception> {
        let mut all = Vec::new();
        for i in 0..ms * 1000 / DT_US {
            let r = a.receive(DT_US, link_ok && i % 32 == 0, link_ok);
            if r != Reception::Nothing {
                a.packet(&match r {
                    Reception::Packet => c,
                    Reception::Centred => Packet { switches: None, throttle: 0.0, ..c },
                    _ => Packet { switches: None, ..c },
                });
                all.push(r);
            }
        }
        all
    }

    #[test]
    fn arms_only_with_closed_throttle_and_after_the_switch_was_off() {
        let mut a = arming();
        feed(&mut a, 1, Packet { throttle: 0.3, ..OFF });
        assert_eq!(a.block(), block::THROTTLE);
        feed(&mut a, 3, Packet { throttle: 0.3, ..OK });
        assert!(!a.armed && a.block() == block::THROTTLE);
        // closing the throttle is not enough after a failed attempt
        feed(&mut a, 3, OK);
        assert!(!a.armed && a.block() == block::SWITCH);
        feed(&mut a, 1, OFF);
        assert_eq!(a.block(), block::NONE);
        feed(&mut a, 2, OK);
        assert!(a.armed && a.block() == block::NONE);
    }

    #[test]
    fn arms_only_upright_and_with_a_battery() {
        let mut a = arming();
        feed(&mut a, 2, Packet { upright: false, ..OK });
        assert!(!a.armed && a.block() == block::TILTED);
        feed(&mut a, 2, OFF);
        feed(&mut a, 2, Packet { battery_ok: false, ..OK });
        assert!(!a.armed && a.block() == block::BATTERY);
    }

    #[test]
    fn a_few_bad_packets_do_not_disarm() {
        let mut a = arming();
        feed(&mut a, 2, OK);
        feed(&mut a, 3, OFF);
        assert!(a.armed);
        feed(&mut a, 1, OK);
        assert!(a.armed);
        feed(&mut a, 4, OFF);
        assert!(a.armed, "the switch counts with the packet after it");
        feed(&mut a, 1, OFF);
        assert!(!a.armed);
    }

    #[test]
    fn iterm_waits_for_the_throttle() {
        let mut a = arming();
        feed(&mut a, 5, OK);
        assert!(a.reset_iterm);
        feed(&mut a, 1, Packet { throttle: 0.1, ..OK });
        assert!(!a.reset_iterm);
        feed(&mut a, 1, OK);
        assert!(a.reset_iterm, "airmode is not active yet");
        feed(&mut a, 1, Packet { throttle: 0.4, ..OK });
        feed(&mut a, 1, OK);
        assert!(!a.reset_iterm, "airmode keeps I at zero throttle");
        let mut a = arming();
        a.configure(false, 20.0);
        feed(&mut a, 2, OK);
        feed(&mut a, 2, Packet { throttle: 0.4, ..OK });
        feed(&mut a, 1, OK);
        assert!(a.reset_iterm, "without airmode only the throttle counts");
    }

    #[test]
    fn turtle_mode_starts_and_ends_with_arming() {
        let mut a = arming();
        let turtle = with(Switches { turtle: true, ..ON });
        feed(&mut a, 2, Packet { upright: false, ..turtle });
        assert!(a.armed && a.turtle);
        feed(&mut a, 1, OK);
        assert!(!a.armed && !a.turtle && a.block() == block::TURTLE);
        feed(&mut a, 20, OK);
        assert_eq!(a.block(), block::TURTLE);
        feed(&mut a, 2, OFF);
        feed(&mut a, 2, OK);
        assert!(a.armed && !a.turtle);
        // the switch does nothing in the air
        feed(&mut a, 3, turtle);
        assert!(a.armed && !a.turtle);
    }

    #[test]
    fn launch_control_triggers_once() {
        let mut a = arming();
        let l = with(Switches { launch: true, ..ON });
        feed(&mut a, 2, l);
        assert!(a.launch_active());
        feed(&mut a, 1, Packet { throttle: 0.22, ..l });
        assert!(a.launch_active() && !a.reset_iterm);
        assert!(a.packet(&Packet { throttle: 0.3, ..l }));
        assert!(!a.launch_active());
        // rearming with the switch still on is a normal start
        feed(&mut a, 6, with(Switches { arm: false, launch: true, ..ON }));
        feed(&mut a, 2, l);
        assert!(a.armed && !a.launch_active());
        feed(&mut a, 6, OFF);
        feed(&mut a, 2, l);
        assert!(a.launch_active());
        // not in a levelling mode
        let mut a = arming();
        feed(&mut a, 2, with(Switches { launch: true, acro: false, ..ON }));
        assert!(a.armed && !a.launch_active());
    }

    #[test]
    fn a_lost_link_holds_then_centres_and_drops_the_drone() {
        let mut a = arming();
        let flying = Packet { throttle: 0.4, ..OK };
        time(&mut a, 20, true, OK);
        assert!(a.armed);
        // the last packet was 4 ms before the end: repeats at 150, 200 and 250 ms, then centred sticks every 50 ms
        assert_eq!(time(&mut a, 280, false, flying), [Reception::Repeat; 3]);
        assert_eq!(time(&mut a, 1200, false, flying).iter().filter(|r| **r == Reception::Centred).count(), 24);
        assert!(a.armed && !a.dropped(), "1.484 s");
        time(&mut a, 30, false, flying);
        assert!(!a.armed && a.dropped() && a.block() == block::LINK);
        // back again: half a second until the link counts as good, another half until the switches do
        time(&mut a, 600, true, OFF);
        assert_eq!(a.block(), block::LINK);
        time(&mut a, 600, true, OK);
        assert!(!a.armed && a.block() == block::SWITCH, "the arm switch went off too early to count");
        time(&mut a, 8, true, OFF);
        time(&mut a, 8, true, OK);
        assert!(a.armed);
        // a gap shorter than stage 1 does nothing but block arming for a while
        time(&mut a, 1400, false, flying);
        time(&mut a, 100, true, flying);
        assert!(a.armed);
        time(&mut a, 50, true, OFF);
        assert_eq!(a.block(), block::LINK);
        time(&mut a, 500, true, OFF);
        assert_eq!(a.block(), block::NONE);
        // silence is not a lost link as long as nobody says so
        assert_eq!(time(&mut a, 5, true, OK).len(), 2);
        for _ in 0..40_000 {
            assert_eq!(a.receive(DT_US, false, true), Reception::Nothing);
        }
        assert!(a.armed);
    }
}
