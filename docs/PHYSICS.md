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

Cost of one step, native, best run on a 12 thread desktop that was busy with other jobs (test `a_step_is_cheap_everywhere`, `tests/cost.rs`):

| Where | One step |
| --- | --- |
| Open air, empty world | 1.9 us |
| 20 m/s, 30 m above a yard of 60 000 triangles and a heightfield | 1.9 us |
| 6 m/s between the boxes of that yard | 2.0 us |
| Tumbling through the boxes, contacts all the time | 2.0 us |

The same test counts heap allocations during these steps: none. In WebAssembly with SIMD the whole 8 kHz loop with flight controller and link takes
3.5 us per step in Node on that machine, 3 % of one core.

World frame: +Y up, right handed. Body frame: +X right, +Y up, -Z forward, origin in the centre of gravity. Steps longer than 1/8000 s are split, so the
flight does not depend on the loop rate of the flight controller.

## 1. Rigid body

Newton and Euler with a diagonal inertia `I`, integrated with the midpoint rule:

    m dv/dt = R (F_rotors + F_frame) + m g + contacts
    I dw/dt = M - w x (I w + H)         H = sum of spin_i J omega_i along the motor axes

- `w x H` is the gyroscopic torque of the spinning props. A test tilts a craft with two rotors running and checks direction and size (within 10 %).
- The frame feels `-(J domega/dt + Q_aero)` of every motor about its axis. This is the torque that yaws the craft, and it includes the kick of the
  accelerating bell. A test compares the angular momentum the rotors gained with that of the frame: 0.0397 against 0.0404 N m s.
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
| Commutation reactance: at several kHz electrical frequency the winding inductance keeps the current from following the commutation | `x = R_25 tau max(1, m / 33 g)^0.54 * pole pairs` | tau = 63 us |
| Dead time of the half bridge, a fixed slice of each PWM period, always against the current, gone at full duty | `150 ns * f_pwm` of duty | 150 ns |
| Eddy currents driven by the PWM ripple, zero at full duty | `g = 0.8 (1 + 1.44 g / m) * 0.75 i0 / V_i0` | 0.8 and 1.44 g |

The mass terms are empirical. They were fitted together with the propeller section to 1099 rows of T-Motor tables: 25 motor versions from the M1002 for whoops
to the F100.

- No-load current: 25 % constant (hysteresis, bearings), 75 % proportional to speed.
- Winding temperature: heat capacity 300 J/(kg K) of motor mass, 80 % of the published resistance sits in the winding, copper +0.393 %/K, cooling
  `k_cool (0.2 + 0.8 airflow^0.8)`. Checked against the temperatures T-Motor prints (F40: 94 C at 30 C ambient, F1404: 49.5 C at 24 C).
  Above 165 C the enamel ages; a motor burns after a few seconds at 200 C. The test craft reaches 121 C after 10 s of full throttle, and burns after
  12 s with a far too large prop.
- ESC: command latency (`esc.latency_us` plus half a PWM period), phase current limit that allows a punch-out above the rating and folds back under a
  sustained overload.
- Damped light: with `esc.braking` the current may turn negative. Chopping the throttle from full gives -27 A into the battery for a moment (test).
- Turtle mode reverses the sign of `u`; the propeller then flies trailing edge first (section 3).

## 3. Propeller

Blade element theory on 12 rings and 8 azimuth stations per rotor, with an inflow state per ring. No thrust or torque coefficients are stored anywhere.

**Geometry.** Pitch angle `atan(P / 2 pi r)`, exact at 75 % radius and flattened towards the hub, one chord distribution for all props, scaled by
`prop.chord` (mean chord from 15 % radius to the tip). The widest point is 1.19 times the mean.

**Section.** One set of constants for every propeller from 31 mm to 15 inch (`AIRFOIL` in `rotor.rs`):

| Quantity | Value |
| --- | --- |
| Lift slope | 5.23 per rad, with a Prandtl-Glauert correction |
| Zero lift angle | -4.2 deg at high Reynolds numbers; the share `s = 1 / (1 + (Re / 51 400)^2)` of it is lost to laminar separation |
| Stall | half of the attached lift is gone at sin(alpha - alpha0) = 0.395; the separated part follows `cn sin cos`, `cn sin^2` with cn = 1.77 |
| Rotational stall delay | `1 + 1.96 (c / r)^2` |
| Drag | `0.0188 + 1.86 / sqrt(Re) + s (0.0108 + 0.0729 cl^2)` |
| Wave drag | `3 (M - 0.615)^2` above Mach 0.615 |
| Blade untwist | 0.0124 rad at the tip at 200 m/s for `prop.stiffness` = 1 |

The lift dependent drag belongs to low Reynolds numbers: a thin blade with a separated nose loses its leading edge suction, so the lift tilts back. Without
it small and highly loaded blades need 20 to 30 % too little torque, and the error reappears as a motor that seems to lose too much.

**Induced velocity.** Each ring solves momentum theory through a table of `v / v_h` over axial speed `x = Vc / v_h` and edgewise speed `m = Vt / v_h`:
the exact solution in climb, Glauert's formula in forward flight, the windmill brake solution below x = -2.2. Between hover and that point momentum theory
has no valid solution and the curve is empirical (section 4). The inflow lags with the apparent mass of the annulus (Carpenter and Fridovich), solved
implicitly. Tip loss follows Prandtl. Swirl is subtracted from the blade speed.

**Forward flight.** The advancing and retreating side come out of the azimuth loop. Wake skew and the response of the inflow to the thrust moment follow
Pitt and Peters. Rigid flapping with the blade's own stiffness turns the first harmonic into a tilt of the thrust vector and a hub moment, which gives
the H-force and the pitch-up of a quad entering forward flight. At 15 m/s edgewise and constant rpm a flat 5.1x2.2 blade gains 63 % thrust (translational
lift), a 5.1x4.3 gains 29 % (test `forward_flight`).

**Turbulent and reverse states.** Descent, windmilling and reversed rotation run through the same loop. Reversed rotation gives 59 % of the normal thrust (test).
A rotor that only the air turns runs forwards when the air comes from above and backwards when it comes from below, at J = 0.9 for a 4.3 inch pitch (test
`free_rotor_windmills_the_right_way`). In 1560 states over all of these regimes the air receives power, it never supplies any (test
`air_never_gives_energy_away`: shaft power minus work on the craft stays above 17 % of the power exchanged).

**Duct.** `prop.duct` weakens the tip loss, raises the wake area ratio from 0.5 towards 0.64, adds lip thrust that fades in edgewise flow, and adds the
momentum drag and pitching moment of the turned air. A full duct gains 12 % static thrust at equal power (test). Shrouds in the laboratory gain up to 94 %
(Pereira 2008), but with tip gaps of 0.1 % of the diameter; the gap of a cinewhoop is 20 times that. No thrust stand data of a real cinewhoop duct against
the open propeller was found, so this number is an estimate.

## 4. Wakes

**Vortex ring state.** Three parts, all a function of sink speed over induced velocity and all blown away by edgewise flow:

