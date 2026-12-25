# Flight physics

The vehicle lives in `sim/crates/am-vehicle`. This file describes every model in it, where the numbers come from, how close the result is to
measured data, and where it is not close. Tables marked "test" are printed by the test suite, so they can be reproduced:

```
node tools/cargo.mjs test --release -p am-vehicle -- --nocapture --test-threads 1
```

## Overview

| Part | File | Rate |
| --- | --- | --- |
| Rigid body, rotor reactions, frame drag | `lib.rs`, `craft.rs` | 8 kHz |
| Motors, ESC, battery (solved together) | `motor.rs`, `battery.rs` | 8 kHz |
| Propeller blade elements, inflow, flapping | `rotor.rs`, `inflow.rs` | 2 kHz per rotor, one rotor per step, loads ramp in between |
| Gyro and accelerometer | `imu.rs` | 8 kHz |
| Contacts and damage | `contact.rs`, `lib.rs` | 8 kHz while something is near |
| Wind, wake memory, winding temperature | `wind.rs`, `wake.rs` | 1 kHz |
| Ground and ceiling rays | `lib.rs` | 125 Hz per rotor |
| Thrust stand and performance numbers | `trim.rs` | on demand |

One step takes 1.7 to 1.9 microseconds native, far from obstacles (test `step_time`, best of 40 runs, 12 thread desktop under heavy load from other
jobs). In WebAssembly with SIMD the whole 8 kHz loop including the flight controller took 2.65 microseconds per step in Node on the same machine, about
2 % of one core. `performance()` takes about 32 ms and `bench()` about 1.5 ms native.

World frame: +Y up, right handed. Body frame: +X right, +Y up, -Z forward, origin in the centre of gravity. Steps longer than 1/8000 s are split, so the
flight does not depend on the loop rate of the flight controller.

## 1. Rigid body

Newton and Euler with a diagonal inertia `I`, integrated with the midpoint rule:

    m dv/dt = R (F_rotors + F_frame) + m g + contacts
    I dw/dt = M - w x (I w + H)         H = sum of spin_i J omega_i along the motor axes

- `w x H` is the gyroscopic torque of the spinning props. A test tilts a craft with two rotors running and checks direction and size (within 10 %).
- The frame feels `-(J domega/dt + Q_aero)` of every motor about its axis. This is the torque that yaws the craft, and it includes the kick of the
  accelerating bell. A test compares the angular momentum the rotors gained with that of the frame: 0.0380 against 0.0385 N m s.
- The attitude is advanced with the exact quaternion of a constant rotation over the step. Position uses the trapezoid, exact for constant acceleration.
- Torque free tumbling about the unstable axis for 2 s keeps angular momentum within 3 % and never gains energy (what is lost is drag of the props).

## 2. Motor and ESC

Equivalent DC machine with `kt = 60 / (2 pi kv)`:

    u  = duty - dead(duty)
    i  = (u Vbat - kt w) / (R_wind(T) + R_esc + x |w|)
    M  = kt i / (1 + (i / 4 i_max)^2) - loss_c sign(w) - loss_w w
    I_bus = u i + g_ripple duty (1 - duty) Vbat

A plain DC model misses published tables badly: real motors draw less current and turn slower near full throttle than `kv` and the winding resistance
say, and draw more at half throttle. Three effects close the gap, each with one constant for all motors:

| Effect | Term | Constant |
| --- | --- | --- |
| Commutation reactance: at several kHz electrical frequency the winding inductance keeps the current from following the commutation | `x = R_25 tau (m / 33 g)^0.14 * pole pairs` | tau = 90 us |
| Dead time of the half bridge, a fixed slice of each PWM period, always against the current, gone at full duty | `450 ns * f_pwm` of duty | 450 ns |
| Eddy currents driven by the PWM ripple, zero at full duty | `g = 1.5 (1 + 2.8 g / m) * 0.55 i0 / V_i0` | 1.5 and 2.8 g |

The factor for small motors in the last line is empirical. It was needed for 1.7 g whoop motors and is not derived from anything.

- No-load current: 45 % constant (hysteresis, bearings), 55 % proportional to speed.
- Winding temperature: heat capacity 300 J/(kg K) of motor mass, 80 % of the published resistance sits in the winding, copper +0.393 %/K, cooling
  `k_cool (0.2 + 0.8 airflow^0.8)`. Checked against the temperatures T-Motor prints (F40: 94 C at 30 C ambient, F1404: 49.5 C at 24 C).
  Above 165 C the enamel ages; a motor burns after a few seconds at 200 C. The test craft reaches 117 C after 10 s of full throttle, and burns after
  11 s with a far too large prop.
