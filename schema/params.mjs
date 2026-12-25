// Single source of truth for the flat parameter / state / input blocks shared between Rust and TypeScript.
// `npm run gen` turns this into sim/crates/am-core/src/gen.rs and src/sim/gen.ts.
// Entry: [key, default, min, max, step, unit, description]
// Group prefix decides where a value lives: fc.* rates.* rx.* are "what you would type in the Configurator",
// veh.* motor.* esc.* prop.* batt.* aero.* imu.* col.* come from the parts of a DroneConfig,
// env.* and opt.* come from the map and from the gameplay settings.

export const PARAMS = [
  // ───────────────────────── Betaflight PID profile (names follow the CLI where possible)
  ['fc.p_roll', 45, 0, 250, 1, '', 'Roll P gain'],
  ['fc.i_roll', 80, 0, 250, 1, '', 'Roll I gain'],
  ['fc.d_roll', 30, 0, 250, 1, '', 'Roll D gain (base)'],
  ['fc.f_roll', 120, 0, 1000, 1, '', 'Roll feedforward gain'],
  ['fc.p_pitch', 47, 0, 250, 1, '', 'Pitch P gain'],
  ['fc.i_pitch', 84, 0, 250, 1, '', 'Pitch I gain'],
  ['fc.d_pitch', 34, 0, 250, 1, '', 'Pitch D gain (base)'],
  ['fc.f_pitch', 125, 0, 1000, 1, '', 'Pitch feedforward gain'],
  ['fc.p_yaw', 45, 0, 250, 1, '', 'Yaw P gain'],
  ['fc.i_yaw', 80, 0, 250, 1, '', 'Yaw I gain'],
  ['fc.d_yaw', 0, 0, 250, 1, '', 'Yaw D gain'],
  ['fc.f_yaw', 120, 0, 1000, 1, '', 'Yaw feedforward gain'],
  ['fc.d_max_roll', 40, 0, 250, 1, '', 'Roll D during fast moves'],
  ['fc.d_max_pitch', 46, 0, 250, 1, '', 'Pitch D during fast moves'],
  ['fc.d_max_yaw', 0, 0, 250, 1, '', 'Yaw D during fast moves'],
  // 2026.12 raises D from the stick movement only, the gyro part is off
  ['fc.d_max_gain', 0, 0, 100, 1, '', 'How eagerly gyro movement raises D to D max'],
  ['fc.d_max_advance', 35, 0, 200, 1, '', 'How eagerly stick movement raises D to D max'],
  ['fc.pidsum_limit', 500, 100, 1000, 1, '', 'PID sum limit roll/pitch'],
  ['fc.pidsum_limit_yaw', 400, 100, 1000, 1, '', 'PID sum limit yaw'],
  ['fc.iterm_limit', 400, 0, 500, 1, '', 'I term limit'],
  ['fc.iterm_windup', 80, 30, 100, 1, '%', 'I term limit as a share of the PID sum limit'],
  ['fc.iterm_relax', 1, 0, 4, 1, 'enum', '0 off, 1 RP, 2 RPY, 3 RP inc, 4 RPY inc'],
  ['fc.iterm_relax_type', 1, 0, 1, 1, 'enum', '0 gyro, 1 setpoint'],
  ['fc.iterm_relax_cutoff', 15, 1, 50, 1, 'Hz', 'I term relax cutoff'],
  ['fc.iterm_rotation', 0, 0, 1, 1, 'bool', 'Rotate I term with the craft'],
  ['fc.anti_gravity_gain', 80, 0, 250, 1, '', 'Extra I while throttle moves'],
  ['fc.anti_gravity_p_gain', 100, 0, 250, 1, '', 'Extra P while throttle moves'],
  ['fc.anti_gravity_cutoff', 5, 2, 50, 1, 'Hz', 'Anti gravity throttle filter'],
  ['fc.tpa_mode', 1, 0, 1, 1, 'enum', '0 PD, 1 D only'],
  ['fc.tpa_rate', 65, 0, 100, 1, '%', 'Gain reduction at full throttle'],
  ['fc.tpa_breakpoint', 1350, 1000, 2000, 10, 'us', 'Throttle where TPA starts'],
  ['fc.tpa_low_rate', 20, -128, 100, 1, '%', 'Gain reduction at zero throttle'],
  ['fc.tpa_low_breakpoint', 1050, 1000, 2000, 10, 'us', 'Throttle where low TPA ends'],
  ['fc.tpa_low_always', 0, 0, 1, 1, 'bool', 'Low TPA active after first throttle up'],
  ['fc.ff_transition', 0, 0, 100, 1, '%', 'Feedforward attenuation around center stick'],
  ['fc.ff_averaging', 1, 0, 3, 1, 'enum', '0 off, 1 = 2 point, 2 = 3 point, 3 = 4 point'],
  ['fc.ff_smooth_factor', 65, 0, 95, 1, '%', 'Feedforward smoothing'],
  ['fc.ff_jitter_factor', 7, 0, 20, 1, '', 'Feedforward jitter reduction'],
  ['fc.ff_boost', 15, 0, 50, 1, '', 'Feedforward boost (setpoint acceleration)'],
  ['fc.ff_max_rate_limit', 90, 0, 200, 1, '%', 'Limit feedforward near full stick'],
  ['fc.throttle_boost', 5, 0, 100, 1, '', 'Throttle boost'],
  ['fc.throttle_boost_cutoff', 15, 5, 50, 1, 'Hz', 'Throttle boost cutoff'],
  ['fc.thrust_linear', 0, 0, 150, 1, '%', 'Thrust linearization'],
  ['fc.motor_output_limit', 100, 1, 100, 1, '%', 'Motor output limit'],
  ['fc.vbat_sag_comp', 0, 0, 150, 1, '%', 'Battery sag compensation'],
  ['fc.motor_idle', 5.5, 0, 20, 0.1, '%', 'Static motor idle'],
  ['fc.dyn_idle_min_rpm', 0, 0, 200, 1, 'x100 rpm', 'Dynamic idle target, 0 disables'],
  ['fc.dyn_idle_p', 50, 0, 250, 1, '', 'Dynamic idle P'],
  ['fc.dyn_idle_i', 50, 0, 250, 1, '', 'Dynamic idle I'],
  ['fc.dyn_idle_d', 50, 0, 250, 1, '', 'Dynamic idle D'],
  ['fc.dyn_idle_max_increase', 150, 10, 255, 1, '', 'Dynamic idle max increase'],
  ['fc.airmode', 1, 0, 1, 1, 'bool', 'Airmode: full authority at zero throttle'],
  ['fc.mixer_type', 0, 0, 2, 1, 'enum', '0 legacy, 1 linear, 2 dynamic'],
  ['fc.yaw_lowpass_hz', 100, 0, 500, 1, 'Hz', 'Yaw P lowpass'],
  // filters
  ['fc.gyro_lpf1_type', 0, 0, 3, 1, 'enum', '0 PT1, 1 BIQUAD, 2 PT2, 3 PT3'],
  ['fc.gyro_lpf1_static_hz', 250, 0, 1000, 1, 'Hz', 'Gyro lowpass 1 static cutoff (0 off, used when dyn min is 0)'],
  ['fc.gyro_lpf1_dyn_min', 250, 0, 1000, 1, 'Hz', 'Gyro lowpass 1 dynamic min'],
  ['fc.gyro_lpf1_dyn_max', 500, 0, 1000, 1, 'Hz', 'Gyro lowpass 1 dynamic max'],
  ['fc.gyro_lpf2_type', 0, 0, 3, 1, 'enum', '0 PT1, 1 BIQUAD, 2 PT2, 3 PT3'],
  ['fc.gyro_lpf2_hz', 500, 0, 1000, 1, 'Hz', 'Gyro lowpass 2 (0 off)'],
  ['fc.gyro_notch1_hz', 0, 0, 1000, 1, 'Hz', 'Static gyro notch 1'],
  ['fc.gyro_notch1_cutoff', 0, 0, 1000, 1, 'Hz', 'Static gyro notch 1 cutoff'],
  ['fc.gyro_notch2_hz', 0, 0, 1000, 1, 'Hz', 'Static gyro notch 2'],
  ['fc.gyro_notch2_cutoff', 0, 0, 1000, 1, 'Hz', 'Static gyro notch 2 cutoff'],
  ['fc.dterm_lpf1_type', 0, 0, 3, 1, 'enum', '0 PT1, 1 BIQUAD, 2 PT2, 3 PT3'],
  ['fc.dterm_lpf1_static_hz', 75, 0, 1000, 1, 'Hz', 'D term lowpass 1 static cutoff'],
  ['fc.dterm_lpf1_dyn_min', 75, 0, 1000, 1, 'Hz', 'D term lowpass 1 dynamic min'],
  ['fc.dterm_lpf1_dyn_max', 150, 0, 1000, 1, 'Hz', 'D term lowpass 1 dynamic max'],
  ['fc.dterm_lpf1_dyn_expo', 5, 0, 10, 1, '', 'D term dynamic lowpass expo'],
  ['fc.dterm_lpf2_type', 0, 0, 3, 1, 'enum', '0 PT1, 1 BIQUAD, 2 PT2, 3 PT3'],
  ['fc.dterm_lpf2_hz', 150, 0, 1000, 1, 'Hz', 'D term lowpass 2 (0 off)'],
  ['fc.dterm_notch_hz', 0, 0, 1000, 1, 'Hz', 'D term notch'],
  ['fc.dterm_notch_cutoff', 0, 0, 1000, 1, 'Hz', 'D term notch cutoff'],
  ['fc.rpm_harmonics', 3, 0, 3, 1, '', 'RPM filter harmonics (0 off)'],
  ['fc.rpm_min_hz', 100, 50, 200, 1, 'Hz', 'RPM filter min frequency'],
  ['fc.rpm_fade_range', 50, 0, 200, 1, 'Hz', 'RPM filter fade range'],
  ['fc.rpm_q', 500, 250, 3000, 10, '', 'RPM filter Q x100'],
  ['fc.rpm_lpf_hz', 150, 100, 500, 1, 'Hz', 'RPM telemetry lowpass'],
  ['fc.rpm_weight1', 100, 0, 100, 1, '%', 'RPM filter fundamental weight'],
  ['fc.rpm_weight2', 100, 0, 100, 1, '%', 'RPM filter 2nd harmonic weight'],
  ['fc.rpm_weight3', 100, 0, 100, 1, '%', 'RPM filter 3rd harmonic weight'],
  ['fc.dyn_notch_count', 3, 0, 5, 1, '', 'Dynamic notch count (0 off)'],
  ['fc.dyn_notch_q', 300, 1, 1000, 10, '', 'Dynamic notch Q x100'],
  ['fc.dyn_notch_min', 100, 20, 250, 1, 'Hz', 'Dynamic notch min'],
  ['fc.dyn_notch_max', 600, 200, 1000, 1, 'Hz', 'Dynamic notch max'],
  // self-level
  ['fc.angle_p', 50, 0, 200, 1, '', 'Angle mode strength'],
  ['fc.angle_ff', 50, 0, 200, 1, '', 'Angle mode feedforward'],
  ['fc.angle_ff_smoothing', 80, 10, 250, 1, 'ms', 'Angle feedforward smoothing'],
  ['fc.angle_limit', 60, 10, 85, 1, 'deg', 'Max angle'],
  ['fc.angle_earth_ref', 100, 0, 100, 1, '%', 'Angle earth reference (yaw coordination)'],
  ['fc.horizon_strength', 75, 0, 200, 1, '', 'Horizon level strength'],
  ['fc.horizon_limit_sticks', 75, 10, 200, 1, '%', 'Horizon stick range'],
  ['fc.horizon_limit_degrees', 135, 10, 250, 1, 'deg', 'Horizon angle range'],
  ['fc.horizon_delay_ms', 500, 10, 5000, 10, 'ms', 'Horizon return delay'],
  ['fc.acro_trainer_limit', 20, 10, 80, 1, 'deg', 'Acro trainer angle limit'],
  ['fc.acro_trainer_gain', 75, 25, 255, 1, '', 'Acro trainer gain'],
  ['fc.acro_trainer_lookahead', 50, 10, 200, 1, 'ms', 'Acro trainer lookahead'],
  ['fc.launch_throttle', 20, 0, 90, 1, '%', 'Launch control trigger throttle'],
  ['fc.launch_gain', 40, 0, 200, 1, '', 'Launch control gain'],
  ['fc.launch_angle_limit', 0, 0, 80, 1, 'deg', 'Launch control angle limit'],
  ['fc.looptime_khz', 8, 1, 8, 1, 'kHz', 'Gyro loop rate'],
  // The firmware default is 1, but on F4, F7 and G4 it raises it to 2 as soon as the motors report their speed (bidirectional DShot), and every
  // tune here has the RPM filter on. Boards that run another rate say so in the parts database.
  ['fc.pid_denom', 2, 1, 8, 1, '', 'PID process denominator'],

  // ───────────────────────── Rates
  ['rates.type', 3, 0, 4, 1, 'enum', '0 Betaflight, 1 RaceFlight, 2 KISS, 3 Actual, 4 Quick'],
  ['rates.rc_roll', 7, 0, 255, 1, '', 'RC rate roll (Actual: center sensitivity / 10)'],
  ['rates.rc_pitch', 7, 0, 255, 1, '', 'RC rate pitch'],
  ['rates.rc_yaw', 7, 0, 255, 1, '', 'RC rate yaw'],
  ['rates.super_roll', 67, 0, 255, 1, '', 'Super rate roll (Actual: max rate / 10)'],
  ['rates.super_pitch', 67, 0, 255, 1, '', 'Super rate pitch'],
  ['rates.super_yaw', 67, 0, 255, 1, '', 'Super rate yaw'],
  ['rates.expo_roll', 0, 0, 100, 1, '', 'Expo roll'],
  ['rates.expo_pitch', 0, 0, 100, 1, '', 'Expo pitch'],
  ['rates.expo_yaw', 0, 0, 100, 1, '', 'Expo yaw'],
  ['rates.limit_roll', 1998, 200, 1998, 1, 'deg/s', 'Rate limit roll'],
  ['rates.limit_pitch', 1998, 200, 1998, 1, 'deg/s', 'Rate limit pitch'],
  ['rates.limit_yaw', 1998, 200, 1998, 1, 'deg/s', 'Rate limit yaw'],
  ['rates.thr_mid', 50, 0, 100, 1, '%', 'Throttle mid'],
  ['rates.thr_expo', 0, 0, 100, 1, '%', 'Throttle expo'],
  ['rates.thr_hover', 50, 0, 100, 1, '%', 'Throttle hover point'],
  ['rates.thr_limit_type', 0, 0, 2, 1, 'enum', '0 off, 1 scale, 2 clip'],
  ['rates.thr_limit_pct', 100, 25, 100, 1, '%', 'Throttle limit'],

  // ───────────────────────── Radio link
  ['rx.rate_hz', 250, 25, 1000, 1, 'Hz', 'Link packet rate'],
  ['rx.latency_ms', 6.5, 0, 150, 0.1, 'ms', 'Stick to flight controller latency'],
  ['rx.jitter_ms', 0.3, 0, 20, 0.1, 'ms', 'Latency jitter'],
  ['rx.smoothing', 1, 0, 1, 1, 'bool', 'RC smoothing'],
  ['rx.smoothing_auto', 30, 0, 250, 1, '', 'RC smoothing auto factor'],
  ['rx.smoothing_cutoff', 0, 0, 255, 1, 'Hz', 'RC smoothing setpoint cutoff (0 auto)'],
  ['rx.deadband', 0, 0, 32, 1, 'us', 'Stick deadband'],
  ['rx.yaw_deadband', 0, 0, 100, 1, 'us', 'Yaw deadband'],

  // ───────────────────────── Vehicle, filled from parts. SI units. Body frame: +X right, +Y up, -Z forward, origin at CG
  ['veh.mass', 0.68, 0.015, 25, 0.001, 'kg', 'All up weight incl. battery'],
  ['veh.i_pitch', 0.0034, 0, 5, 1e-6, 'kg m2', 'Inertia about body X'],
  ['veh.i_yaw', 0.0062, 0, 5, 1e-6, 'kg m2', 'Inertia about body Y'],
  ['veh.i_roll', 0.0031, 0, 5, 1e-6, 'kg m2', 'Inertia about body Z'],
  ['veh.m0_x', 0.0795, -1, 1, 1e-4, 'm', 'Motor 1 (rear right) X'],
  ['veh.m0_y', 0.008, -1, 1, 1e-4, 'm', 'Motor 1 prop plane height over CG'],
  ['veh.m0_z', 0.0795, -1, 1, 1e-4, 'm', 'Motor 1 Z (positive is behind the CG)'],
  ['veh.m1_x', 0.0795, -1, 1, 1e-4, 'm', 'Motor 2 (front right) X'],
  ['veh.m1_y', 0.008, -1, 1, 1e-4, 'm', 'Motor 2 Y'],
  ['veh.m1_z', -0.0795, -1, 1, 1e-4, 'm', 'Motor 2 Z'],
  ['veh.m2_x', -0.0795, -1, 1, 1e-4, 'm', 'Motor 3 (rear left) X'],
  ['veh.m2_y', 0.008, -1, 1, 1e-4, 'm', 'Motor 3 Y'],
  ['veh.m2_z', 0.0795, -1, 1, 1e-4, 'm', 'Motor 3 Z'],
  ['veh.m3_x', -0.0795, -1, 1, 1e-4, 'm', 'Motor 4 (front left) X'],
  ['veh.m3_y', 0.008, -1, 1, 1e-4, 'm', 'Motor 4 Y'],
  ['veh.m3_z', -0.0795, -1, 1, 1e-4, 'm', 'Motor 4 Z'],
  // the firmware's default is props in; most builds of the last years, and all presets but the ducted ones, spin them out
  ['veh.props_out', 1, 0, 1, 1, 'bool', 'Prop direction: 0 props in, 1 props out'],
  ['veh.motor_tilt', 0, -20, 20, 0.5, 'deg', 'Forward motor tilt'],

  ['motor.kv', 1950, 80, 35000, 1, 'rpm/V', 'Motor velocity constant'],
  ['motor.r', 0.055, 0.003, 3, 0.0001, 'ohm', 'Phase to phase resistance at 25 C'],
  ['motor.i0', 1.3, 0.01, 10, 0.01, 'A', 'No-load current at i0_v'],
  ['motor.i0_v', 16, 1, 60, 0.1, 'V', 'Voltage of the no-load measurement'],
  ['motor.j', 2.6e-6, 1e-9, 1e-2, 1e-9, 'kg m2', 'Rotor (bell) inertia'],
  ['motor.i_max', 45, 1, 300, 1, 'A', 'Peak current rating'],
  ['motor.poles', 14, 2, 42, 2, '', 'Magnet count'],
  ['motor.mass', 0.033, 0.001, 1, 0.0001, 'kg', 'Motor mass, for heating'],
  ['motor.k_cool', 0.35, 0.005, 5, 0.005, 'W/K', 'Cooling in hover airflow'],

  ['esc.i_max', 50, 1, 300, 1, 'A', 'ESC current limit'],
  ['esc.r_on', 0.0025, 0, 0.1, 0.0001, 'ohm', 'MOSFET + wiring resistance'],
  ['esc.pwm_khz', 48, 16, 128, 8, 'kHz', 'PWM frequency'],
  ['esc.latency_us', 60, 0, 2000, 1, 'us', 'Command to commutation delay'],
  ['esc.braking', 1, 0, 1, 1, 'bool', 'Damped light (active braking)'],

  ['prop.diameter', 0.1295, 0.02, 0.6, 0.0001, 'm', 'Diameter'],
  ['prop.pitch', 0.109, 0.01, 0.5, 0.0001, 'm', 'Pitch of the blade element model'],
  ['prop.blades', 3, 2, 8, 1, '', 'Blade count'],
  ['prop.chord', 0.0091, 0.001, 0.08, 0.0001, 'm', 'Mean chord of the blade element model, narrower than the blade on a calliper'],
  ['prop.mass', 0.0042, 0.0002, 0.1, 0.0001, 'kg', 'Mass'],
  ['prop.j', 4.6e-6, 1e-10, 1e-2, 1e-9, 'kg m2', 'Rotational inertia'],
  ['prop.ct_scale', 1, 0.3, 2, 0.001, '', 'Thrust calibration on top of the blade element model'],
  ['prop.cq_scale', 1, 0.3, 3, 0.001, '', 'Torque calibration'],
  ['prop.stiffness', 1, 0.2, 3, 0.01, '', 'Blade stiffness factor (flapping, flutter)'],
  ['prop.duct', 0, 0, 1, 0.01, '', 'Duct effect 0 open prop .. 1 fully ducted'],

  ['batt.cells', 6, 1, 14, 1, 'S', 'Cells in series'],
  ['batt.capacity_ah', 1.3, 0.1, 50, 0.01, 'Ah', 'Capacity'],
  ['batt.r_cell', 0.0042, 0.0003, 0.2, 0.0001, 'ohm', 'DC resistance per cell at 25 C'],
  ['batt.chem', 0, 0, 2, 1, 'enum', '0 LiPo, 1 LiHV, 2 Li-ion'],
  ['batt.soc', 1, 0, 1, 0.01, '', 'Charge at reset'],
  ['batt.temp', 35, -20, 60, 1, 'C', 'Pack temperature at reset'],

  ['aero.cda_x', 0.0062, 0, 1, 1e-5, 'm2', 'Drag area seen from the side'],
  ['aero.cda_y', 0.0135, 0, 1, 1e-5, 'm2', 'Drag area seen from above'],
  ['aero.cda_z', 0.0058, 0, 1, 1e-5, 'm2', 'Drag area seen from the front'],
  ['aero.cp_y', 0.004, -0.2, 0.2, 0.0005, 'm', 'Centre of pressure above CG'],
  ['aero.cp_z', 0, -0.2, 0.2, 0.0005, 'm', 'Centre of pressure behind CG'],
  ['aero.rot_drag', 1, 0, 5, 0.01, '', 'Rotational drag factor of the frame'],

  ['imu.noise_dps', 0.12, 0, 5, 0.01, 'deg/s', 'Gyro noise RMS in the bandwidth of the sensor'],
  ['imu.vibration', 1, 0, 10, 0.01, '', 'Motor/prop vibration level reaching the gyro'],
  ['imu.frame_res_hz', 210, 40, 600, 1, 'Hz', 'Arm resonance frequency'],
  ['imu.frame_damp', 0.06, 0.005, 0.5, 0.005, '', 'Arm resonance damping ratio'],

  ['col.half_x', 0.115, 0.01, 1, 0.001, 'm', 'Half width over props (or guards)'],
  ['col.half_y', 0.03, 0.005, 1, 0.001, 'm', 'Half height of the body'],
  ['col.half_z', 0.115, 0.01, 1, 0.001, 'm', 'Half length over props (or guards)'],
  ['col.body_top', 0.035, 0, 0.5, 0.001, 'm', 'Highest solid point over CG (battery or camera)'],
  ['col.body_bottom', -0.02, -0.5, 0, 0.001, 'm', 'Lowest solid point below CG'],
  ['col.guards', 0, 0, 1, 1, 'bool', 'Props are protected by guards/ducts'],
  ['col.restitution', 0.35, 0, 1, 0.01, '', 'Bounciness of the frame'],
  ['col.friction', 0.55, 0, 2, 0.01, '', 'Friction of the frame'],
  ['col.toughness', 1, 0.1, 10, 0.05, '', 'Crash strength of props and arms'],

  // ───────────────────────── Environment and gameplay
  ['env.rho', 1.225, 0.6, 1.5, 0.001, 'kg/m3', 'Air density'],
  ['env.g', 9.80665, 0, 30, 0.001, 'm/s2', 'Gravity'],
  ['env.wind_x', 0, -30, 30, 0.1, 'm/s', 'Mean wind X at 10 m'],
  ['env.wind_z', 0, -30, 30, 0.1, 'm/s', 'Mean wind Z at 10 m'],
  ['env.turbulence', 0.1, 0, 2, 0.01, '', 'Dryden turbulence level'],
  ['env.gust', 0, 0, 20, 0.1, 'm/s', 'Gust strength'],
  ['env.temp', 20, -30, 50, 1, 'C', 'Air temperature'],
  ['env.water_y', -1000, -1000, 1000, 0.01, 'm', 'Water surface height, -1000 for none'],
  ['opt.damage', 1, 0, 2, 1, 'enum', '0 off, 1 props can bend and break, 2 full (motors and frame too)'],
  ['opt.battery', 1, 0, 2, 1, 'enum', '0 always full, 1 sag without discharge, 2 real'],
  ['opt.motor_heat', 0, 0, 1, 1, 'bool', 'Motors can overheat'],
  ['opt.propwash', 1, 0, 2, 0.01, '', 'Propwash strength, 1 is calibrated'],
  ['opt.ground_effect', 1, 0, 2, 0.01, '', 'Ground effect strength'],
  ['opt.seed', 1, 0, 1e6, 1, '', 'Random seed'],
];