1. The inflow table has raised induced velocity between x = -0.7 and -1.6.
2. Up to 9 % of the thrust is lost to recirculation through the disc.
3. The rotor swallows eddies of its own wake: noise of 0.3 `v_h` RMS on the inflow, band limited to about the passing frequency of rotor sized eddies
   (8 to 80 Hz), independent per rotor. The blades feel these eddies directly. They do not move the operating point on the inflow table: its curve
   is an average over such eddies already, and averaging twice would wash the thrust loss out.

| | Simulated | Measured |
| --- | --- | --- |
| Thrust at constant rpm, x = -1.2 | 0.80 of hover (test `vortex_ring_state`) | about 0.8 (Veismann et al.) |
| Thrust of the whole craft at constant duty, x = -1.2 | 0.81 of hover (test `vortex_ring_state_costs_thrust_and_shakes`) | |
| Thrust standard deviation of one rotor, x = -1.2 | 12 % | rises from 2.5 % to about 10 % (Veismann et al.) |

**Propwash.** The craft sheds a puff of downwash every 8 ms into a ring buffer of 96. Puffs start at twice the induced speed, travel with the wind, spread,
slow down (half speed after 16 radii) and stop at the ground. A rotor that flies into them sees their velocity as extra inflow and their decaying
turbulence as noise: 0.4 of the local jet speed RMS, a free jet has 0.25 on its axis and more at its edge. Together with the vortex ring noise this is what
shakes the craft when it falls back into its own air. Section 11 shows what a pilot sees of it.

**Front and rear rotors.** In forward flight the rear rotors sit in the sinking wake of the front ones: up to 1.4 times the front rotor's induced velocity,
less with lateral offset and with the distance the wake has sunk. The rear motors work harder in fast flight.

**Ground effect.** Cheeseman and Bennett's image rotor plus the neighbour terms of Sanchez-Cuevas et al., applied as a thrust gain at constant power from
rays along the rotor axes: +17 % at one radius, +8 % at two, +3 % at four (test). Sanchez-Cuevas et al. measured 10 to 25 % at one radius for
quadrotors, more than for a single rotor. Ceilings pull with `0.08 / (z/R + 0.25)^2`; that constant is an estimate.

## 5. Frame aerodynamics and wind

- Drag areas on the three body axes, `F = -1/2 rho |v| CdA_i v_i`. The vertical one grows by up to 50 % at a small angle of attack (a flat body makes more
  normal force than the plain cross flow). Acts in the centre of pressure, so an offset gives a pitching moment. Rotational damping comes from the
  same areas. The wash on the arms costs 6 % of the frame's top area as download.
- Mean wind follows `ln((h + z0) / z0)` with z0 = 5 cm, referenced to 10 m.
- Turbulence: Dryden spectra with the low altitude scales of MIL-F-8785C, plus uncorrelated small eddies per rotor (Kolmogorov scaling).
- Gusts: 1 - cos, 0.8 to 3 s long, every 1.5 to 7 s, mostly along the wind.

## 6. Battery

Open circuit voltage tables for LiPo, LiHV and Li-ion. The DC resistance is split: 70 % ohmic, 36 % with 0.35 s, plus 50 % with 25 s (the slow part comes on
top because published DC resistance is read after about a second). Resistance follows `exp(1900 (1/T - 1/298))` and rises when the pack is nearly empty. The
pack heats itself. All four motors and the avionics share one bus voltage, solved in closed form, so a punch on one motor sags the others.

6S 1300 mAh, 4.2 mOhm per cell (tests): 25.2 V, 21.5 V after 3 s of full throttle at about 165 A, 24.5 V five seconds later. Half full at 120 A: 3.42 V
per cell after one second, 3.38 V after five. A punch from hover draws 550 A for a few milliseconds and pulls the pack to 17 V; the filtered values on an OSD
never show that.
`opt.battery`: 0 constant voltage, 1 sag without discharge, 2 real.

## 7. Sensors

- Gyro: white noise with the given RMS after the sensor's 258 Hz filter, bias, vibration, 16 bit steps, clipping at 2000 deg/s.
- Vibration: imbalance of each rotor at 1x, 2x and blade count times the real rotor angle, growing with rpm squared, through the arm resonance
  (`imu.frame_res_hz`, `imu.frame_damp`) and directly. RPM filters therefore see the true lines. Roll gyro RMS: 0.12 deg/s motors off, 1.95 hover, 3.0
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
| 1 m drop on concrete / snow | bounces 9 cm / 3 cm |
| Thrown into a corner, 2 to 40 m/s, random attitude and spin, motors off | total energy never above the start, 5 to 14 % left after 0.6 s |
| Flat onto concrete at 6 / 12 / 25 m/s | one crash event with 8.3 / 16.3 / 32.6 m/s, the speed plus the rebound |
| Turtle flip from the back at 30 to 35 % throttle | upright after 0.3 to 0.5 s, props intact |

A crash is reported once, when the velocity change by contacts within 20 ms is past its peak, about 14 ms after the hit.

Damage scales with the velocity change through one corner within 20 ms, hardness squared, prop speed and `col.toughness`. Hovering props that hit concrete
at 1 m/s get marks, at 6 m/s they break, grass at 3 m/s hardly touches them. Guards protect the props. Health below 0.3 breaks a blade off and leaves a
stub. Full damage also loses a motor when a corner takes more than 11 m/s. The thresholds are judgement, there is no published data.
Water brakes everything and kills the electronics after 0.15 s.

## 9. Calibration against thrust stands

Method: motor data (kv, resistance, no-load current, mass, poles) as published, throttle and terminal voltage of each row as published, air 1.19 kg/m3 and
22 C, winding heated for 8 s. Section and motor constants were fitted together to 1099 rows of T-Motor tables with rpm (25 motor versions) and to propellers with
measured geometry from the UIUC database. Rows of two motors whose loaded rpm lies above kv times voltage (F2004, F2203.5: timing advance of the ESC) only
entered as thrust over rpm. The Koko, F40, 2807, 3115 and F1404 tables did not take part in the fit of the constants.

**Free per propeller: the mean chord.** Makers do not publish it, so it was fitted per propeller, which means the average thrust level of a table is not a
prediction. What is predicted: the shape over throttle, rpm, current, torque, and everything that is not a static test. One propeller has one chord in all
of its tables.

| Propeller | Fitted mean chord | | Propeller | Fitted mean chord |
| --- | --- | --- | --- | --- |
| Gemfan 51433-3, 51466-3 | 8.7 mm | | Gemfan 1219-3 (31 mm) | 3.3 mm |
| HQ 5x4.3x3 | 8.4 mm | | Gemfan 35 mm, 3 blades | 3.5 mm |
| T5143S-3 | 8.1 mm | | Gemfan 2015-2 | 5.7 mm |
| T5146-3 | 9.5 mm | | HQ T51-4 | 4.4 mm |
| T5147-3 | 10.2 mm | | Gemfan D63-3 | 9.3 mm |
| T5150-3 | 9.6 mm | | HQ DT76-3 | 10.4 mm |
| T6143-3 | 10.9 mm | | HQ T90-3 | 14.1 mm |
| Gemfan 3028-3 | 8.8 mm | | HQ 7x4x3 | 19.5 mm |
| HQ T3.5x2x3 | 18.0 mm | | C7.5x4.6x3 | 21.4 mm |
| HQ 10x5x3 | 32.2 mm | | C10.5x5x3 | 27.2 mm |

