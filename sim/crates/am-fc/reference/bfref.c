// Drives Betaflight's own rc.c, gyro.c, rpm_filter.c, dyn_notch_filter.c, pid.c and mixer.c with synthetic signals and prints
// what comes out. `src/golden.rs` does the same with the Rust port. Built and run by regen.sh, not part of the product.
// usage: bfref "<parameter=value ...>" "<name> <mode> <parameter=value ...>" [print a row every so many steps]
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include "platform.h"
#include "sensors/gyro_init.c"
#include "common/utils.h"
#include "config/config.h"
#include "config/config_reset.h"
#include "drivers/dshot.h"
#include "drivers/dshot_command.h"
#include "fc/controlrate_profile.h"
#include "fc/core.h"
#include "fc/rc.h"
#include "fc/rc_controls.h"
#include "fc/rc_modes.h"
#include "build/debug.h"
#include "flight/failsafe.h"
#include "flight/imu.h"
#include "flight/mixer.h"
#include "flight/mixer_init.h"
#include "flight/pid.h"
#include "flight/pid_init.h"
#include "io/gps.h"
#include "pg/autopilot.h"
#include "pg/dyn_notch.h"
#include "pg/motor.h"
#include "pg/pg_ids.h"
#include "pg/rpm_filter.h"
#include "pg/rx.h"
#include "rx/rx.h"
#include "sensors/acceleration.h"
#include "sensors/battery.h"

void pgResetFn_controlRateProfiles(controlRateConfig_t *);
void pgResetFn_gyroConfig(gyroConfig_t *);
void pgResetFn_mixerConfig(mixerConfig_t *);
int16_t debug[DEBUG16_VALUE_COUNT];
uint8_t debugMode;
float rcCommand[4];
float rcData[MAX_SUPPORTED_RC_CHANNEL_COUNT];
rxConfig_t rxConfig_System;
acc_t acc;
pidProfile_t *currentPidProfile;
gpsSolutionData_t gpsSol;
accelerometerConfig_t accelerometerConfig_System;
motorConfig_t motorConfig_System;
flight3DConfig_t flight3DConfig_System;
bool useDshotTelemetry = true;
systemConfig_t systemConfig_System;
rcControlsConfig_t rcControlsConfig_System;
const batteryProfile_t *currentBatteryProfile;
autopilotConfig_t autopilotConfig_System;
rxRuntimeState_t rxRuntimeState;
dynNotchConfig_t dynNotchConfig_System;
rpmFilterConfig_t rpmFilterConfig_System;

static float idlePct, limitPct;
static bool airmode = true, launch, trainer;
static float motorHz[4];
static float stick = 0.4f, gyroError = 50.0f;
static int sampleUs = 125, denom = 1;

bool wasThrottleRaised(void) { return true; }
bool isAirmodeEnabled(void) { return airmode; }
bool isLaunchControlActive(void) { return launch; }
bool isCrashFlipModeActive(void) { return false; }
bool failsafeIsActive(void) { return false; }
bool featureIsEnabled(const uint32_t mask) { (void)mask; return false; }
bool isMotorProtocolDshot(void) { return true; }
bool isRxReceivingSignal(void) { return true; }
bool IS_RC_MODE_ACTIVE(boxId_e b) { (void)b; return false; }
bool autopilotYawControlActive(void) { return false; }
bool autopilotThrottleValid(void) { return false; }
bool autopilotIsLanding(void) { return false; }
float getMotorFrequencyHz(uint8_t m) { return motorHz[m]; }
float getMinMotorFrequencyHz(void) { return fminf(fminf(motorHz[0], motorHz[1]), fminf(motorHz[2], motorHz[3])); }
float schedulerGetCycleTimeMultiplier(void) { return 1.0f; }
uint16_t getBatterySagCellVoltage(void) { return 0; }
void dshotSetPidLoopTime(uint32_t t) { (void)t; }
bool isBelowLandingAltitude(void) { return false; }
bool compassEnabledAndCalibrated(void) { return false; }
void motorWriteAll(float *v) { (void)v; }
uint8_t calculateThrottlePercentAbs(void) { return 0; }
uint16_t getAverageSystemLoadPercent(void) { return 0; }
void beeperConfirmationBeeps(uint8_t n) { (void)n; }
static lowVoltageCutoff_t lvc;
const lowVoltageCutoff_t *getLowVoltageCutoff(void) { return &lvc; }
timeUs_t now;
uint32_t micros(void) { return now; }
void motorInitEndpoints(const motorConfig_t *c, float limit, float *low, float *high, float *disarm, float *h3, float *l3)
{
    (void)c;
    *disarm = 0;
    *low = 48 + idlePct * 0.01f * 1999;
    *high = 2047 - 1999 * (1 - limit);
    *h3 = *l3 = 0;
}