// Written by the simulation, read by TypeScript. World frame is three.js: Y up, right handed, metres.
// Pilot axes (roll, pitch, yaw): + is roll right, nose down, yaw right (clockwise from above) in deg/s.
export const STATE = [
  'time',
  'px', 'py', 'pz', 'qx', 'qy', 'qz', 'qw', 'vx', 'vy', 'vz', // CG position, body->world quaternion, world velocity
  'wx', 'wy', 'wz', // body angular velocity rad/s
  'acc_x', 'acc_y', 'acc_z', // specific force in body frame, g
  'gforce',
  'rpm0', 'rpm1', 'rpm2', 'rpm3',
  'thrust0', 'thrust1', 'thrust2', 'thrust3', // N along the rotor axis
  'cmd0', 'cmd1', 'cmd2', 'cmd3', // motor output 0..1
  'mamp0', 'mamp1', 'mamp2', 'mamp3', // motor side bus current A
  'mtemp0', 'mtemp1', 'mtemp2', 'mtemp3',
  'phealth0', 'phealth1', 'phealth2', 'phealth3', // prop health 1 perfect .. 0 gone
  'prop_angle0', 'prop_angle1', 'prop_angle2', 'prop_angle3', // rad
  'vbat', 'ibat', 'mah', 'soc',
  'armed', 'mode', 'arm_block', // arm_block: 0 ok, 1 throttle high, 2 tilted, 3 turtle, 4 battery, 5 switch must go off first, 6 no radio link
  'turtle', 'crashed', 'in_contact', 'in_water', 'landed',
  'sp_roll', 'sp_pitch', 'sp_yaw', // setpoint deg/s
  'gyro_roll', 'gyro_pitch', 'gyro_yaw', // filtered gyro deg/s
  'gyro_raw_roll', 'gyro_raw_pitch', 'gyro_raw_yaw',
  'pid_p_roll', 'pid_p_pitch', 'pid_p_yaw',
  'pid_i_roll', 'pid_i_pitch', 'pid_i_yaw',
  'pid_d_roll', 'pid_d_pitch', 'pid_d_yaw',
  'pid_f_roll', 'pid_f_pitch', 'pid_f_yaw',
  'fc_throttle', // throttle after curve, boost and limits 0..1
  'mix_sat', // 1 while the mixer is saturated
  'att_roll', 'att_pitch', 'att_yaw', // attitude estimate deg
  'agl', // height above ground along world -Y
  'airspeed', 'aoa',
  'propwash', // 0..1 how disturbed the rotors are
  'vrs', // 0..1 vortex ring state
  'ground_effect', // thrust multiplier - 1
  'vibration', // gyro vibration RMS deg/s
  'wind_x', 'wind_y', 'wind_z', // local wind incl. turbulence
];

