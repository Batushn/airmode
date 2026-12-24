//! What `fc/core.c`, `fc/rc_controls.c`, `rx/rx.c` and `flight/failsafe.c` decide per radio packet: arming and its rules, turtle
//! mode, launch control, when the I term may work, and what happens without a link.
use crate::rc::MIN_CHECK;

const AIRMODE_ACTIVATE_PERCENT: i32 = 25;
/// Packets with the switch off before the motors stop, so that a single bad one does not end the flight.
const DISARM_PACKETS: u32 = 3;
/// The receiver repeats the last sticks this long before it falls back to centred sticks and closed throttle.
const HOLD_S: f32 = 0.3;
/// Failsafe stage 1: after this time without a link the drone drops.
const STAGE1_S: f32 = 0.4;
/// The link has to be good again for this long before arming is possible after a failsafe.
const RECOVERY_S: f32 = 0.5;
const RESEND_S: f32 = 0.05;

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

#[derive(Clone, Copy, PartialEq, Eq, Default)]
enum Launch {
    #[default]
    Disabled,
    Active,
    Triggered,
}

/// One packet, and what the arming rules want to know about the craft.
#[derive(Clone, Copy, Default)]
pub struct Packet {
    pub arm: bool,
    pub turtle: bool,
    pub launch: bool,
    /// No levelling mode selected, a condition of launch control.
    pub acro: bool,
    pub throttle: f32,
    pub upright: bool,
    pub battery_ok: bool,
}

#[derive(Default)]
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
    off_packets: u32,
    turtle_block: bool,
    switch_block: bool,
    block: u8,
    lost_s: f32,
    recovery_s: f32,
    resend_s: f32,
}

impl Arming {
    pub fn configure(&mut self, airmode: bool, launch_throttle: f32) {
        self.airmode = airmode;
        self.launch_percent = launch_throttle as i32;
    }

    /// Reason why arming is not possible, see `FcOutput::arm_block`.
    pub fn block(&self) -> u8 {
        if self.armed {
            block::NONE
        } else {
            self.block
        }
    }
    pub fn launch_active(&self) -> bool {
        self.launch == Launch::Active
    }
    /// The sticks are those of the pilot and not failsafe values.
    pub fn sticks_live(&self) -> bool {
        self.lost_s < HOLD_S
    }

    fn disarm(&mut self) {
        self.armed = false;
        self.turtle = false;
        self.throttle_raised = false;
        self.airmode_active = false;
        self.reset_iterm = true;
    }

    /// On every loop. True when failsafe stick values have to be fed into the RC path now.
    pub fn watch_link(&mut self, dt: f32, link_ok: bool) -> bool {
        if link_ok {
            self.lost_s = 0.0;
            self.resend_s = 0.0;
            self.recovery_s = (self.recovery_s - dt).max(0.0);
            return false;
        }
        self.lost_s = (self.lost_s + dt).min(3600.0);
        if self.lost_s >= STAGE1_S {
            self.disarm();
            self.recovery_s = RECOVERY_S;
            self.switch_block = true;
            self.block = block::LINK;
        }
        if self.lost_s < HOLD_S {
            return false;
        }
        self.resend_s -= dt;
        if self.resend_s <= 0.0 {
            self.resend_s = RESEND_S;
            return true;
        }
        false
    }

    fn find_block(&self, c: &Packet) -> u8 {
        if self.turtle_block {
            block::TURTLE
        } else if self.recovery_s > 0.0 {
            block::LINK
        } else if c.throttle >= MIN_CHECK {
            block::THROTTLE
        } else if !c.upright && !c.turtle {
            block::TILTED
        } else if !c.battery_ok {
            block::BATTERY
        } else if self.switch_block {
            block::SWITCH
        } else {
            block::NONE
        }
    }