static float tri(int n, int period) { const float ph = (float)(n % period) / period; return 4.0f * fabsf(ph - 0.5f) - 1.0f; }

static int setParam(const char *k, float v)
{
    pidProfile_t *p = currentPidProfile;
    gyroConfig_t *g = gyroConfigMutable();
    controlRateConfig_t *r = currentControlRateProfile;
#define P(name, field) if (!strcmp(k, name)) { field = v; return 1; }
#define AX(name, arr) P(name "roll", arr[0]) P(name "pitch", arr[1]) P(name "yaw", arr[2])
    P("fc.p_roll", p->pid[0].P) P("fc.i_roll", p->pid[0].I) P("fc.d_roll", p->pid[0].D) P("fc.f_roll", p->pid[0].F)
    P("fc.p_pitch", p->pid[1].P) P("fc.i_pitch", p->pid[1].I) P("fc.d_pitch", p->pid[1].D) P("fc.f_pitch", p->pid[1].F)
    P("fc.p_yaw", p->pid[2].P) P("fc.i_yaw", p->pid[2].I) P("fc.d_yaw", p->pid[2].D) P("fc.f_yaw", p->pid[2].F)
    AX("fc.d_max_", p->d_max) P("fc.d_max_gain", p->d_max_gain) P("fc.d_max_advance", p->d_max_advance)
    P("fc.pidsum_limit", p->pidSumLimit) P("fc.pidsum_limit_yaw", p->pidSumLimitYaw) P("fc.iterm_windup", p->itermWindup)
    P("fc.iterm_relax", p->iterm_relax) P("fc.iterm_relax_type", p->iterm_relax_type) P("fc.iterm_relax_cutoff", p->iterm_relax_cutoff)
    P("fc.iterm_rotation", p->iterm_rotation) P("fc.anti_gravity_gain", p->anti_gravity_gain) P("fc.anti_gravity_p_gain", p->anti_gravity_p_gain)
    P("fc.anti_gravity_cutoff", p->anti_gravity_cutoff_hz) P("fc.tpa_mode", p->tpa_mode) P("fc.tpa_rate", p->tpa_rate) P("fc.tpa_breakpoint", p->tpa_breakpoint)
    P("fc.tpa_low_rate", p->tpa_low_rate) P("fc.tpa_low_breakpoint", p->tpa_low_breakpoint) P("fc.tpa_low_always", p->tpa_low_always)
    P("fc.ff_transition", p->feedforward_transition) P("fc.ff_averaging", p->feedforward_averaging) P("fc.ff_smooth_factor", p->feedforward_smooth_factor)
    P("fc.ff_jitter_factor", p->feedforward_jitter_factor) P("fc.ff_boost", p->feedforward_boost) P("fc.ff_max_rate_limit", p->feedforward_max_rate_limit)
    P("fc.throttle_boost", p->throttle_boost) P("fc.throttle_boost_cutoff", p->throttle_boost_cutoff) P("fc.thrust_linear", p->thrustLinearization)
    P("fc.motor_output_limit", p->motor_output_limit) P("fc.vbat_sag_comp", p->vbat_sag_compensation)
    if (!strcmp(k, "fc.motor_idle")) { idlePct = v; motorConfigMutable()->motorIdle = lrintf(v * 100); return 1; }
    P("fc.dyn_idle_min_rpm", p->dyn_idle_min_rpm) P("fc.dyn_idle_p", p->dyn_idle_p_gain) P("fc.dyn_idle_i", p->dyn_idle_i_gain) P("fc.dyn_idle_d", p->dyn_idle_d_gain)
    P("fc.dyn_idle_max_increase", p->dyn_idle_max_increase) P("fc.airmode", airmode)
    P("fc.mixer_type", mixerConfigMutable()->mixer_type) P("fc.yaw_lowpass_hz", p->yaw_lowpass_hz)
    P("fc.gyro_lpf1_type", g->gyro_lpf1_type) P("fc.gyro_lpf1_static_hz", g->gyro_lpf1_static_hz) P("fc.gyro_lpf1_dyn_min", g->gyro_lpf1_dyn_min_hz)
    P("fc.gyro_lpf1_dyn_max", g->gyro_lpf1_dyn_max_hz) P("fc.gyro_lpf2_type", g->gyro_lpf2_type) P("fc.gyro_lpf2_hz", g->gyro_lpf2_static_hz)
    P("fc.gyro_notch1_hz", g->gyro_soft_notch_hz_1) P("fc.gyro_notch1_cutoff", g->gyro_soft_notch_cutoff_1)
    P("fc.gyro_notch2_hz", g->gyro_soft_notch_hz_2) P("fc.gyro_notch2_cutoff", g->gyro_soft_notch_cutoff_2)
    P("fc.dterm_lpf1_type", p->dterm_lpf1_type) P("fc.dterm_lpf1_static_hz", p->dterm_lpf1_static_hz) P("fc.dterm_lpf1_dyn_min", p->dterm_lpf1_dyn_min_hz)
    P("fc.dterm_lpf1_dyn_max", p->dterm_lpf1_dyn_max_hz) P("fc.dterm_lpf1_dyn_expo", p->dterm_lpf1_dyn_expo) P("fc.dterm_lpf2_type", p->dterm_lpf2_type)
    P("fc.dterm_lpf2_hz", p->dterm_lpf2_static_hz) P("fc.dterm_notch_hz", p->dterm_notch_hz) P("fc.dterm_notch_cutoff", p->dterm_notch_cutoff)
    P("fc.rpm_harmonics", rpmFilterConfigMutable()->rpm_filter_harmonics) P("fc.rpm_min_hz", rpmFilterConfigMutable()->rpm_filter_min_hz)
    P("fc.rpm_fade_range", rpmFilterConfigMutable()->rpm_filter_fade_range_hz) P("fc.rpm_q", rpmFilterConfigMutable()->rpm_filter_q)
    P("fc.rpm_lpf_hz", rpmFilterConfigMutable()->rpm_filter_lpf_hz) P("fc.rpm_weight1", rpmFilterConfigMutable()->rpm_filter_weights[0])
    P("fc.rpm_weight2", rpmFilterConfigMutable()->rpm_filter_weights[1]) P("fc.rpm_weight3", rpmFilterConfigMutable()->rpm_filter_weights[2])
    P("fc.dyn_notch_count", dynNotchConfigMutable()->dyn_notch_count) P("fc.dyn_notch_q", dynNotchConfigMutable()->dyn_notch_q)
    P("fc.dyn_notch_min", dynNotchConfigMutable()->dyn_notch_min_hz) P("fc.dyn_notch_max", dynNotchConfigMutable()->dyn_notch_max_hz)
    P("fc.angle_p", p->pid[PID_LEVEL].P) P("fc.horizon_strength", p->pid[PID_LEVEL].I) P("fc.horizon_limit_sticks", p->pid[PID_LEVEL].D) P("fc.angle_ff", p->pid[PID_LEVEL].F)
    P("fc.angle_ff_smoothing", p->angle_feedforward_smoothing_ms) P("fc.angle_limit", p->angle_limit) P("fc.angle_earth_ref", p->angle_earth_ref)
    P("fc.horizon_limit_degrees", p->horizon_limit_degrees) P("fc.horizon_delay_ms", p->horizon_delay_ms)
    P("fc.acro_trainer_limit", p->acro_trainer_angle_limit) P("fc.acro_trainer_gain", p->acro_trainer_gain) P("fc.acro_trainer_lookahead", p->acro_trainer_lookahead_ms)
    P("fc.launch_throttle", p->launchControlThrottlePercent) P("fc.launch_gain", p->launchControlGain) P("fc.launch_angle_limit", p->launchControlAngleLimit)
    P("rates.type", r->rates_type) AX("rates.rc_", r->rcRates) AX("rates.super_", r->rates) AX("rates.expo_", r->rcExpo) AX("rates.limit_", r->rate_limit)
    P("rates.thr_mid", r->thrMid8) P("rates.thr_expo", r->thrExpo8) P("rates.thr_hover", r->thrHover8) P("rates.thr_limit_type", r->throttle_limit_type) P("rates.thr_limit_pct", r->throttle_limit_percent)
    P("rx.smoothing", rxConfigMutable()->rc_smoothing) P("rx.smoothing_cutoff", rxConfigMutable()->rc_smoothing_setpoint_cutoff)
    if (!strcmp(k, "rx.smoothing_auto")) { rxConfigMutable()->rc_smoothing_auto_factor_rpy = rxConfigMutable()->rc_smoothing_auto_factor_throttle = v; return 1; }
    P("rx.deadband", rcControlsConfigMutable()->deadband) P("rx.yaw_deadband", rcControlsConfigMutable()->yaw_deadband)
    if (!strcmp(k, "fc.looptime_khz")) { sampleUs = lrintf(1000 / v); return 1; }
    P("fc.pid_denom", denom) P("test.stick", stick) P("test.error", gyroError)
    P("veh.props_out", mixerConfigMutable()->yaw_motors_reversed)
    return 0;
}