### Wind tunnel (test `wind_tunnel_sweeps`)

Chord and twist of these five were measured, so nothing is free per propeller. They took part in the common fit. J = V / (n D).

| J | CT meas. | sim | CP meas. | sim |
| ---: | ---: | ---: | ---: | ---: |
| **GWS Direct Drive 5x4.3, 8060 rpm** | | | | |
| 0.00 | 0.149 | 0.150 | 0.074 | 0.085 |
| 0.07 | 0.145 | 0.141 | 0.075 | 0.084 |
| 0.22 | 0.129 | 0.120 | 0.073 | 0.080 |
| 0.36 | 0.101 | 0.095 | 0.065 | 0.073 |
| 0.50 | 0.071 | 0.065 | 0.055 | 0.060 |
| 0.60 | 0.046 | 0.043 | 0.043 | 0.049 |
| 0.68 | 0.028 | 0.026 | 0.034 | 0.038 |
| 0.78 | 0.001 | 0.000 | 0.020 | 0.021 |
| **GWS Direct Drive 4x4, 10064 rpm** | | | | |
| 0.00 | 0.171 | 0.172 | 0.129 | 0.109 |
| 0.07 | 0.169 | 0.164 | 0.127 | 0.108 |
| 0.24 | 0.150 | 0.140 | 0.114 | 0.104 |
| 0.38 | 0.129 | 0.116 | 0.101 | 0.097 |
| 0.56 | 0.094 | 0.081 | 0.083 | 0.080 |
| 0.67 | 0.069 | 0.058 | 0.069 | 0.067 |
| 0.74 | 0.051 | 0.042 | 0.058 | 0.056 |
| 0.91 | 0.005 | 0.000 | 0.031 | 0.025 |
| **GWS Direct Drive 3x3, 15060 rpm** | | | | |
| 0.00 | 0.195 | 0.199 | 0.143 | 0.133 |
| 0.06 | 0.192 | 0.191 | 0.141 | 0.132 |
| 0.23 | 0.170 | 0.163 | 0.126 | 0.126 |
| 0.38 | 0.144 | 0.135 | 0.111 | 0.117 |
| 0.53 | 0.113 | 0.103 | 0.095 | 0.102 |
| 0.62 | 0.092 | 0.082 | 0.084 | 0.090 |
| 0.76 | 0.052 | 0.044 | 0.063 | 0.065 |
| 0.94 | 0.000 | -0.003 | 0.032 | 0.027 |
| **NR640 5 inch 15 deg, 3 blades, 9545 rpm** | | | | |
| 0.00 | 0.122 | 0.120 | 0.061 | 0.064 |
| 0.06 | 0.121 | 0.113 | 0.065 | 0.063 |
| 0.18 | 0.106 | 0.098 | 0.064 | 0.060 |
| 0.30 | 0.091 | 0.079 | 0.060 | 0.055 |
| 0.42 | 0.066 | 0.058 | 0.051 | 0.047 |
| 0.54 | 0.036 | 0.034 | 0.037 | 0.035 |
| 0.60 | 0.022 | 0.021 | 0.029 | 0.028 |
| 0.69 | 0.001 | 0.000 | 0.018 | 0.015 |
| **DA4022 5x3.75, 3 blades, 6034 rpm** | | | | |
| 0.10 | 0.198 | 0.207 | 0.131 | 0.145 |
| 0.19 | 0.183 | 0.188 | 0.124 | 0.140 |
| 0.33 | 0.154 | 0.155 | 0.115 | 0.128 |
| 0.47 | 0.118 | 0.118 | 0.098 | 0.110 |
| 0.57 | 0.088 | 0.090 | 0.082 | 0.095 |
| 0.67 | 0.052 | 0.059 | 0.060 | 0.075 |
| 0.81 | 0.004 | 0.013 | 0.026 | 0.041 |

RMS error CT 0.0070, CP 0.0089. The advance ratio of zero thrust is met within 0.03.

### Thrust stands (test `thrust_stands`)