- ESC: command latency (`esc.latency_us` plus half a PWM period), phase current limit that allows a punch-out above the rating and folds back under a
  sustained overload.
- Damped light: with `esc.braking` the current may turn negative. Chopping the throttle from full gives -23 A into the battery for a moment (test).
- Turtle mode reverses the sign of `u`; the propeller then flies trailing edge first (section 3).

## 3. Propeller

Blade element theory on 12 rings and 8 azimuth stations per rotor, with an inflow state per ring. No thrust or torque coefficients are stored anywhere.

**Geometry.** Pitch angle `atan(P / 2 pi r)`, exact at 75 % radius and flattened towards the hub, one chord distribution for all props, scaled by
`prop.chord` (mean chord from 15 % radius to the tip). The widest point is 1.19 times the mean.

**Section.** One set of constants for every propeller from 31 mm to 15 inch (`AIRFOIL` in `rotor.rs`):

| Quantity | Value |
| --- | --- |
| Lift slope | 5.41 per rad, with a Prandtl-Glauert correction |
| Zero lift angle | -5.1 deg at high Reynolds numbers; half of it is lost at Re 46 500, `1 / (1 + (Re_c / Re)^2)` |
| Stall | half of the attached lift is gone at sin(alpha - alpha0) = 0.276; the separated part follows `cn sin cos`, `cn sin^2` with cn = 1.85 |
| Rotational stall delay | `1 + 2.0 (c / r)^2` |
| Drag | `0.0085 + 2.16 / sqrt(Re) + 0.024 (lost camber) + 0.0332 (cl - 0.18)^2` |
| Wave drag | `3 (M - 0.62)^2` above Mach 0.62 |
| Blade untwist | 0.004 rad at the tip at 200 m/s for `prop.stiffness` = 1 |

**Induced velocity.** Each ring solves momentum theory through a table of `v / v_h` over axial speed `x = Vc / v_h` and edgewise speed `m = Vt / v_h`:
the exact solution in climb, Glauert's formula in forward flight, the windmill brake solution below x = -2.2. Between hover and that point momentum theory
has no valid solution and the curve is empirical (section 4). The inflow lags with the apparent mass of the annulus (Carpenter and Fridovich), solved
implicitly. Tip loss follows Prandtl. Swirl is subtracted from the blade speed.

**Forward flight.** The advancing and retreating side come out of the azimuth loop. Wake skew and the response of the inflow to the thrust moment follow
Pitt and Peters. Rigid flapping with the blade's own stiffness turns the first harmonic into a tilt of the thrust vector and a hub moment, which gives
the H-force and the pitch-up of a quad entering forward flight. At 15 m/s edgewise a flat 5.1x2.2 blade gains 58 % thrust at constant rpm (translational
lift), a 5.1x4.3 gains nothing because it is near its stall already.

**Turbulent and reverse states.** Descent, windmilling and reversed rotation run through the same loop. Reversed rotation gives 65 % of the normal thrust (test).

**Duct.** `prop.duct` weakens the tip loss, raises the wake area ratio from 0.5 towards 0.72, adds lip thrust that fades in edgewise flow, and adds the
momentum drag and pitching moment of the turned air. A full duct gains 15 % static thrust at equal power (test).

## 4. Wakes

**Vortex ring state.** Three parts, all a function of sink speed over induced velocity and all blown away by edgewise flow:

1. The inflow table has raised induced velocity between x = -0.7 and -1.6.
2. Up to 9 % of the thrust is lost to recirculation through the disc.
3. The rotor swallows eddies of its own wake: noise of 0.6 `v_h` RMS on the inflow, band limited to about the passing frequency of rotor sized eddies
   (8 to 80 Hz), independent per rotor.

| | Simulated (test) | Measured |
| --- | --- | --- |
| Thrust at constant rpm, x = -1.2 | 0.81 of hover | about 0.8 (Veismann et al.) |
| Thrust standard deviation of one rotor, x = -1.2 | 9 % | rises from 2.5 % to about 10 % (same source) |

At constant duty the loss is smaller (9 % at x = -1.2) because the unloaded motor speeds up.