static void setParams(const char *list)
{
    char *copy = strdup(list), *rest = copy;
    for (char *t; (t = strtok_r(rest, " ", &rest));) {
        char *eq = strchr(t, '=');
        if (!eq) continue;
        *eq = 0;
        if (!setParam(t, atof(eq + 1))) {
            fprintf(stderr, "not a parameter of the firmware: %s\n", t);
            exit(1);
        }
    }
    free(copy);
}

int main(int argc, char **argv)
{
    currentPidProfile = pidProfilesMutable(0);
    resetPidProfile(currentPidProfile);
    currentControlRateProfile = controlRateProfilesMutable(0);
    pgResetFn_controlRateProfiles(controlRateProfilesMutable(0));
    pgResetFn_gyroConfig(gyroConfigMutable());
    pgResetFn_mixerConfig(mixerConfigMutable());
    rxConfigMutable()->midrc = 1500;
    rxConfigMutable()->mincheck = 1050;
    rxConfigMutable()->maxcheck = 1900;
    rxConfigMutable()->serialrx_provider = SERIALRX_CRSF;
    motorConfigMutable()->motorPoleCount = 14;
    if (argc < 3) return 1;
    const int every = argc > 3 ? atoi(argv[3]) : 800;
    setParams(argv[1]);
    char *scenario = strdup(argv[2]);
    const char *name = strtok(scenario, " "), *mode = strtok(NULL, " ");
    setParams(argv[2] + (mode - name) + strlen(mode));
    launch = !strcmp(mode, "launch"); trainer = !strcmp(mode, "trainer");
    gyro.sampleLooptime = sampleUs; gyro.targetLooptime = sampleUs * denom; gyro.gyroEnabledBitmask = 0;
    gyro.gyroDebugMode = DEBUG_NONE;
    sensorsSet(SENSOR_ACC);
    mixerInit(MIXER_QUADX);
    // the firmware does this twice while it boots, and the filters need the settings from the first round
    pidInit(currentPidProfile);
    pidInit(currentPidProfile);
    mixerInitProfile();
    gyroInitFilters();
    initRcProcessing();
    pidStabilisationState(PID_STABILISATION_ON);
    pidSetAntiGravityState(true);
    pidSetAcroTrainerState(trainer);
    ENABLE_ARMING_FLAG(ARMED);
    if (!strcmp(mode, "angle")) enableFlightMode(ANGLE_MODE);
    if (!strcmp(mode, "horizon")) enableFlightMode(HORIZON_MODE);

    const float kMotor = pt1FilterGain(rpmFilterConfig()->rpm_filter_lpf_hz, gyro.targetLooptime * 1e-6f);
    uint32_t s = 12345;
    printf("# %s\n", argv[2]);
    for (int n = 0; n < 8000; n++) {
        now = 1000000 + n * sampleUs;
        float noise[3];
        for (int a = 0; a < 3; a++) { s = s * 1664525u + 1013904223u; noise[a] = (float)((int)(s >> 16) - 32768) / 32768.0f; }
        gyro.gyroADC[0] = pidGetPreviousSetpoint(0) + gyroError * tri(n, 3200) + 20.0f * tri(n, 37) + 5.0f * noise[0];
        gyro.gyroADC[1] = pidGetPreviousSetpoint(1) - gyroError * tri(n + 500, 4000) + 15.0f * tri(n, 29) + 5.0f * noise[1];
        gyro.gyroADC[2] = pidGetPreviousSetpoint(2) + gyroError * tri(n + 900, 5200) + 10.0f * tri(n, 31) + 5.0f * noise[2];
        for (int m = 0; m < 4; m++) {
            const float rpm = 14000.0f + 11000.0f * tri(n + 700 * m, 7000 + 300 * m);
            if (n % denom == denom - 1) motorHz[m] += kMotor * (rpm / 60.0f - motorHz[m]);
        }
        attitude.values.roll = lrintf(700.0f * tri(n + 100, 6000));
        attitude.values.pitch = lrintf(-500.0f * tri(n + 1300, 4400));
        if (n % 32 == 0) {
            rcData[ROLL] = stick * tri(n, 5600);
            rcData[PITCH] = -stick * tri(n + 1000, 3600);
            rcData[YAW] = stick * tri(n + 300, 4900);
            rcData[THROTTLE] = tri(n + 2000, 9000);
            updateRcRefreshRate(now, true);
            updateRcCommands();
        }
        gyroUpdate();
        if (n % denom == denom - 1) {
            gyroFiltering(now);
            processRcCommand();
            pidController(currentPidProfile, now);
            mixTable(now);
        }
        if (n % every == every - 1) {
            printf("%d", n);
            for (int a = 0; a < 3; a++) printf(" %.6g", gyro.gyroADCf[a]);
            for (int a = 0; a < 3; a++) printf(" %.6g", pidGetPreviousSetpoint(a));
            for (int a = 0; a < 3; a++) printf(" %.6g %.6g %.6g %.6g", pidData[a].P, pidData[a].I, pidData[a].D, pidData[a].F);
            for (int m = 0; m < 4; m++) printf(" %.6g", (motor[m] - 48.0f) / 1999.0f);
            printf(" %.6g\n", mixerGetThrottle());
        }
    }
    return 0;
}