| Throttle | V | rpm meas. | sim | err | A meas. | sim | err | g meas. | sim | err |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **Skystars Koko 2207 1950 kv, Gemfan 51433-3, 6S** | | | | | | | | | | |
| 50 % | 23.5 | 18301 | 19585 | +7.0 % | 7.0 | 7.5 | +7.2 % | 497 | 614 | +23.6 % |
| 60 % | 23.5 | 20592 | 22765 | +10.6 % | 10.7 | 11.9 | +11.3 % | 696 | 848 | +21.8 % |
| 70 % | 23.4 | 24050 | 25594 | +6.4 % | 16.4 | 17.4 | +6.3 % | 964 | 1091 | +13.2 % |
| 80 % | 23.3 | 26781 | 28149 | +5.1 % | 23.7 | 24.2 | +2.0 % | 1236 | 1341 | +8.5 % |
| 90 % | 23.2 | 29185 | 30435 | +4.3 % | 32.2 | 32.1 | -0.4 % | 1465 | 1591 | +8.6 % |
| 100 % | 23.1 | 30474 | 32598 | +7.0 % | 37.9 | 41.8 | +10.4 % | 1605 | 1852 | +15.4 % |
| **T-Motor F40 Pro IV 1950 kv, T5146-3, 6S** | | | | | | | | | | |
| 50 % | 24.1 | 18862 | 18989 | +0.7 % | 7.5 | 8.6 | +15.6 % | 642 | 654 | +1.9 % |
| 60 % | 24.1 | 21604 | 21814 | +1.0 % | 11.7 | 13.3 | +13.9 % | 866 | 879 | +1.5 % |
| 70 % | 24.0 | 24296 | 24311 | +0.1 % | 17.3 | 19.0 | +9.9 % | 1101 | 1108 | +0.7 % |
| 80 % | 23.9 | 26221 | 26519 | +1.1 % | 23.0 | 25.8 | +12.3 % | 1285 | 1337 | +4.0 % |
| 90 % | 23.8 | 27950 | 28434 | +1.7 % | 29.3 | 33.5 | +14.3 % | 1476 | 1555 | +5.3 % |
| 100 % | 23.6 | 31359 | 30139 | -3.9 % | 40.5 | 42.5 | +5.0 % | 1768 | 1765 | -0.1 % |
| **T-Motor F40 Pro IV 2400 kv, T5146-3, 4S** | | | | | | | | | | |
| 50 % | 16.1 | 17057 | 16119 | -5.5 % | 8.4 | 7.7 | -8.5 % | 512 | 462 | -9.7 % |
| 60 % | 16.0 | 19485 | 18625 | -4.4 % | 12.8 | 11.9 | -6.6 % | 664 | 628 | -5.5 % |
| 70 % | 15.9 | 21792 | 20895 | -4.1 % | 18.2 | 17.2 | -5.5 % | 853 | 802 | -6.0 % |
| 80 % | 15.8 | 23702 | 22925 | -3.3 % | 24.7 | 23.5 | -4.9 % | 1031 | 977 | -5.2 % |
| 90 % | 15.7 | 25239 | 24756 | -1.9 % | 30.7 | 30.9 | +0.7 % | 1158 | 1153 | -0.5 % |
| 100 % | 15.6 | 27649 | 26420 | -4.4 % | 41.4 | 39.6 | -4.3 % | 1424 | 1326 | -6.9 % |
| **T-Motor 2807 1250 kv, C7.5x4.6x3, 6S** | | | | | | | | | | |
| 30 % | 22.2 | 6628 | 7083 | +6.9 % | 2.6 | 2.9 | +10.7 % | 353 | 397 | +12.4 % |
| 50 % | 22.1 | 10340 | 10763 | +4.1 % | 9.7 | 10.2 | +5.3 % | 887 | 963 | +8.6 % |
| 70 % | 21.9 | 13186 | 13668 | +3.7 % | 21.0 | 22.7 | +8.1 % | 1463 | 1589 | +8.6 % |
| 80 % | 21.8 | 14333 | 14858 | +3.7 % | 28.2 | 30.6 | +8.5 % | 1739 | 1892 | +8.8 % |
| 100 % | 21.5 | 15966 | 16870 | +5.7 % | 44.3 | 50.5 | +13.8 % | 2178 | 2465 | +13.2 % |
| **Hobbywing 2807 1300 kv, HQ 7x4x3, 6S** | | | | | | | | | | |
| 40 % | 24.0 | 10608 | 10679 | +0.7 % | 6.4 | 5.5 | -14.7 % | 648 | 649 | +0.2 % |
| 50 % | 24.0 | 12747 | 12880 | +1.0 % | 10.7 | 9.6 | -10.1 % | 966 | 966 | -0.0 % |
| 60 % | 24.0 | 14736 | 14891 | +1.0 % | 16.6 | 15.2 | -8.4 % | 1326 | 1310 | -1.2 % |
| 70 % | 24.0 | 16623 | 16718 | +0.6 % | 24.6 | 22.3 | -9.4 % | 1732 | 1670 | -3.6 % |
| 80 % | 24.0 | 18358 | 18371 | +0.1 % | 34.4 | 30.8 | -10.4 % | 2162 | 2035 | -5.9 % |
| 90 % | 24.0 | 19775 | 19856 | +0.4 % | 46.1 | 40.8 | -11.5 % | 2560 | 2395 | -6.5 % |
| 100 % | 24.0 | 20611 | 21269 | +3.2 % | 56.7 | 53.0 | -6.6 % | 2818 | 2766 | -1.8 % |
| **T-Motor 3115 900 kv, C10.5x5x3, 6S** | | | | | | | | | | |
| 30 % | 22.2 | 5048 | 5169 | +2.4 % | 3.7 | 3.9 | +6.4 % | 593 | 615 | +3.7 % |
| 50 % | 22.0 | 7815 | 7890 | +1.0 % | 13.7 | 14.0 | +2.2 % | 1475 | 1502 | +1.8 % |
| 70 % | 21.7 | 9957 | 10054 | +1.0 % | 30.5 | 31.4 | +3.1 % | 2427 | 2487 | +2.5 % |
| 80 % | 21.5 | 10778 | 10955 | +1.6 % | 41.2 | 42.7 | +3.7 % | 2853 | 2970 | +4.1 % |
| 100 % | 21.1 | 11873 | 12494 | +5.2 % | 64.4 | 71.2 | +10.5 % | 3496 | 3898 | +11.5 % |
| **Hobbywing 3115 900 kv, HQ 10x5x3, 6S** | | | | | | | | | | |
| 40 % | 24.0 | 6999 | 7059 | +0.9 % | 7.5 | 8.9 | +19.0 % | 1089 | 1172 | +7.6 % |
| 50 % | 24.0 | 8663 | 8436 | -2.6 % | 14.2 | 15.7 | +10.6 % | 1728 | 1696 | -1.8 % |
| 60 % | 24.0 | 10072 | 9673 | -4.0 % | 23.0 | 24.7 | +7.3 % | 2403 | 2250 | -6.4 % |
| 70 % | 24.0 | 11403 | 10783 | -5.4 % | 34.4 | 35.9 | +4.2 % | 3152 | 2812 | -10.8 % |
| 80 % | 24.0 | 12713 | 11775 | -7.4 % | 49.9 | 49.2 | -1.4 % | 4006 | 3369 | -15.9 % |
| 90 % | 24.0 | 13779 | 12657 | -8.1 % | 69.8 | 64.5 | -7.5 % | 4831 | 3906 | -19.1 % |
| 100 % | 24.0 | 14171 | 13488 | -4.8 % | 80.9 | 83.1 | +2.7 % | 5177 | 4451 | -14.0 % |
| **T-Motor F1404 2900 kv, Gemfan 3028-3, 4S** | | | | | | | | | | |
| 50 % | 16.8 | 18626 | 19237 | +3.3 % | 1.5 | 1.6 | +4.5 % | 101 | 106 | +5.0 % |
| 60 % | 16.8 | 21386 | 22149 | +3.6 % | 2.2 | 2.4 | +9.9 % | 134 | 142 | +6.2 % |
| 70 % | 16.8 | 24257 | 24804 | +2.3 % | 3.0 | 3.4 | +12.9 % | 171 | 180 | +5.6 % |
| 80 % | 16.8 | 26608 | 27198 | +2.2 % | 3.9 | 4.6 | +16.6 % | 209 | 219 | +4.9 % |
| 90 % | 16.8 | 29113 | 29382 | +0.9 % | 5.1 | 6.0 | +16.9 % | 253 | 258 | +2.0 % |
| 100 % | 16.7 | 31327 | 31485 | +0.5 % | 6.4 | 7.6 | +19.5 % | 295 | 299 | +1.3 % |
| **T-Motor F1404 2900 kv, HQ T3.5x2x3, 4S** | | | | | | | | | | |
| 50 % | 16.8 | 16954 | 17608 | +3.9 % | 2.0 | 2.1 | +7.0 % | 137 | 146 | +6.5 % |
| 70 % | 16.8 | 21611 | 22089 | +2.2 % | 4.1 | 4.5 | +9.6 % | 226 | 237 | +4.9 % |
| 100 % | 16.7 | 26739 | 27095 | +1.3 % | 8.5 | 9.7 | +14.7 % | 350 | 366 | +4.5 % |
| **T-Motor V2207 V2 1950 kv, T5143S-3, 6S** | | | | | | | | | | |
| 50 % | 23.6 | 20048 | 19835 | -1.1 % | 9.4 | 7.6 | -19.2 % | 624 | 594 | -4.8 % |
| 60 % | 23.4 | 23163 | 22965 | -0.9 % | 14.7 | 11.8 | -19.9 % | 860 | 813 | -5.5 % |
| 70 % | 23.2 | 26217 | 25762 | -1.7 % | 20.5 | 17.0 | -16.9 % | 1067 | 1042 | -2.3 % |
| 80 % | 22.9 | 28416 | 28225 | -0.7 % | 27.1 | 23.3 | -14.3 % | 1267 | 1271 | +0.3 % |
| 90 % | 22.5 | 30741 | 30315 | -1.4 % | 34.3 | 30.3 | -11.7 % | 1462 | 1487 | +1.7 % |
| 100 % | 22.1 | 32509 | 32244 | -0.8 % | 42.3 | 38.6 | -8.7 % | 1651 | 1704 | +3.2 % |
| **T-Motor V2207 V2 1950 kv, T5146-3, 6S** | | | | | | | | | | |
| 50 % | 23.6 | 19750 | 19351 | -2.0 % | 9.5 | 8.9 | -6.4 % | 749 | 681 | -9.1 % |
| 60 % | 23.4 | 22554 | 22225 | -1.5 % | 15.4 | 13.8 | -10.8 % | 1012 | 915 | -9.6 % |
| 70 % | 23.1 | 25248 | 24787 | -1.8 % | 21.6 | 19.8 | -8.7 % | 1246 | 1156 | -7.3 % |
| 80 % | 22.8 | 27370 | 26995 | -1.4 % | 28.5 | 26.8 | -6.2 % | 1453 | 1389 | -4.4 % |
| 90 % | 22.4 | 29274 | 28841 | -1.5 % | 36.1 | 34.6 | -4.3 % | 1611 | 1604 | -0.4 % |
| 100 % | 21.9 | 30751 | 30529 | -0.7 % | 44.1 | 43.8 | -0.7 % | 1799 | 1816 | +0.9 % |
| **T-Motor V2207 V2 1950 kv, T5147-3, 6S** | | | | | | | | | | |
| 50 % | 23.6 | 19339 | 19095 | -1.3 % | 10.2 | 9.5 | -7.2 % | 798 | 714 | -10.5 % |
| 60 % | 23.4 | 22449 | 21899 | -2.4 % | 16.3 | 14.6 | -10.6 % | 1061 | 956 | -9.9 % |
| 70 % | 23.1 | 25020 | 24349 | -2.7 % | 23.0 | 20.9 | -9.1 % | 1314 | 1199 | -8.8 % |
| 80 % | 22.8 | 26835 | 26495 | -1.3 % | 29.8 | 28.3 | -5.1 % | 1522 | 1437 | -5.6 % |
| 90 % | 22.3 | 28653 | 28227 | -1.5 % | 38.0 | 36.4 | -4.4 % | 1724 | 1648 | -4.4 % |
| 100 % | 21.9 | 30076 | 29819 | -0.9 % | 45.9 | 45.9 | +0.1 % | 1879 | 1857 | -1.2 % |
| **T-Motor V2207 V2 1950 kv, T5150-3, 6S** | | | | | | | | | | |
| 50 % | 23.6 | 19504 | 19075 | -2.2 % | 9.7 | 9.6 | -0.7 % | 750 | 710 | -5.4 % |
| 60 % | 23.4 | 22496 | 21877 | -2.7 % | 15.9 | 14.8 | -6.8 % | 1019 | 949 | -6.8 % |
| 70 % | 23.1 | 25013 | 24325 | -2.8 % | 22.2 | 21.2 | -4.8 % | 1260 | 1191 | -5.5 % |
| 80 % | 22.8 | 26950 | 26429 | -1.9 % | 29.3 | 28.6 | -2.3 % | 1483 | 1423 | -4.0 % |
| 90 % | 22.3 | 28771 | 28149 | -2.2 % | 37.3 | 36.7 | -1.7 % | 1684 | 1631 | -3.1 % |
| 100 % | 21.9 | 29890 | 29720 | -0.6 % | 45.3 | 46.3 | +2.3 % | 1852 | 1836 | -0.9 % |
| **T-Motor V2207 V2 1750 kv, T5147-3, 6S** | | | | | | | | | | |
| 50 % | 23.7 | 18107 | 17679 | -2.4 % | 6.8 | 7.4 | +9.0 % | 620 | 606 | -2.2 % |
| 60 % | 23.6 | 20886 | 20428 | -2.2 % | 11.4 | 11.4 | +0.7 % | 844 | 824 | -2.4 % |
| 70 % | 23.3 | 23589 | 22854 | -3.1 % | 17.0 | 16.5 | -3.4 % | 1087 | 1047 | -3.7 % |
| 80 % | 23.0 | 25759 | 25019 | -2.9 % | 23.3 | 22.4 | -4.0 % | 1314 | 1271 | -3.3 % |
| 90 % | 22.7 | 27458 | 26904 | -2.0 % | 29.8 | 29.2 | -1.9 % | 1515 | 1486 | -1.9 % |
| 100 % | 22.3 | 29021 | 28617 | -1.4 % | 36.6 | 37.2 | +1.4 % | 1681 | 1698 | +1.0 % |
| **T-Motor V2207 V2 2550 kv, T5143S-3, 4S** | | | | | | | | | | |
| 50 % | 15.7 | 17120 | 16909 | -1.2 % | 8.0 | 7.3 | -8.8 % | 435 | 423 | -2.7 % |
| 60 % | 15.6 | 19542 | 19496 | -0.2 % | 12.0 | 11.2 | -6.6 % | 582 | 573 | -1.7 % |
| 70 % | 15.4 | 21918 | 21807 | -0.5 % | 17.1 | 16.1 | -6.0 % | 752 | 728 | -3.2 % |
| 80 % | 15.2 | 23983 | 23854 | -0.5 % | 22.8 | 21.7 | -4.7 % | 892 | 882 | -1.0 % |
| 90 % | 14.9 | 25303 | 25600 | +1.2 % | 27.8 | 28.0 | +0.9 % | 1007 | 1028 | +2.1 % |
| 100 % | 14.5 | 26774 | 27194 | +1.6 % | 34.2 | 35.4 | +3.6 % | 1195 | 1172 | -1.9 % |
| **T-Motor F90 2806.5 1300 kv, HQ 7x4x3, 6S** | | | | | | | | | | |
| 50 % | 24.1 | 12801 | 12437 | -2.8 % | 8.8 | 9.0 | +1.5 % | 948 | 897 | -5.4 % |
| 60 % | 24.0 | 14807 | 14251 | -3.8 % | 14.3 | 13.9 | -2.4 % | 1290 | 1195 | -7.4 % |
| 70 % | 23.9 | 16402 | 15857 | -3.3 % | 20.6 | 20.0 | -3.0 % | 1586 | 1495 | -5.7 % |
| 80 % | 23.8 | 17739 | 17273 | -2.6 % | 27.7 | 27.1 | -2.1 % | 1865 | 1788 | -4.1 % |
| 90 % | 23.6 | 18865 | 18501 | -1.9 % | 36.7 | 35.2 | -4.2 % | 2210 | 2065 | -6.6 % |
| 100 % | 23.5 | 19617 | 19643 | +0.1 % | 45.1 | 44.7 | -1.0 % | 2361 | 2341 | -0.8 % |
| **T-Motor F90 2806.5 1500 kv, T6143-3, 6S** | | | | | | | | | | |
| 50 % | 23.9 | 15518 | 15230 | -1.9 % | 7.0 | 7.3 | +4.1 % | 687 | 679 | -1.1 % |
| 60 % | 23.8 | 17812 | 17664 | -0.8 % | 10.9 | 11.4 | +4.0 % | 930 | 933 | +0.3 % |
| 70 % | 23.7 | 19986 | 19881 | -0.5 % | 15.8 | 16.5 | +4.5 % | 1185 | 1203 | +1.5 % |
| 80 % | 23.6 | 21879 | 21894 | +0.1 % | 21.6 | 22.8 | +5.3 % | 1452 | 1480 | +2.0 % |
| 90 % | 23.5 | 23664 | 23703 | +0.2 % | 28.2 | 30.0 | +6.2 % | 1708 | 1757 | +2.9 % |
| 100 % | 23.3 | 25185 | 25435 | +1.0 % | 35.7 | 38.8 | +8.6 % | 1961 | 2048 | +4.5 % |
| **T-Motor M1002 22000 kv, Gemfan 2015-2, 1S** | | | | | | | | | | |
| 20 % | 3.7 | 11385 | 10459 | -8.1 % | 0.8 | 0.9 | +8.5 % | 4 | 3 | -5.5 % |
| 40 % | 3.7 | 18951 | 18964 | +0.1 % | 2.1 | 1.9 | -9.1 % | 11 | 12 | +3.6 % |
| 60 % | 3.7 | 24036 | 25352 | +5.5 % | 3.4 | 3.2 | -6.9 % | 19 | 21 | +9.1 % |
| 80 % | 3.6 | 27827 | 29980 | +7.7 % | 4.5 | 4.5 | +0.4 % | 26 | 30 | +12.0 % |
| 100 % | 3.6 | 31746 | 34283 | +8.0 % | 6.2 | 6.3 | +0.8 % | 34 | 39 | +13.2 % |