**Propwash.** The craft sheds a puff of downwash every 8 ms into a ring buffer of 96. Puffs start at twice the induced speed, travel with the wind, spread,
slow down (half speed after 16 radii) and stop at the ground. A rotor that flies into them sees their velocity as extra inflow and their decaying
turbulence as noise. Together with the vortex ring noise this is what shakes the craft when it falls back into its own air. Climb, chop, fall 2.3 s,
catch (test, mean of 6 seeds, roll and pitch rate during the catch):

| Controller | RMS | Peak |
| --- | --- | --- |
| Good tune | 5.9 deg/s | 19 deg/s |
| 35 % gains, D term filtered at 40 Hz | 13.8 deg/s | 33 deg/s |
| `opt.propwash` = 0 | 0.5 deg/s | 1.5 deg/s |

The amplitude of the single rotor is backed by data, the amplitude of the whole craft is not: no published logs with known tune were found.

**Front and rear rotors.** In forward flight the rear rotors sit in the sinking wake of the front ones: up to 1.4 times the front rotor's induced velocity,
less with lateral offset and with the distance the wake has sunk. The rear motors work harder in fast flight.

**Ground effect.** Cheeseman and Bennett's image rotor plus the neighbour terms of Sanchez-Cuevas et al., applied as a thrust gain at constant power from
rays along the rotor axes: +16 % at one radius, +7 % at two, +2 % at four (test). Sanchez-Cuevas et al. measured 10 to 25 % at one radius for
quadrotors, more than for a single rotor. Ceilings pull with `0.08 / (z/R + 0.25)^2`; that constant is an estimate.

## 5. Frame aerodynamics and wind

- Drag areas on the three body axes, `F = -1/2 rho |v| CdA_i v_i`. The vertical one grows by up to 50 % at a small angle of attack (a flat body makes more
  normal force than the plain cross flow). Acts in the centre of pressure, so an offset gives a pitching moment. Rotational damping comes from the
  same areas. The wash on the arms costs 6 % of the frame's top area as download.
- Mean wind follows `ln((h + z0) / z0)` with z0 = 5 cm, referenced to 10 m.
- Turbulence: Dryden spectra with the low altitude scales of MIL-F-8785C, plus uncorrelated small eddies per rotor (Kolmogorov scaling).
- Gusts: 1 - cos, 0.8 to 3 s long, every 1.5 to 7 s, mostly along the wind.

## 6. Battery

Open circuit voltage tables for LiPo, LiHV and Li-ion. The DC resistance is split: 70 % ohmic, 30 % with 0.35 s, plus 40 % with 25 s (the slow part comes on
top because published DC resistance is read after about a second). Resistance follows `exp(1900 (1/T - 1/298))` and rises when the pack is nearly empty. The
pack heats itself. All four motors and the avionics share one bus voltage, solved in closed form, so a punch on one motor sags the others.

6S 1300 mAh, 4.2 mOhm per cell (test): 25.2 V, 21.9 V after 3 s of full throttle at about 150 A, 24.5 V five seconds later.
`opt.battery`: 0 constant voltage, 1 sag without discharge, 2 real.

## 7. Sensors

- Gyro: white noise with the given RMS after the sensor's 258 Hz filter, bias, vibration, 16 bit steps, clipping at 2000 deg/s.
- Vibration: imbalance of each rotor at 1x, 2x and blade count times the real rotor angle, growing with rpm squared, through the arm resonance
  (`imu.frame_res_hz`, `imu.frame_damp`) and directly. RPM filters therefore see the true lines. Roll gyro RMS: 0.12 deg/s motors off, 1.9 hover, 3.0
  full throttle; a chipped prop triples the hover value (test). The absolute level is a judgement for a clean 5 inch build.
- Accelerometer: specific force at the centre of gravity plus vibration, 120 Hz, +-16 g.

## 8. Contacts and damage

23 spheres: three on the rim of each prop disc or guard, a foot under each motor, body, camera, battery corners. Each touch is an implicit spring-damper
(soft constraint, Catto) with Coulomb friction, all solved together by projected Gauss-Seidel in the body frame. Restitution and friction combine frame and
surface material. A ray along the path catches what a fast sphere would jump over.

| Test | Result |
| --- | --- |
| Rest for 10 s on feet or back; concrete, grass, ice | drift below 0.0001 mm, no measurable speed |
| 10, 30, 40 m/s into concrete, 4 attitudes | never below the surface, never faster than before |
| 15 to 60 m/s into a 12 mm wall, 8 phases each | never passes |
| Slide at 2 m/s on concrete, snow, ice | 0.33, 0.46, 0.97 m; Coulomb's law gives the same |
| 1 m drop on concrete / snow | bounces 14 cm / 4 cm |
| Turtle flip from the back at 30 to 35 % throttle | upright after 0.3 to 0.5 s, props intact |