// Written by TypeScript before every step.
export const INPUT = [
  'roll', 'pitch', 'yaw', // -1..1 pilot axes
  'throttle', // 0..1
  'arm', // 0/1 switch
  'mode', // 0 acro, 1 angle, 2 horizon, 3 altitude hold (angle), 4 position hold (angle), 5 acro trainer, 6 3D/headless reserved
  'turtle', // 0/1 switch: flip over after crash
  'launch', // 0/1 switch: launch control
  'link', // 1 link ok .. 0 failsafe
  'frozen', // 1 holds the craft in place (countdown on the start block)
];

// One record of the event ring, f32 x EVENT.length
export const EVENT = ['type', 'x', 'y', 'z', 'nx', 'ny', 'nz', 'impulse', 'material', 'aux'];
export const EVENT_TYPES = { contact: 1, prop_strike: 2, prop_break: 3, crash: 4, water: 5, arm: 6, disarm: 7, scrape: 8, motor_burn: 9 };

// Blackbox record, written at LOG_HZ into a ring by am-wasm
export const LOG = [
  'time', 'sp_roll', 'sp_pitch', 'sp_yaw', 'gyro_roll', 'gyro_pitch', 'gyro_yaw', 'gyro_raw_roll', 'gyro_raw_pitch', 'gyro_raw_yaw',
  'p_roll', 'p_pitch', 'p_yaw', 'i_roll', 'i_pitch', 'i_yaw', 'd_roll', 'd_pitch', 'f_roll', 'f_pitch', 'f_yaw',
  'throttle', 'm0', 'm1', 'm2', 'm3', 'rpm0', 'rpm1', 'rpm2', 'rpm3', 'vbat', 'ibat',
];
export const LOG_HZ = 2000;
export const LOG_CAPACITY = 2000 * 60; // one minute