Over the 104 rows:

| | RMS error | Mean error | Worst | Goal | Rows inside the goal |
| --- | --- | --- | --- | --- | --- |
| rpm | 3.4 % | 2.6 % | 10.6 % | 8 % | 101 of 104 |
| Current | 8.7 % | 7.2 % | 19.9 % | 15 % | 96 of 104 |
| Thrust | 7.2 % | 5.6 % | 23.6 % | 8 % | 79 of 104 |

The first line of this table is the honest one for a motor the model has never seen. RMS / worst:

| | Rows | rpm | Current | Thrust |
| --- | --- | --- | --- | --- |
| Tables that no constant was fitted to: Koko, F40, 2807, 3115, F1404 | 51 | 4.1 / 10.6 % | 9.9 / 19.5 % | 8.8 / 23.6 % |
| Tables that took part in the fit: V2207 V2, F90, M1002 | 53 | 2.7 / 8.1 % | 7.4 / 19.9 % | 5.4 / 13.2 % |

### Thrust and torque over rpm (test `thrust_and_torque_over_rpm`)

Short bursts of Miniquadtestbench, and maker tables without voltage. The Cine rows carry the shaft torque.

| rpm | g meas. | sim | err | N m meas. | sim | err |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **Five33 2207, HQ 5x4.3x3** | | | | | | |
| 12733 | 251 | 229 | -8.9 % | - | - | - |
| 21541 | 720 | 695 | -3.5 % | - | - | - |
| 29822 | 1352 | 1403 | +3.8 % | - | - | - |
| 36535 | 1960 | 2202 | +12.4 % | - | - | - |
| **iFlight XING 2306, HQ 5x4.3x3** | | | | | | |
| 10558 | 159 | 155 | -2.6 % | - | - | - |
| 17808 | 476 | 463 | -2.7 % | - | - | - |
| 24771 | 920 | 938 | +1.9 % | - | - | - |
| 30225 | 1379 | 1445 | +4.8 % | - | - | - |
| **T-Motor F90, Gemfan 51466-3** | | | | | | |
| 17140 | 511 | 494 | -3.4 % | - | - | - |
| 22321 | 889 | 865 | -2.7 % | - | - | - |
| 26896 | 1326 | 1293 | -2.5 % | - | - | - |
| 32422 | 1858 | 1947 | +4.8 % | - | - | - |
| 34173 | 2075 | 2190 | +5.5 % | - | - | - |
| **T-Motor M0803, Gemfan 1219-3 (31 mm)** | | | | | | |
| 36954 | 12 | 14 | +17.4 % | - | - | - |
| 40138 | 16 | 17 | +2.1 % | - | - | - |
| 42863 | 21 | 19 | -7.8 % | - | - | - |
| 50337 | 28 | 26 | -7.4 % | - | - | - |
| 54506 | 33 | 31 | -6.1 % | - | - | - |
| **T-Motor M0803, Gemfan 35 mm 3 blade** | | | | | | |
| 33302 | 18 | 17 | -6.3 % | - | - | - |
| 40928 | 26 | 25 | -0.3 % | - | - | - |
| 47981 | 35 | 35 | +1.4 % | - | - | - |
| 52615 | 40 | 42 | +6.9 % | - | - | - |
| **T-Motor Cine 20, HQ T51-4** | | | | | | |
| 46011 | 153 | 155 | +1.5 % | 0.011 | 0.0100 | -9.5 % |
| 51632 | 192 | 197 | +2.8 % | 0.014 | 0.0126 | -10.3 % |
| 56694 | 231 | 240 | +4.0 % | 0.016 | 0.0152 | -5.1 % |
| 59523 | 275 | 266 | -3.2 % | 0.019 | 0.0168 | -11.8 % |
| **T-Motor Cine 25, Gemfan D63-3** | | | | | | |
| 27516 | 151 | 151 | +0.2 % | 0.013 | 0.0121 | -7.2 % |
| 31360 | 196 | 199 | +1.4 % | 0.017 | 0.0156 | -8.0 % |
| 38434 | 288 | 305 | +5.8 % | 0.025 | 0.0235 | -6.1 % |
| 42061 | 349 | 368 | +5.5 % | 0.030 | 0.0281 | -6.2 % |
| **T-Motor Cine 30, HQ DT76-3** | | | | | | |
| 28074 | 280 | 279 | -0.4 % | 0.030 | 0.0231 | -23.0 % |
| 32423 | 380 | 378 | -0.5 % | 0.040 | 0.0309 | -22.8 % |
| 39206 | 565 | 565 | +0.1 % | 0.060 | 0.0453 | -24.4 % |
| 44086 | 722 | 726 | +0.5 % | 0.070 | 0.0576 | -17.7 % |
| **T-Motor Cine 35, HQ T90-3** | | | | | | |
| 21895 | 320 | 314 | -1.9 % | 0.030 | 0.0288 | -4.0 % |
| 28802 | 554 | 560 | +1.1 % | 0.060 | 0.0502 | -16.4 % |
| 33848 | 763 | 787 | +3.1 % | 0.080 | 0.0697 | -12.8 % |
| 36002 | 868 | 896 | +3.2 % | 0.090 | 0.0791 | -12.1 % |