Damage scales with the velocity change through one corner within 20 ms, hardness squared, prop speed and `col.toughness`. Hovering props that hit concrete
at 1 m/s get marks, at 6 m/s they break, grass at 3 m/s hardly touches them. Guards protect the props. Health below 0.3 breaks a blade off and leaves a
stub. Full damage also loses a motor when a corner takes more than 11 m/s. The thresholds are judgement, there is no published data.
Water brakes everything and kills the electronics after 0.15 s.

## 9. Calibration against thrust stands

Method: motor data (kv, resistance, no-load current, mass, poles) as published, throttle and terminal voltage of each row as published, air 1.19 kg/m3 and
22 C, winding heated for 8 s. The airfoil constants were fitted once, to eight UIUC wind tunnel propellers with measured geometry (static and moving air,
RMS error of CT and CP 3 to 6 %, one 3 blade prop 8 %) and to the FPV tables together.

**Free per propeller: the mean chord.** Makers do not publish it, so it was fitted per propeller, which means the average thrust level of a table is not a
prediction. What is predicted: the shape over throttle, rpm, current, and everything that is not a static test. For the two whoop props the pitch was
fitted too.

| Propeller | Fitted mean chord | Pitch |
| --- | --- | --- |
| Gemfan 51433-3 | 9.1 mm | nominal 4.3 in |
| T5146-3 | 10.8 mm | nominal 4.6 in |
| HQ 5x4.3x3 | 9.1 mm | nominal |
| Gemfan 3028-3 | 8.3 mm | nominal |
| HQ T3.5x2x3 | 15.5 mm | nominal |
| HQ 7x4x3 | 20.3 mm | nominal |
| C7.5x4.6x3 | 18.5 mm | nominal |
| C10.5x5x3 | 23.2 mm | nominal |
| HQ 10x5x3 | 26.4 mm | nominal |
| Gemfan 1219-3, 31 mm | 4.8 mm | 2.3 in, nominal 1.9 |
| 1636-4, 40 mm | 5.5 mm | 2.8 in, nominal 3.6 |

### Thrust stands (test `thrust_stands`)