    /// `processRx()`, `updateArmingStatus()` and `tryArm()`. True when launch control lets go: the I terms start over.
    pub fn packet(&mut self, c: &Packet) -> bool {
        let throttle_low = c.throttle < MIN_CHECK;
        let percent = (((c.throttle - MIN_CHECK) / (1.0 - MIN_CHECK)).clamp(0.0, 1.0) * 100.0) as i32;
        let mut launched = false;
        if self.armed {
            if percent >= AIRMODE_ACTIVATE_PERCENT {
                self.throttle_raised = true;
            }
            if self.launch == Launch::Active && percent > self.launch_percent {
                self.launch = Launch::Triggered;
                launched = true;
            }
            if self.airmode && !self.launch_active() {
                self.airmode_active = self.throttle_raised;
            }
        } else if self.launch != Launch::Triggered || !c.launch {
            // a second start needs the switch to go off in between
            self.launch = Launch::Disabled;
        }

        if self.armed && self.turtle && !c.turtle {
            // the motors go back to their normal direction, the pilot has to arm again
            self.disarm();
            self.turtle_block = true;
        }
        if c.arm {
            self.off_packets = 0;
            if !self.armed {
                self.block = self.find_block(c);
                if self.block == block::NONE {
                    self.armed = true;
                    self.turtle = c.turtle;
                    if c.launch && c.acro && !c.turtle && self.launch == Launch::Disabled {
                        self.launch = Launch::Active;
                    }
                } else {
                    self.switch_block = true;
                }
            }
        } else {
            self.off_packets = self.off_packets.saturating_add(1);
            if self.armed && self.off_packets > DISARM_PACKETS {
                self.disarm();
            }
            if !self.armed {
                self.turtle_block = false;
                self.switch_block = false;
                self.block = self.find_block(c);
            }
        }
        self.reset_iterm = !(self.armed && (self.airmode_active || !throttle_low || self.launch_active()));
        launched
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const OK: Packet = Packet { arm: true, turtle: false, launch: false, acro: true, throttle: 0.0, upright: true, battery_ok: true };
    const OFF: Packet = Packet { arm: false, ..OK };

    fn arming() -> Arming {
        let mut a = Arming::default();
        a.configure(true, 20.0);
        a
    }
    fn feed(a: &mut Arming, n: usize, c: Packet) {
        for _ in 0..n {
            a.packet(&c);
        }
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
        feed(&mut a, 1, OK);
        assert!(a.armed && a.block() == block::NONE);
    }

    #[test]
    fn arms_only_upright_and_with_a_battery() {
        let mut a = arming();
        feed(&mut a, 1, Packet { upright: false, ..OK });
        assert!(!a.armed && a.block() == block::TILTED);
        feed(&mut a, 1, OFF);
        feed(&mut a, 1, Packet { battery_ok: false, ..OK });
        assert!(!a.armed && a.block() == block::BATTERY);
    }

    #[test]
    fn one_bad_packet_does_not_disarm() {
        let mut a = arming();
        feed(&mut a, 1, OK);
        feed(&mut a, 3, OFF);
        assert!(a.armed);
        feed(&mut a, 1, OK);
        feed(&mut a, 3, OFF);
        assert!(a.armed);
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
        a.configure(false, 20.0);
        a = Arming { airmode_active: false, ..a };
        feed(&mut a, 1, OK);
        assert!(a.reset_iterm);
    }

    #[test]
    fn turtle_mode_starts_and_ends_with_arming() {
        let mut a = arming();
        feed(&mut a, 1, Packet { upright: false, turtle: true, ..OK });
        assert!(a.armed && a.turtle);
        feed(&mut a, 1, OK);
        assert!(!a.armed && !a.turtle && a.block() != block::NONE);
        feed(&mut a, 20, OK);
        assert_eq!(a.block(), block::TURTLE);
        feed(&mut a, 1, OFF);
        feed(&mut a, 1, OK);
        assert!(a.armed && !a.turtle);
        // the switch does nothing in the air
        feed(&mut a, 3, Packet { turtle: true, ..OK });
        assert!(a.armed && !a.turtle);
    }

    #[test]
    fn launch_control_triggers_once() {
        let mut a = arming();
        let l = Packet { launch: true, ..OK };
        feed(&mut a, 1, l);
        assert!(a.launch_active() && !a.reset_iterm);
        feed(&mut a, 1, Packet { throttle: 0.22, ..l });
        assert!(a.launch_active());
        assert!(a.packet(&Packet { throttle: 0.3, ..l }));
        assert!(!a.launch_active());
        // rearming with the switch still on is a normal start
        feed(&mut a, 5, Packet { arm: false, ..l });
        feed(&mut a, 1, l);
        assert!(a.armed && !a.launch_active());
        feed(&mut a, 5, OFF);
        feed(&mut a, 1, l);
        assert!(a.launch_active());
        // not in a levelling mode
        let mut a = arming();
        feed(&mut a, 1, Packet { acro: false, ..l });
        assert!(a.armed && !a.launch_active());
    }

    #[test]
    fn a_lost_link_drops_the_drone_after_stage_1() {
        let dt = 1.0 / 8000.0;
        let mut a = arming();
        feed(&mut a, 1, OK);
        let mut substituted = 0;
        for i in 0..3199 {
            substituted += a.watch_link(dt, false) as u32;
            assert!(a.armed);
            assert_eq!(a.sticks_live(), i < 2399, "{i}");
        }
        assert_eq!(substituted, 2, "0.3 s and 0.35 s");
        a.watch_link(dt, false);
        a.watch_link(dt, false);
        assert!(!a.armed && a.block() == block::LINK);
        // it comes back: half a second of good packets and the switch off
        a.watch_link(dt, true);
        feed(&mut a, 1, OFF);
        assert_eq!(a.block(), block::LINK);
        for _ in 0..4000 {
            a.watch_link(dt, true);
        }
        feed(&mut a, 1, OK);
        assert!(a.armed);
        // a short gap does nothing
        for _ in 0..3000 {
            a.watch_link(dt, false);
        }
        a.watch_link(dt, true);
        feed(&mut a, 1, OK);
        assert!(a.armed);
    }
}