### 1S whoop motors (test `whoop_thrust_per_amp`)

The maker lists current and thrust at 3.7 V but no rpm. The chord comes from the M0803 table above, which has rpm, so here nothing is fitted.

| A meas. | g meas. | A sim | g sim | g/A err | rpm sim |
| ---: | ---: | ---: | ---: | ---: | ---: |
| **EX0802 25000 kv, Gemfan 1219-3 (31 mm)** | | | | | |
| 1.03 | 8.4 | 1.03 | 11.3 | +34.8 % | 32663 |
| 1.86 | 14.0 | 1.86 | 17.9 | +27.7 % | 40988 |
| 3.05 | 21.4 | 3.05 | 25.0 | +17.0 % | 48427 |
| 3.97 | 26.6 | 3.97 | 29.5 | +10.9 % | 52531 |
| 4.41 | 27.8 | 4.33 | 31.1 | +13.8 % | 53875 |
| **EX0802 22000 kv, Gemfan 1219-3 (31 mm)** | | | | | |
| 1.06 | 8.8 | 1.06 | 11.0 | +25.1 % | 32213 |
| 1.94 | 14.8 | 1.94 | 18.0 | +21.5 % | 41117 |
| 3.05 | 21.7 | 3.05 | 24.8 | +14.4 % | 48229 |
| 3.68 | 24.9 | 3.35 | 26.4 | +16.4 % | 49716 |
| **EX0802 22000 kv, 40 mm 4 blade (1636-4)** | | | | | |
| 1.00 | 9.5 | 1.00 | 12.4 | +30.1 % | 15987 |
| 1.94 | 16.5 | 1.94 | 19.1 | +15.6 % | 19859 |
| 3.00 | 23.1 | 3.00 | 24.5 | +6.2 % | 22513 |
| 4.04 | 28.9 | 4.04 | 28.7 | -0.7 % | 24335 |
| 4.97 | 32.8 | 4.97 | 31.7 | -3.2 % | 25589 |