| Throttle | V | rpm meas. | sim | err | A meas. | sim | err | g meas. | sim | err |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **Skystars Koko 2207 1950 kv, Gemfan 51433-3, 6S** | | | | | | | | | | |
| 50 % | 23.5 | 18301 | 18970 | +3.7 % | 7.0 | 6.7 | -3.6 % | 497 | 561 | +12.9 % |
| 60 % | 23.5 | 20592 | 21992 | +6.8 % | 10.7 | 10.7 | -0.0 % | 696 | 763 | +9.6 % |
| 70 % | 23.4 | 24050 | 24654 | +2.5 % | 16.4 | 15.7 | -4.3 % | 964 | 970 | +0.6 % |
| 80 % | 23.3 | 26781 | 27032 | +0.9 % | 23.7 | 21.8 | -8.0 % | 1236 | 1181 | -4.5 % |
| 90 % | 23.2 | 29185 | 29143 | -0.1 % | 32.2 | 29.0 | -9.9 % | 1465 | 1389 | -5.2 % |
| 100 % | 23.1 | 30474 | 31361 | +2.9 % | 37.9 | 39.2 | +3.3 % | 1605 | 1632 | +1.7 % |
| **T-Motor F40 Pro IV 1950 kv, T5146-3, 6S** | | | | | | | | | | |
| 50 % | 24.1 | 18862 | 18041 | -4.4 % | 7.5 | 8.3 | +10.5 % | 642 | 622 | -3.1 % |
| 60 % | 24.1 | 21604 | 20622 | -4.5 % | 11.7 | 12.6 | +8.3 % | 866 | 821 | -5.2 % |
| 70 % | 24.0 | 24296 | 22874 | -5.9 % | 17.3 | 18.0 | +4.1 % | 1101 | 1019 | -7.4 % |
| 80 % | 23.9 | 26221 | 24845 | -5.2 % | 23.0 | 24.4 | +6.1 % | 1285 | 1214 | -5.5 % |
| 90 % | 23.8 | 27950 | 26543 | -5.0 % | 29.3 | 31.6 | +7.8 % | 1476 | 1398 | -5.3 % |
| 100 % | 23.6 | 31359 | 28235 | -10.0 % | 40.5 | 41.3 | +2.0 % | 1768 | 1597 | -9.7 % |
| **T-Motor F40 Pro IV 2400 kv, T5146-3, 4S** | | | | | | | | | | |
| 50 % | 16.1 | 17057 | 15416 | -9.6 % | 8.4 | 7.4 | -12.3 % | 512 | 450 | -12.2 % |
| 60 % | 16.0 | 19485 | 17743 | -8.9 % | 12.8 | 11.4 | -11.0 % | 664 | 601 | -9.5 % |
| 70 % | 15.9 | 21792 | 19822 | -9.0 % | 18.2 | 16.3 | -10.3 % | 853 | 756 | -11.4 % |
| 80 % | 15.8 | 23702 | 21660 | -8.6 % | 24.7 | 22.3 | -9.9 % | 1031 | 909 | -11.8 % |
| 90 % | 15.7 | 25239 | 23301 | -7.7 % | 30.7 | 29.2 | -4.7 % | 1158 | 1060 | -8.5 % |
| 100 % | 15.6 | 27649 | 24971 | -9.7 % | 41.4 | 38.6 | -6.7 % | 1424 | 1227 | -13.8 % |
| **T-Motor 2807 1250 kv, C7.5x4.6x3, 6S** | | | | | | | | | | |
| 30 % | 22.2 | 6628 | 6919 | +4.4 % | 2.6 | 2.7 | +1.4 % | 353 | 364 | +3.2 % |
| 50 % | 22.1 | 10340 | 10547 | +2.0 % | 9.7 | 9.3 | -4.3 % | 887 | 900 | +1.5 % |
| 70 % | 21.9 | 13186 | 13392 | +1.6 % | 21.0 | 20.8 | -0.6 % | 1463 | 1496 | +2.3 % |
| 80 % | 21.8 | 14333 | 14554 | +1.5 % | 28.2 | 28.4 | +0.4 % | 1739 | 1786 | +2.7 % |
| 100 % | 21.5 | 15966 | 16632 | +4.2 % | 44.3 | 48.6 | +9.6 % | 2178 | 2372 | +8.9 % |
| **Hobbywing 2807 1300 kv, HQ 7x4x3, 6S** | | | | | | | | | | |
| 40 % | 24.0 | 10608 | 10238 | -3.5 % | 6.4 | 5.6 | -12.0 % | 648 | 664 | +2.5 % |
| 50 % | 24.0 | 12747 | 12314 | -3.4 % | 10.7 | 9.9 | -7.3 % | 966 | 984 | +1.9 % |
| 60 % | 24.0 | 14736 | 14187 | -3.7 % | 16.6 | 15.7 | -5.3 % | 1326 | 1329 | +0.2 % |
| 70 % | 24.0 | 16623 | 15866 | -4.6 % | 24.6 | 23.0 | -6.3 % | 1732 | 1684 | -2.8 % |
| 80 % | 24.0 | 18358 | 17363 | -5.4 % | 34.4 | 31.9 | -7.3 % | 2162 | 2039 | -5.7 % |
| 90 % | 24.0 | 19775 | 18689 | -5.5 % | 46.1 | 42.2 | -8.5 % | 2560 | 2384 | -6.9 % |
| 100 % | 24.0 | 20611 | 20071 | -2.6 % | 56.7 | 56.4 | -0.6 % | 2818 | 2775 | -1.5 % |
| **T-Motor 3115 900 kv, C10.5x5x3, 6S** | | | | | | | | | | |
| 30 % | 22.2 | 5048 | 5096 | +0.9 % | 3.7 | 3.6 | -1.6 % | 593 | 581 | -2.0 % |
| 50 % | 22.0 | 7815 | 7864 | +0.6 % | 13.7 | 13.1 | -4.2 % | 1475 | 1475 | +0.0 % |
| 70 % | 21.7 | 9957 | 10083 | +1.3 % | 30.5 | 30.2 | -0.8 % | 2427 | 2498 | +2.9 % |
| 80 % | 21.5 | 10778 | 11007 | +2.1 % | 41.2 | 41.6 | +1.0 % | 2853 | 3007 | +5.4 % |
| 100 % | 21.1 | 11873 | 12668 | +6.7 % | 64.4 | 72.9 | +13.2 % | 3496 | 4053 | +15.9 % |
| **Hobbywing 3115 900 kv, HQ 10x5x3, 6S** | | | | | | | | | | |
| 40 % | 24.0 | 6999 | 7021 | +0.3 % | 7.5 | 8.1 | +8.3 % | 1089 | 1118 | +2.6 % |
| 50 % | 24.0 | 8663 | 8442 | -2.6 % | 14.2 | 14.5 | +2.2 % | 1728 | 1649 | -4.6 % |
| 60 % | 24.0 | 10072 | 9726 | -3.4 % | 23.0 | 23.2 | +0.8 % | 2403 | 2221 | -7.6 % |
| 70 % | 24.0 | 11403 | 10880 | -4.6 % | 34.4 | 34.2 | -0.7 % | 3152 | 2810 | -10.9 % |
| 80 % | 24.0 | 12713 | 11909 | -6.3 % | 49.9 | 47.5 | -4.9 % | 4006 | 3398 | -15.2 % |
| 90 % | 24.0 | 13779 | 12821 | -7.0 % | 69.8 | 63.0 | -9.7 % | 4831 | 3969 | -17.8 % |
| 100 % | 24.0 | 14171 | 13771 | -2.8 % | 80.9 | 84.5 | +4.4 % | 5177 | 4617 | -10.8 % |
| **T-Motor F1404 2900 kv, Gemfan 3028-3, 4S** | | | | | | | | | | |
| 50 % | 16.8 | 18626 | 18966 | +1.8 % | 1.5 | 1.4 | -5.4 % | 101 | 101 | +0.3 % |
| 60 % | 16.8 | 21386 | 21887 | +2.3 % | 2.2 | 2.1 | -1.8 % | 134 | 137 | +1.9 % |
| 70 % | 16.8 | 24257 | 24543 | +1.2 % | 3.0 | 3.0 | +0.4 % | 171 | 174 | +1.6 % |
| 80 % | 16.8 | 26608 | 26932 | +1.2 % | 3.9 | 4.1 | +3.7 % | 209 | 211 | +1.1 % |
| 90 % | 16.8 | 29113 | 29110 | -0.0 % | 5.1 | 5.3 | +4.1 % | 253 | 249 | -1.5 % |
| 100 % | 16.7 | 31327 | 31454 | +0.4 % | 6.4 | 7.0 | +10.1 % | 295 | 294 | -0.5 % |
| **T-Motor F1404 2900 kv, HQ T3.5x2x3, 4S** | | | | | | | | | | |
| 50 % | 16.8 | 16954 | 17296 | +2.0 % | 2.0 | 1.9 | -2.6 % | 137 | 138 | +1.0 % |
| 70 % | 16.8 | 21611 | 21763 | +0.7 % | 4.1 | 4.1 | -0.7 % | 226 | 228 | +1.1 % |
| 100 % | 16.7 | 26739 | 26964 | +0.8 % | 8.5 | 9.2 | +7.8 % | 350 | 363 | +3.7 % |