// Collision / acoustic / GI material ids. Index is the id.
export const MATERIALS = [
  // name, friction, restitution, hardness 0..1 (damage), albedo linear rgb
  ['default', 0.6, 0.35, 0.8, [0.4, 0.4, 0.4]],
  ['grass', 0.75, 0.12, 0.2, [0.09, 0.14, 0.04]],
  ['dirt', 0.8, 0.15, 0.35, [0.2, 0.14, 0.09]],
  ['sand', 0.85, 0.05, 0.2, [0.45, 0.35, 0.22]],
  ['snow', 0.35, 0.03, 0.08, [0.85, 0.87, 0.9]],
  ['rock', 0.75, 0.35, 1.0, [0.3, 0.27, 0.24]],
  ['concrete', 0.7, 0.35, 1.0, [0.4, 0.39, 0.37]],
  ['asphalt', 0.8, 0.3, 1.0, [0.08, 0.08, 0.08]],
  ['brick', 0.75, 0.3, 1.0, [0.35, 0.16, 0.11]],
  ['metal', 0.4, 0.45, 1.0, [0.45, 0.45, 0.46]],
  ['wood', 0.55, 0.35, 0.6, [0.33, 0.22, 0.13]],
  ['glass', 0.35, 0.4, 0.9, [0.15, 0.17, 0.17]],
  ['plastic', 0.45, 0.4, 0.5, [0.4, 0.4, 0.4]],
  ['fabric', 0.8, 0.05, 0.1, [0.35, 0.33, 0.32]],
  ['rubber', 0.95, 0.6, 0.3, [0.03, 0.03, 0.03]],
  ['foliage', 0.6, 0.05, 0.25, [0.07, 0.11, 0.03]],
  ['ice', 0.08, 0.2, 0.9, [0.55, 0.65, 0.72]],
  ['foam', 0.6, 0.35, 0.1, [0.6, 0.25, 0.1]],
  ['white', 0.6, 0.35, 0.6, [0.75, 0.75, 0.73]],
  ['emissive', 0.5, 0.3, 0.6, [0.6, 0.6, 0.6]],
];