### Misses

- **Koko at 50 to 70 %: thrust 13 to 24 % high, rpm 6 to 11 % high.** The table's thrust per rpm squared rises by 16 % from its first to its last row;
  that of the V2207 V2 with the same size of propeller is flat.
- **HQ 10x5x3 from 70 % on: thrust 11 to 19 % low.** Its thrust per rpm squared rises by 16 %, that of the similar C10.5x5x3 only by 7 %. Blades of this size
  probably bend in a way the static untwist does not describe.
- **V2207 V2 with T5143S at 50 to 70 %: current 17 to 20 % low** at the right rpm and thrust. The same motor with three other propellers is within 11 %.
- **DT76-3: torque 18 to 24 % low.** A ducted fan blade with square tips that spins without its duct on the stand; the tip loss of the model has a round tip.
- **Whoop motors at a quarter of the current: 25 to 35 % too much thrust per ampere**, at full throttle -3 to +16 %. The tables of two makers contradict each
  other in this range: T-Motor's M1002 wants less loss than the model, the EX0802 more.

## 10. The whole craft against published numbers

Reference: 5 inch, 680 g, 6S 1300 mAh, 1950 kv, 51433 with 9.1 mm chord, no action camera (the schema defaults).

| | Simulated | Published |
| --- | --- | --- |
| Top speed, level | 199 km/h (trim), 195 km/h flown with a sagging pack | typical 6S 5 inch 150, fast ones above 200; GEPRC Vapor D5 165; one log 187 |
| Same with 1.3 / 1.6 times the drag area (action camera) | 185 / 174 km/h | no source; the project goal for a freestyle 5 inch is 150 to 180 |
| 0 to 100 km/h, from hover | 0.53 s | |
| Vertical climb | 173 km/h | |
| Hover throttle (duty) | 25 % | GEPRC Vapor D5 19 % (stick position, other weight) |
| Hover current, avionics included | 6.0 A at mid charge, 5.6 A on a full pack, 141 W | |
| Hover time to 80 % used | 10 min | |
| Power in level flight against hover | 0.89 at 9 m/s, 1.0 at 15, 1.34 at 20, 2.1 at 25, 3.3 at 30, 5.1 at 35 m/s | |
| Full throttle current | 166 A | 4 x 38 to 46 A on thrust stands |
| Rotor spin up, 63 % / 90 % of hover to full | 33 / 67 ms | 33 ms for a 5 inch, 0.75 kg craft (NeuroBEM) |
| Small step of 10 % duty, up / down, 63 % | 25 / 26 ms | |
| Stop from hover after disarming | 4500 rpm after 0.4 s, still after 1.6 s | |
| Free fall, props off, flat / nose down | 21 / 22 m/s, props windmill at 10 400 rpm | none found; 28 m/s from the frame area alone, the windmilling props add the rest |
| Peak angular acceleration roll / pitch / yaw | 51 000 / 46 000 / 12 400 deg/s2 | |
| Thrust to weight, disk loading | 10.4, 127 N/m2 | |

### The craft of the garage

Presets as the game builds them (`src/drone/presets.ts`), through the same solver. T/W on the sagging pack. The parts live in
another place and change without this file: this is a snapshot of 25 December 2026, the test suite does not check it.

| Preset | Weight | T/W | Hover duty, current | Top speed | Max current | Spin up 63 % | Roll acceleration | Falls flat at |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| whoop-65, 1S | 27 g | 4.7 | 35 %, 3.2 A | 80 km/h | 20 A | 25 ms | 105 000 deg/s2 | 11 m/s |
| whoop-75, 2S | 44 g | 5.8 | 25 %, 2.2 A | 95 km/h | 29 A | 25 ms | 110 000 | 12 m/s |
| toothpick-3, 4S | 131 g | 9.7 | 24 %, 1.9 A | 141 km/h | 42 A | 26 ms | 165 000 | 15 m/s |
| cinewhoop-3, 6S | 427 g | 6.6 | 30 %, 4.6 A | 136 km/h | 74 A | 23 ms | 65 000 | 18 m/s |
| vanta-5-freestyle, 6S | 626 g | 10.7 | 26 %, 6.0 A | 184 km/h | 146 A | 30 ms | 94 000 | 19 m/s |
| race-5, 6S | 487 g | 15.5 | 21 %, 4.8 A | 234 km/h | 191 A | 25 ms | 144 000 | 21 m/s |
| longrange-7, 6S Li-ion | 1198 g | 6.0 | 31 %, 9.2 A | 139 km/h | 134 A | 42 ms | 51 000 | 17 m/s |
| lifter-10, 6S | 2044 g | 8.7 | 27 %, 12.7 A | 150 km/h | 328 A | 49 ms | 34 000 | 15 m/s |