Over the 51 rows:

| | Mean error | Worst | Goal | Rows inside the goal |
| --- | --- | --- | --- | --- |
| rpm | 3.9 % | 10.0 % | 8 % | 45 of 51 |
| Current | 5.4 % | 13.2 % | 15 % | 51 of 51 |
| Thrust | 5.6 % | 17.8 % | 8 % | 36 of 51 |

### Thrust over rpm (test `thrust_over_rpm`)

Miniquadtestbench runs are short bursts, so only thrust against rpm is compared.

| rpm | g meas. | sim | err |
| ---: | ---: | ---: | ---: |
| **Five33 2207 1845 kv, HQ 5x4.3x3, 6S** | | | |
| 12733 | 251 | 233 | -7.1 % |
| 21541 | 720 | 689 | -4.3 % |
| 29822 | 1352 | 1373 | +1.6 % |
| 36535 | 1960 | 2167 | +10.6 % |
| **iFlight XING 2306 2350 kv, HQ 5x4.3x3, 4S** | | | |
| 10558 | 159 | 159 | -0.1 % |
| 17808 | 476 | 465 | -2.3 % |
| 24771 | 920 | 923 | +0.3 % |
| 30225 | 1379 | 1414 | +2.6 % |

### 1S whoop motors (test `whoop_thrust_per_amp`)

The maker lists current and thrust at 3.7 V but no rpm. The winding resistance is that of a comparable 0802 motor of another brand.

| A | g meas. | sim | err | rpm sim |
| ---: | ---: | ---: | ---: | ---: |
| **EX0802 25000 kv, Gemfan 1219-3 (31 mm)** | | | | |
| 1.03 | 8.4 | 8.5 | +1.6 % | 27348 |
| 1.86 | 14.0 | 15.0 | +7.4 % | 36362 |
| 3.05 | 21.4 | 22.1 | +3.5 % | 44184 |
| 3.97 | 26.6 | 26.5 | -0.2 % | 48410 |
| 4.41 | 27.8 | 28.4 | +2.1 % | 50071 |
| **EX0802 22000 kv, Gemfan 1219-3 (31 mm)** | | | | |
| 1.06 | 8.8 | 8.1 | -7.5 % | 26704 |
| 1.94 | 14.8 | 15.3 | +3.4 % | 36679 |
| 3.05 | 21.7 | 22.4 | +3.2 % | 44430 |
| 3.68 | 24.9 | 25.6 | +2.8 % | 47526 |
| **EX0802 22000 kv, 40 mm 4 blade (1636-4)** | | | | |
| 1.00 | 9.5 | 9.9 | +4.0 % | 16463 |
| 1.94 | 16.5 | 17.3 | +4.8 % | 21827 |
| 3.00 | 23.1 | 23.4 | +1.5 % | 25453 |
| 4.04 | 28.9 | 28.2 | -2.5 % | 27935 |
| 4.97 | 32.8 | 31.7 | -3.4 % | 29645 |

### Misses

- **HQ 10x5x3 from 70 % on: thrust 11 to 18 % low.** Its published thrust per rpm squared rises by 16 % from the first to the last row, that of the
  similar C10.5x5x3 only by 7 %. In the model it is 7 % and 13 %.
- **C10.5x5x3 at full throttle: thrust 16 % and current 13 % high**, because the rpm is 7 % high. The rows up to 80 % fit.
- **F40 2400 kv on 4S: rpm 8 to 10 % low, thrust 9 to 14 % low.** The table implies about 0.10 ohm of series resistance at full throttle; the
  commutation time constant shared by all motors gives about 0.13. The 1950 kv version of the same motor implies 0.18 to 0.24.
- **F40 1950 kv, last row: rpm 10 % low.** The table jumps by 3400 rpm between 90 and 100 % throttle, by 1700 to 2700 in the steps before.
- **Koko at 50 and 60 %: thrust 10 to 13 % high.** The table's first row has 14 % less thrust per rpm squared than its
  last one, the second 5 % less.

## 10. The whole craft against published numbers

Reference: 5 inch, 680 g, 6S 1300 mAh, 1950 kv, 51433 with 9.1 mm chord, no action camera (the schema defaults except for the chord).

| | Simulated | Published |
| --- | --- | --- |
| Top speed, level | 200 km/h (trim), 192 km/h flown with a sagging pack | typical 6S 5 inch 150, fast ones above 200; GEPRC Vapor D5 165; one log 187 |
| Same with 1.3 / 1.6 times the drag area (action camera) | 185 / 173 km/h | no source; the project goal for a freestyle 5 inch is 150 to 180 |
| Vertical climb | 172 km/h | |
| Hover throttle (duty) | 27 % | GEPRC Vapor D5 19 % (stick position, other weight) |
| Hover current, avionics included | 6.2 A | |
| Hover time to 80 % used | 10 min | |
| Steady 60 km/h | 9.5 min | mixed cruising 4 to 6 min |
| Full throttle current | 152 A | 4 x 37.9 A on the thrust stand |
| Rotor spin up, 63 % of hover to full | 33 ms | 33 ms for a 5 inch, 0.75 kg craft (NeuroBEM) |
| Whoop, 31 mm prop | 16 ms | 32.7 ms whoop, 17.0 ms 3 inch (arXiv 2605.05483) |
| Free fall, props off, flat / nose down | 21 / 22 m/s | none found; 28 m/s from the frame area alone, the windmilling props add the rest |
| Peak angular acceleration roll / pitch / yaw | 44 000 / 40 000 / 11 700 deg/s2 | |
| Thrust to weight, disk loading | 9.1, 127 N/m2 | |