Single arms at full throttle against the closest stand table. The propellers are not the same, so this checks the level, not the model:

| Arm | Simulated | Stand |
| --- | --- | --- |
| vanta-5-freestyle, 5.1x3.6 at 22.1 V | 1668 g, 35.1 A, 32 500 rpm | 1651 g, 42.3 A, 32 500 rpm (V2207 V2 1950 kv, T5143S) |
| cinewhoop-3, 5 blade 76 mm in its duct at 23.4 V | 761 g, 39 200 rpm | 722 g, 44 100 rpm (Cine 30, DT76-3 without duct) |
| whoop-65, 31 mm at 3.7 V | 31.6 g, 4.5 A | 27.8 g, 4.4 A (EX0802 25000 kv, 1219-3) |

Steady cruise lasts longer than any pilot reports because nobody flies steadily: 4 to 6 minutes of a 5 inch correspond to 10 to 16 A on average, 2 to 3 minutes
of hard flying to 21 to 31 A, which is 13 to 19 % of the full throttle current of the reference. The top speed of ducted craft hangs on the drag area of ducts
and canopy. No measurement of that was found, so it is an estimate of the parts catalogue.

## 11. Closed loop with Betaflight

`tests/closed_loop.rs` flies the reference craft with the real flight controller (`am-fc`, default tune, 250 Hz link). All rates are the true ones of the body.

| Manoeuvre | Result |
| --- | --- |
| Hover, 8 s | body shake 0.03 deg/s, gyro noise 1.1 deg/s, motors within 0.4 % of each other, 5.6 A |
| Roll, full stick at 670 deg/s | 90 % after 46 ms, 20 deg/s over the setpoint, 30 deg/s of bounce back, one turn ends 1 deg off |
| Flip | 90 % after 49 ms, 23 deg/s over the setpoint, 32 deg/s of bounce back |
| Punch from hover | 9.6 g, 100 km/h straight up after 0.44 s, worst rate error 0.2 deg/s |
| Full throttle dash | 100 km/h after 0.53 s, 195 km/h at 77 deg nose down, 117 A |
| Into a wall at 23 m/s | reported as a 25 m/s crash, front props gone, disarmed, at rest without creeping |
| 60 s of random sticks into floor and wall, also with full damage in a 12 m/s storm | never above 36 m/s, everything finite, lies still at the end |

Propwash, rate error of roll and pitch between 10 and 60 Hz, mean of 8 seeds, in deg/s. The bad tune has half of the D gain and all low passes at half of
their frequency:

| | Default tune, RMS / peak | Bad tune, RMS / peak | `opt.propwash` 0, default / bad |
| --- | --- | --- | --- |
| Split-S, pull-out and catch | 4.7 / 15.5 | 8.0 / 25.0 | 1.5 / 2.9 RMS |
| Fall straight back into the own wake, 2.3 s, catch | 7.0 / 21.5 | 12.6 / 36.2 | 0.1 / 0.1 RMS |

The amplitude at the single rotor is backed by data (section 4). For the whole craft no published log with a known tune was found, only pilots' reports of a
visible 20 to 60 Hz wobble. Smaller craft shake more because their inertia falls faster than their
thrust. A climb, 1.8 s of fall and a catch with each preset's own tune, all frequencies, one seed: 6 deg/s RMS for `vanta-5-freestyle`, 10 for `whoop-65`
and `cinewhoop-3`, 16 for `whoop-75`, 21 for `toothpick-3`.

## 12. Known limits

- The propeller is a rigid blade with first harmonic flapping. No blade torsion beyond a static untwist, no flutter, no noise model.
- Peak propeller efficiency in forward flight is 0.54 for a 5x4.3, tunnels measured 0.62 to 0.65, so fast cruise costs a little too much.
- One chord distribution and one section shape for all props. Real props differ, which is part of the scatter in section 9.
- The Reynolds number correction is fitted to props between about 25 000 and 250 000. Whoop props run at 10 000 to 20 000, where thrust per ampere is
  up to a third too high at part throttle.
- The descent part of the inflow curve is taken from small fixed pitch rotors in vertical descent. Steep descent with forward speed is an interpolation.
- Wakes are one merged column per craft, not four, and do not know walls. They do not push other objects.
- Ground effect uses one ray per rotor: a craft half over an edge sees each rotor either in or out.
- The motor has no current ripple, demagnetisation or desync. The ESC does not ramp the duty, so the current spike of a punch is an upper bound. Shorted phases after a crash are not modelled.
- The frame does not flex; its resonance only shows up on the gyro.
- Contacts use spheres: a thin branch between two of them is only felt when it reaches one.
- The battery has no cell mismatch and no ageing.

## 13. Data for parts and tuning

`prop.chord` decides thrust and current almost linearly. The fitted values above are mean chords by the definition in section 3. A photo or a calliper usually
gives the widest point: divide by 1.19. `prop.ct_scale` and `prop.cq_scale` are 1 for all calibration tables of this file.

The parts catalogue (`src/drone/parts/props.ts`) therefore keeps two widths: `chord_mm` is the widest point for the 3D model and the data sheet, `aero.chord_mm`
the fitted mean chord that goes into `prop.chord`. Both scales are 1, except that propellers below 1.6 inch get a `cq_scale` of 1.12 for the thrust per ampere of
the whoop tables in section 9. A new propeller takes its chord from the table there, from the row closest in size, blade count and tip shape.

Events carry these values in `aux`: contact = approach speed in m/s, scrape = sliding speed in m/s (its impulse field is the normal force in N),
prop strike, prop break and motor burn = motor index, crash = velocity change in m/s, water = speed at entry.

## References

- J. Brandt, M. Selig: UIUC Propeller Data Site, https://m-selig.ae.illinois.edu/props/propDB.html
- R. Deters, O. Dantsker, S. Kleinke, N. Norman, M. Selig: Static Performance Results of Propellers Used on Nano, Micro, and Mini Quadrotors, AIAA 2018-4122
- J. Pereira: Hover and wind-tunnel testing of shrouded rotors for improved micro air vehicle design, University of Maryland, 2008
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
- T-Motor V2207 V2, F90, M1002, M0803, Cine 20, 25, 30 and 35: product pages of https://ligpower.com, rows with rpm
- T-Motor 2807 1250 kv: https://uav-en.tmotor.com/2026/Motor_0126/1333.html
- T-Motor 3115 900 kv: https://uav-en.tmotor.com/2026/Motor_0126/1338.html
- Hobbywing 2807 1300 kv and 3115 900 kv: data sheets of the maker, 24 V tables
- Happymodel EX0802 25000 / 22000 kv: maker's table at 3.7 V; winding resistance from the RCInPower EVO 0802 page of hobbyrc.co.uk
- Miniquadtestbench: Five33 2207, iFlight XING 2306, https://www.miniquadtestbench.com
- Speeds: https://www.unmannedtechshop.co.uk, https://oscarliang.com (GEPRC Vapor D5 review), a build log on rotorbuilds.com