Two rows need a comment. Steady cruise lasts longer than any pilot reports because nobody flies steadily: 4 to 6 minutes correspond to 10 to 16 A on
average, 2 to 3 minutes of hard flying to 21 to 31 A, which is 14 to 20 % of the full throttle current. And the whoop spins up twice as fast as the published
one; motor inertia is a parameter, 6e-9 kg m2 was assumed here.

## 11. Known limits

- The propeller is a rigid blade with first harmonic flapping. No blade torsion beyond a static untwist, no flutter, no noise model.
- One chord distribution and one section shape for all props. Real props differ, which is part of the scatter in section 9.
- The Reynolds number correction is fitted to props between about 25 000 and 250 000. Whoop props run at 10 000 to 20 000, where thrust per ampere reacts
  strongly to the assumed chord.
- The descent part of the inflow curve is taken from small fixed pitch rotors in vertical descent. Steep descent with forward speed is an interpolation.
- Wakes are one merged column per craft, not four, and do not know walls. They do not push other objects.
- Ground effect uses one ray per rotor: a craft half over an edge sees each rotor either in or out.
- The motor has no current ripple, demagnetisation or desync. Shorted phases after a crash are not modelled.
- The frame does not flex; its resonance only shows up on the gyro.
- Contacts use spheres: a thin branch between two of them is only felt when it reaches one.
- The battery has no cell mismatch and no ageing.

## 12. Data for parts and tuning

`prop.chord` decides thrust and current almost linearly. The fitted values above are mean chords by the definition in section 3. A photo or a calliper usually
gives the widest point: divide by 1.19. `prop.ct_scale` and `prop.cq_scale` stay at 1 for everything in this file.

Events carry these values in `aux`: contact = approach speed in m/s, scrape = sliding speed in m/s (its impulse field is the normal force in N),
prop strike, prop break and motor burn = motor index, crash = velocity change in m/s, water = speed at entry.

## References

- J. Brandt, M. Selig: UIUC Propeller Data Site, https://m-selig.ae.illinois.edu/props/propDB.html
- P. Carpenter, B. Fridovich: Effect of a rapid blade-pitch increase on the thrust and induced-velocity response of a full-scale helicopter rotor, NACA TN 3044, 1953
- D. Pitt, D. Peters: Theoretical prediction of dynamic-inflow derivatives, Vertica 5, 1981
- I. Cheeseman, W. Bennett: The effect of the ground on a helicopter rotor in forward flight, ARC R&M 3021, 1955
- P. Sanchez-Cuevas, G. Heredia, A. Ollero: Characterization of the aerodynamic ground effect and its influence in multirotor control, 2017
- M. Veismann et al.: paper 77-2021-0193 of the 77th VFS Annual Forum, 2021 (rotors in axial descent)
- W. Johnson: Model for vortex ring state influence on rotorcraft flight dynamics, AHS 2004
- J. G. Leishman: Principles of Helicopter Aerodynamics (induced velocity fit, flapping, tip loss)
- MIL-F-8785C (turbulence spectra and scales)
- E. Catto: Soft Constraints, GDC 2011
- L. Bauersfeld et al.: NeuroBEM, https://arxiv.org/abs/2106.08015
- L. Bauersfeld, D. Scaramuzza: Range, endurance, and optimal speed estimates for multicopters, https://arxiv.org/abs/2109.04741
- Motor time constants of small craft: https://arxiv.org/abs/2605.05483

Thrust stand data:

- Skystars Koko 2207 1950 kv: https://firstquadcopter.com/reviews/skystars-koko-2207-1950kv-review
- T-Motor F40 Pro IV: https://ligpower.com/product/f40pro-4-fpv-motor.html
- T-Motor F1404: https://ligpower.com/product/f1404-kv4600-fpv-motor.html
- T-Motor 2807 1250 kv: https://uav-en.tmotor.com/2026/Motor_0126/1333.html
- T-Motor 3115 900 kv: https://uav-en.tmotor.com/2026/Motor_0126/1338.html (C13 and C15 props for the airfoil fit: 1336, 1337)
- Hobbywing 2807 1300 kv and 3115 900 kv: data sheets of the maker, 24 V tables
- Happymodel EX0802 25000 / 22000 kv: maker's table at 3.7 V; winding resistance from the RCInPower EVO 0802 page of hobbyrc.co.uk
- Miniquadtestbench: Five33 2207, iFlight XING 2306, https://www.miniquadtestbench.com
- Speeds: https://www.unmannedtechshop.co.uk, https://oscarliang.com (GEPRC Vapor D5 review), a build log on rotorbuilds.com
