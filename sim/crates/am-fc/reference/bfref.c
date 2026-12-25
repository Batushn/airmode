// Runs the original Betaflight flight code on a recording of the sensors, the sticks and the switches, and writes down what it
// does. `tests/golden.rs` makes the recordings and compares the Rust port with the answers. Built and run by regen.sh, not a part
// of the product.
//
// The whole chain is the firmware's own: rx.c, failsafe.c, core.c, rc_controls.c, rc_modes.c, rc.c, gyro.c with all its filters,
// acceleration.c, imu.c, pid.c and mixer.c. Only the drivers and the scheduler are replaced.
//
// usage: bfref <file of parameter=value lines> <recording> <loop of the first row> <loops between rows> <rows> <events>
//        bfref <file of parameter=value lines> <values of the stick curves>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "platform.h"

// included for its static functions
#include "sensors/gyro_init.c"

#include "blackbox/blackbox.h"
#include "build/debug.h"
#include "common/filter.h"
#include "common/utils.h"
#include "config/config.h"
#include "config/feature.h"
#include "drivers/dshot.h"
#include "drivers/dshot_command.h"
#include "drivers/motor.h"
#include "drivers/time.h"
#include "fc/controlrate_profile.h"
#include "fc/core.h"
#include "fc/rc.h"
#include "fc/rc_adjustments.h"
#include "fc/rc_controls.h"
#include "fc/rc_modes.h"
#include "fc/runtime_config.h"
#include "flight/failsafe.h"
#include "flight/imu.h"
#include "flight/mixer.h"
#include "flight/mixer_init.h"
#include "flight/pid.h"
#include "flight/pid_init.h"
#include "flight/servos.h"
#include "io/beeper.h"
#include "io/gps.h"
#include "pg/autopilot.h"
#include "pg/dyn_notch.h"
#include "pg/gyrodev.h"
#include "pg/motor.h"
#include "pg/pg.h"
#include "pg/rpm_filter.h"
#include "pg/rx.h"
#include "rx/rx.h"
#include "scheduler/scheduler.h"
#include "sensors/acceleration.h"
#include "sensors/acceleration_init.h"
#include "sensors/battery.h"
#include "sensors/compass.h"

// ---------------------------------------------------------------- the recording, one record per gyro loop

enum { NEW_PACKET = 1, ARM = 2, TURTLE = 4, LAUNCH = 8, LINK = 16 };
enum { ACRO, ANGLE, HORIZON, ALT_HOLD, POS_HOLD, TRAINER };

typedef struct {
    float gyro[3];  // deg/s: roll right, nose down, yaw right
    float acc[3];   // g: right, up, back
    float rpm[4];
    float vbat;
    float stick[3]; // roll right, nose down, yaw right
    float throttle; // 0..1
    uint32_t flags;
    uint32_t mode;
} record_t;

static record_t in;
static timeUs_t now = 10000000;

// ---------------------------------------------------------------- what the drivers and the scheduler do on a real board

static float motorHz[4];
static int cells = 6, sampleUs = 125, denom = 1;
static bool airmode = true;
static uint16_t sagVoltage;
static timeDelta_t attitudePeriod = 10000;

int16_t debug[DEBUG16_VALUE_COUNT];
uint8_t debugMode;
bool cliMode, cmsInMenu, useDshotTelemetry = true;
pidProfile_t *currentPidProfile;
static const batteryProfile_t battery = { .vbatmaxcellvoltage = 430, .vbatmincellvoltage = 330, .vbatwarningcellvoltage = 350, .vbatfullcellvoltage = 410 };
const batteryProfile_t *currentBatteryProfile = &battery;
gpsSolutionData_t gpsSol;
autopilotConfig_t autopilotConfig_System;
blackboxConfig_t blackboxConfig_System;
systemConfig_t systemConfig_System;
motorConfig_t motorConfig_System;
servoConfig_t servoConfig_System;
mag_t mag;
gyroDeviceConfig_t gyroDeviceConfig_SystemArray[MAX_GYRODEV_COUNT];

uint32_t micros(void) { return now; }
timeMs_t millis(void) { return now / 1000; }
bool featureIsEnabled(const uint32_t mask) { return (FEATURE_RX_SERIAL | FEATURE_ANTI_GRAVITY | (airmode ? FEATURE_AIRMODE : 0)) & mask; }
void rescheduleTask(taskId_e id, timeDelta_t period) { if (id == TASK_ATTITUDE) attitudePeriod = period; }
float getMotorFrequencyHz(uint8_t m) { return motorHz[m]; }
float getMinMotorFrequencyHz(void) { return fminf(fminf(motorHz[0], motorHz[1]), fminf(motorHz[2], motorHz[3])); }

// drivers/dshot.c without the packing of the values
void updateDshotTelemetry(void)
{
    const float k = pt1FilterGain(rpmFilterConfig()->rpm_filter_lpf_hz, gyro.targetLooptime * 1e-6f);
    for (int m = 0; m < 4; m++) motorHz[m] += k * (in.rpm[m] / 60.0f - motorHz[m]);
}
// drivers/dshot.c
void motorInitEndpoints(const motorConfig_t *c, float limit, float *low, float *high, float *disarm, float *high3d, float *low3d)
{
    *disarm = DSHOT_CMD_MOTOR_STOP;
    *low = DSHOT_MIN_THROTTLE + CONVERT_PARAMETER_TO_PERCENT(c->motorIdle * 0.01f) * DSHOT_RANGE;
    *high = DSHOT_MAX_THROTTLE - DSHOT_RANGE * (1 - limit);
    *high3d = *low3d = 0;
}
// sensors/voltage.c and sensors/battery.c with an ideal converter of 0.01 V per step
static void batteryTask(void)
{
    static pt1Filter_t filter;
    static bool started;
    if (!started) {
        // the board was powered long before the recording starts
        started = true;
        pt1FilterInit(&filter, pt1FilterGain(10.0f / 2, 0.005f)); // vbatSagLpfPeriod 2, FAST_VOLTAGE_TASK_FREQ_HZ 200
        filter.state = lrintf(in.vbat * 100);
    }
    sagVoltage = pt1FilterApply(&filter, (uint16_t)lrintf(in.vbat * 100));
}
uint16_t getBatterySagCellVoltage(void) { return sagVoltage / cells; }
static const lowVoltageCutoff_t cutoff;
const lowVoltageCutoff_t *getLowVoltageCutoff(void) { return &cutoff; }

#define ALWAYS(name) bool name(void) { return true; }
#define NEVER(name) bool name(void) { return false; }
#define NOTHING(name) void name(void) {}
ALWAYS(isMotorProtocolDshot) ALWAYS(isMotorProtocolEnabled) ALWAYS(isDshotTelemetryActive) ALWAYS(dshotStreamingCommandsAreEnabled)
ALWAYS(baroIsCalibrated) ALWAYS(compassIsCalibrationComplete)
NEVER(autopilotAltitudeControlAvailable) NEVER(autopilotIsLanding) NEVER(autopilotThrottleValid) NEVER(autopilotYawControlActive)
NEVER(isAltitudeAvailable) NEVER(isBelowLandingAltitude) NEVER(isMixerUsingServos) NEVER(compassEnabledAndCalibrated)
NEVER(mspSerialIsConfiguratorActive) NEVER(taskUpdateRxMainInProgress)
NOTHING(baroSetGroundLevel) NOTHING(beeperSilence) NOTHING(blackboxFinish) NOTHING(compassStartCalibration) NOTHING(dashboardDisablePageCycling)
NOTHING(dashboardEnablePageCycling) NOTHING(GPS_reset_home_position) NOTHING(mspSerialAllocatePorts) NOTHING(mspSerialReleaseSharedTelemetryPorts)
NOTHING(saveConfigAndNotify) NOTHING(schedulerIgnoreTaskStateTime) NOTHING(tasksUpdateModeGatedEnables) NOTHING(telemetryCheckState)
NOTHING(warningLedDisable) NOTHING(warningLedFlash) NOTHING(warningLedUpdate) NOTHING(writeServos)
float autopilotGetYawRate(void) { return 0; }
float getAutopilotThrottle(void) { return 0; }
float schedulerGetCycleTimeMultiplier(void) { return 1; }
timeDelta_t getTaskDeltaTimeUs(taskId_e id) { UNUSED(id); return 0; }
uint16_t getAverageSystemLoadPercent(void) { return 0; }
timeUs_t getLastDshotBeaconCommandTimeUs(void) { return 0; }
uint8_t gnssGetMinSats(void) { return 0; }
void beeper(beeperMode_e m) { UNUSED(m); }
void beeperConfirmationBeeps(uint8_t n) { UNUSED(n); }
void beeperWarningBeeps(uint8_t n) { UNUSED(n); }
void systemBeep(bool on) { UNUSED(on); }
void delay(timeMs_t ms) { UNUSED(ms); }
void blackboxLogEvent(FlightLogEvent e, union flightLogEventData_u *d) { UNUSED(e); UNUSED(d); }
void blackboxUpdate(timeUs_t t) { UNUSED(t); }
void changePidProfile(uint8_t n) { UNUSED(n); }
void processRcAdjustments(controlRateConfig_t *r) { UNUSED(r); }
void schedulerResetTaskStatistics(taskId_e id) { UNUSED(id); }
void motorWriteAll(float *v) { UNUSED(v); }
void dshotSetPidLoopTime(uint32_t t) { UNUSED(t); }
void dshotCommandWrite(uint8_t i, uint8_t n, uint8_t c, dshotCommandType_e t) { UNUSED(i); UNUSED(n); UNUSED(c); UNUSED(t); }

// ---------------------------------------------------------------- receiver and accelerometer

static bool frameWaiting;
static uint8_t frameStatus(rxRuntimeState_t *s)
{
    UNUSED(s);
    const bool complete = frameWaiting;
    frameWaiting = false;
    return complete ? RX_FRAME_COMPLETE : RX_FRAME_PENDING;
}
static float readChannel(const rxRuntimeState_t *s, uint8_t channel)
{
    UNUSED(s);
#define SWITCH(on) ((on) ? 2000 : 1000)
    switch (channel) {
    case 0: return 1500 + 500 * in.stick[0];
    case 1: return 1500 + 500 * in.stick[1];
    case 2: return 1000 + 1000 * in.throttle;
    case 3: return 1500 + 500 * in.stick[2];
    case 4: return SWITCH(in.flags & ARM);
    case 5: return SWITCH(in.mode == ANGLE);
    case 6: return SWITCH(in.mode == HORIZON);
    case 7: return SWITCH(in.flags & TURTLE);
    case 8: return SWITCH(in.flags & LAUNCH);
    case 9: return SWITCH(in.mode == TRAINER);
    default: return 1000;
    }
}
bool crsfRxInit(const rxConfig_t *c, rxRuntimeState_t *s)
{
    UNUSED(c);
    s->channelCount = 16;
    s->rcReadRawFn = readChannel;
    s->rcFrameStatusFn = frameStatus;
    return true;
}
static void assignSwitches(void)
{
    static const boxId_e box[] = { BOXARM, BOXANGLE, BOXHORIZON, BOXCRASHFLIP, BOXLAUNCHCONTROL, BOXACROTRAINER };
    for (unsigned i = 0; i < ARRAYLEN(box); i++) {
        modeActivationCondition_t *m = modeActivationConditionsMutable(i);
        m->modeId = box[i];
        m->auxChannelIndex = i;
        m->range.startStep = CHANNEL_VALUE_TO_STEP(1700);
        m->range.endStep = CHANNEL_VALUE_TO_STEP(2100);
    }
}

#define ACC_1G 2048
static bool readAcc(accDev_t *dev)
{
    // the firmware's body axes are forward, left and up
    dev->ADCRaw[X] = lrintf(-in.acc[2] * ACC_1G);
    dev->ADCRaw[Y] = lrintf(-in.acc[0] * ACC_1G);
    dev->ADCRaw[Z] = lrintf(in.acc[1] * ACC_1G);
    return true;
}

// ---------------------------------------------------------------- parameters of the simulator in the firmware's structures

static bool setParameter(const char *k, float v)
{
    pidProfile_t *p = currentPidProfile;
    pidf_t *a = p->pid;
    gyroConfig_t *g = gyroConfigMutable();
    controlRateConfig_t *r = currentControlRateProfile;
    rpmFilterConfig_t *rpm = rpmFilterConfigMutable();
    dynNotchConfig_t *dyn = dynNotchConfigMutable();
    rxConfig_t *rx = rxConfigMutable();
#define P(name, field) if (!strcmp(k, name)) { field = v; return true; }
#define AXES(name, field) P(name "roll", field[0]) P(name "pitch", field[1]) P(name "yaw", field[2])
#define GAINS(axis, i) P("fc.p_" axis, a[i].P) P("fc.i_" axis, a[i].I) P("fc.d_" axis, a[i].D) P("fc.f_" axis, a[i].F)
    GAINS("roll", 0) GAINS("pitch", 1) GAINS("yaw", 2)
    AXES("fc.d_max_", p->d_max) P("fc.d_max_gain", p->d_max_gain) P("fc.d_max_advance", p->d_max_advance)
    P("fc.pidsum_limit", p->pidSumLimit) P("fc.pidsum_limit_yaw", p->pidSumLimitYaw)
    P("fc.iterm_windup", p->itermWindup) P("fc.iterm_limit", p->itermLimit) P("fc.iterm_rotation", p->iterm_rotation)
    P("fc.iterm_relax", p->iterm_relax) P("fc.iterm_relax_type", p->iterm_relax_type) P("fc.iterm_relax_cutoff", p->iterm_relax_cutoff)
    P("fc.anti_gravity_gain", p->anti_gravity_gain) P("fc.anti_gravity_p_gain", p->anti_gravity_p_gain)
    P("fc.anti_gravity_cutoff", p->anti_gravity_cutoff_hz)
    P("fc.tpa_mode", p->tpa_mode) P("fc.tpa_rate", p->tpa_rate) P("fc.tpa_breakpoint", p->tpa_breakpoint)
    P("fc.tpa_low_rate", p->tpa_low_rate) P("fc.tpa_low_breakpoint", p->tpa_low_breakpoint) P("fc.tpa_low_always", p->tpa_low_always)
    P("fc.ff_transition", p->feedforward_transition) P("fc.ff_averaging", p->feedforward_averaging)
    P("fc.ff_smooth_factor", p->feedforward_smooth_factor) P("fc.ff_jitter_factor", p->feedforward_jitter_factor)
    P("fc.ff_boost", p->feedforward_boost) P("fc.ff_max_rate_limit", p->feedforward_max_rate_limit)
    P("fc.throttle_boost", p->throttle_boost) P("fc.throttle_boost_cutoff", p->throttle_boost_cutoff)
    P("fc.thrust_linear", p->thrustLinearization) P("fc.motor_output_limit", p->motor_output_limit) P("fc.vbat_sag_comp", p->vbat_sag_compensation)
    P("fc.motor_idle", motorConfigMutable()->motorIdle = lrintf(v * 100); v)
    P("fc.dyn_idle_min_rpm", p->dyn_idle_min_rpm) P("fc.dyn_idle_p", p->dyn_idle_p_gain) P("fc.dyn_idle_i", p->dyn_idle_i_gain)
    P("fc.dyn_idle_d", p->dyn_idle_d_gain) P("fc.dyn_idle_max_increase", p->dyn_idle_max_increase)
    P("fc.airmode", airmode) P("fc.mixer_type", mixerConfigMutable()->mixer_type) P("fc.yaw_lowpass_hz", p->yaw_lowpass_hz)
    P("fc.gyro_lpf1_type", g->gyro_lpf1_type) P("fc.gyro_lpf1_static_hz", g->gyro_lpf1_static_hz)
    P("fc.gyro_lpf1_dyn_min", g->gyro_lpf1_dyn_min_hz) P("fc.gyro_lpf1_dyn_max", g->gyro_lpf1_dyn_max_hz)
    P("fc.gyro_lpf2_type", g->gyro_lpf2_type) P("fc.gyro_lpf2_hz", g->gyro_lpf2_static_hz)
    P("fc.gyro_notch1_hz", g->gyro_soft_notch_hz_1) P("fc.gyro_notch1_cutoff", g->gyro_soft_notch_cutoff_1)
    P("fc.gyro_notch2_hz", g->gyro_soft_notch_hz_2) P("fc.gyro_notch2_cutoff", g->gyro_soft_notch_cutoff_2)
    P("fc.dterm_lpf1_type", p->dterm_lpf1_type) P("fc.dterm_lpf1_static_hz", p->dterm_lpf1_static_hz)
    P("fc.dterm_lpf1_dyn_min", p->dterm_lpf1_dyn_min_hz) P("fc.dterm_lpf1_dyn_max", p->dterm_lpf1_dyn_max_hz)
    P("fc.dterm_lpf1_dyn_expo", p->dterm_lpf1_dyn_expo)
    P("fc.dterm_lpf2_type", p->dterm_lpf2_type) P("fc.dterm_lpf2_hz", p->dterm_lpf2_static_hz)
    P("fc.dterm_notch_hz", p->dterm_notch_hz) P("fc.dterm_notch_cutoff", p->dterm_notch_cutoff)
    P("fc.rpm_harmonics", rpm->rpm_filter_harmonics) P("fc.rpm_min_hz", rpm->rpm_filter_min_hz) P("fc.rpm_fade_range", rpm->rpm_filter_fade_range_hz)
    P("fc.rpm_q", rpm->rpm_filter_q) P("fc.rpm_lpf_hz", rpm->rpm_filter_lpf_hz)
    P("fc.rpm_weight1", rpm->rpm_filter_weights[0]) P("fc.rpm_weight2", rpm->rpm_filter_weights[1]) P("fc.rpm_weight3", rpm->rpm_filter_weights[2])
    P("fc.dyn_notch_count", dyn->dyn_notch_count) P("fc.dyn_notch_q", dyn->dyn_notch_q)
    P("fc.dyn_notch_min", dyn->dyn_notch_min_hz) P("fc.dyn_notch_max", dyn->dyn_notch_max_hz)
    P("fc.angle_p", a[PID_LEVEL].P) P("fc.angle_ff", a[PID_LEVEL].F) P("fc.angle_ff_smoothing", p->angle_feedforward_smoothing_ms)
    P("fc.angle_limit", p->angle_limit) P("fc.angle_earth_ref", p->angle_earth_ref)
    P("fc.horizon_strength", a[PID_LEVEL].I) P("fc.horizon_limit_sticks", a[PID_LEVEL].D)
    P("fc.horizon_limit_degrees", p->horizon_limit_degrees) P("fc.horizon_delay_ms", p->horizon_delay_ms)
    P("fc.acro_trainer_limit", p->acro_trainer_angle_limit) P("fc.acro_trainer_gain", p->acro_trainer_gain)
    P("fc.acro_trainer_lookahead", p->acro_trainer_lookahead_ms)
    P("fc.launch_throttle", p->launchControlThrottlePercent) P("fc.launch_gain", p->launchControlGain) P("fc.launch_angle_limit", p->launchControlAngleLimit)
    P("fc.looptime_khz", sampleUs = lrintf(1000 / v); v) P("fc.pid_denom", denom)
    P("rates.type", r->rates_type) AXES("rates.rc_", r->rcRates) AXES("rates.super_", r->rates) AXES("rates.expo_", r->rcExpo)
    AXES("rates.limit_", r->rate_limit)
    P("rates.thr_mid", r->thrMid8) P("rates.thr_expo", r->thrExpo8) P("rates.thr_hover", r->thrHover8)
    P("rates.thr_limit_type", r->throttle_limit_type) P("rates.thr_limit_pct", r->throttle_limit_percent)
    P("rx.smoothing", rx->rc_smoothing) P("rx.smoothing_cutoff", rx->rc_smoothing_setpoint_cutoff)
    P("rx.smoothing_auto", rx->rc_smoothing_auto_factor_rpy = rx->rc_smoothing_auto_factor_throttle)
    P("rx.deadband", rcControlsConfigMutable()->deadband) P("rx.yaw_deadband", rcControlsConfigMutable()->yaw_deadband)
    P("veh.props_out", mixerConfigMutable()->yaw_motors_reversed) P("batt.cells", cells)
    return false;
}

static void loadParameters(const char *path)
{
    FILE *f = fopen(path, "r");
    char key[64];
    float value;
    if (!f) exit(1);
    while (fscanf(f, " %63[^=]=%f", key, &value) == 2) {
        if (!setParameter(key, value)) {
            fprintf(stderr, "not a parameter of the firmware: %s\n", key);
            exit(1);
        }
    }
    fclose(f);
}

static void boot(const char *parameters)
{
    pgResetAll();
    currentPidProfile = pidProfilesMutable(0);
    currentControlRateProfile = controlRateProfilesMutable(0);
    rxConfigMutable()->serialrx_provider = SERIALRX_CRSF;
    accelerometerConfigMutable()->accZero.values.calibrationCompleted = 1;
    assignSwitches();
    loadParameters(parameters);

    // the order of fc/init.c
    mixerInit(MIXER_QUADX);
    activePidLoopDenom = denom;
    gyro.sampleLooptime = sampleUs;
    gyro.targetLooptime = sampleUs * denom;
    gyro.gyroEnabledBitmask = 0; // gyroUpdate() takes gyro.gyroADC as it is
    gyro.gyroDebugMode = DEBUG_NONE;
    pidInit(currentPidProfile); // sets the loop time for the filters
    gyroInitFilters();
    initYawSpinRecovery(getMaxRcRate(FD_YAW));
    pidInit(currentPidProfile);
    mixerInitProfile();
    sensorsSet(SENSOR_GYRO | SENSOR_ACC);
    acc.dev.acc_1G = ACC_1G;
    acc.dev.acc_1G_rec = 1.0f / ACC_1G;
    acc.dev.readFn = readAcc;
    acc.dev.accAlign = CW0_DEG;
    acc.sampleRateHz = 1000;
    accInitFilters();
    setAccelerationTrims(&accelerometerConfigMutable()->accZero);
    imuConfigure(throttleCorrectionConfig()->throttle_correction_angle, throttleCorrectionConfig()->throttle_correction_value);
    imuInit();
    failsafeInit();
    failsafeReset();
    rxInit();
    initRcProcessing();
    rcControlsInit();
    failsafeStartMonitoring();
}

static float duty(float m)
{
    // steps of the digital protocol over the lowest throttle, -1 is off
    return m == 0 ? -1 : lrintf(m) - DSHOT_MIN_THROTTLE;
}

// The rate of every axis for 33 sticks from end to end, then the throttle for 41 positions above the dead travel at the bottom.
static void curves(FILE *out)
{
    ENABLE_ARMING_FLAG(ARMED);
    for (int axis = 0; axis < 3; axis++) {
        for (int k = 0; k < 33; k++) {
            rcData[axis] = rcUsToNorm(1500 + 500 * (k / 16.0f - 1));
            updateRcCommands();
            processRcCommand();
            const float rate = axis == FD_YAW ? -getSetpointRate(axis) : getSetpointRate(axis);
            fwrite(&rate, sizeof(rate), 1, out);
        }
    }
    for (int k = 0; k <= 40; k++) {
        const float low = rxConfig()->mincheck;
        rcData[THROTTLE] = rcUsToNorm(low + (2000 - low) * (k / 40.0f));
        updateRcCommands();
        mixTable(now);
        const float throttle = mixerGetThrottle();
        fwrite(&throttle, sizeof(throttle), 1, out);
    }
}

int main(int argc, char **argv)
{
    if (argc == 3) {
        FILE *out = fopen(argv[2], "wb");
        if (!out) return 1;
        boot(argv[1]);
        curves(out);
        return fclose(out);
    }
    if (argc < 7) return 1;
    FILE *recording = fopen(argv[2], "rb"), *rows = fopen(argv[5], "wb"), *events = fopen(argv[6], "w");
    if (!recording || !rows || !events) return 1;
    const int first = atoi(argv[3]), every = atoi(argv[4]);
    // to tell rounding noise from mistakes: how much does the answer move when the input does, by a few parts in ten million
    const float nudge = getenv("BFREF_NUDGE") ? 1 + atof(getenv("BFREF_NUDGE")) : 1;
    boot(argv[1]);

    timeUs_t lastAttitude = now - sampleUs, lastAcc = lastAttitude, lastFailsafe = lastAttitude, lastBattery = 0;
    int lastState = -1;
    uint32_t lastBlock = 0;
    for (int n = 0; fread(&in, sizeof(in), 1, recording) == 1; n++, now += sampleUs) {
        if (n == 0) {
            // the attitude task has been running since boot
            readAcc(&acc.dev);
            for (int axis = 0; axis < 3; axis++) {
                accelerationRuntime.accFilter[axis].state = accelerationRuntime.accFilter[axis].state1 = acc.dev.ADCRaw[axis];
            }
            accUpdate(now);
            imuUpdateAttitude(lastAttitude);
        }
        if ((in.flags & NEW_PACKET) && (in.flags & LINK)) frameWaiting = true;
        rxFrameCheck(now, sampleUs);
        if (rxUpdateCheck(now, sampleUs) && processRx(now)) {
            processRxModes(now);
            updateRcCommands();
            updateArmingStatus();
        }
        if (now - lastFailsafe >= 10000) {
            lastFailsafe = now;
            failsafeCheckDataFailurePeriod();
            failsafeUpdateState();
        }
        if (now - lastBattery >= 5000) {
            lastBattery = now;
            batteryTask();
        }
        gyro.gyroADC[FD_ROLL] = in.gyro[0] * nudge;
        gyro.gyroADC[FD_PITCH] = in.gyro[1] * nudge;
        gyro.gyroADC[FD_YAW] = -in.gyro[2] * nudge;
        taskGyroSample(now);
        if (gyroFilterReady()) taskFiltering(now);
        if (now - lastAcc >= 1000) {
            lastAcc = now;
            accUpdate(now);
        }
        if ((timeDelta_t)(now - lastAttitude) >= attitudePeriod) {
            lastAttitude = now;
            imuUpdateAttitude(now);
        }
        if (pidLoopReady()) taskMainPidLoop(now);

        const int state = !!ARMING_FLAG(ARMED) | isCrashFlipModeActive() << 1 | isLaunchControlActive() << 2;
        const uint32_t block = getArmingDisableFlags();
        if (state != lastState || block != lastBlock) {
            fprintf(events, "%d %d %x\n", n, state, block);
            lastState = state;
            lastBlock = block;
        }
        if (n >= first && (n - first) % every == 0) {
            const float row[] = {
                gyro.gyroADCf[0], gyro.gyroADCf[1], -gyro.gyroADCf[2],
                pidGetPreviousSetpoint(0), pidGetPreviousSetpoint(1), -pidGetPreviousSetpoint(2),
                pidData[0].P, pidData[1].P, -pidData[2].P,
                pidData[0].I, pidData[1].I, -pidData[2].I,
                pidData[0].D, pidData[1].D, -pidData[2].D,
                pidData[0].F, pidData[1].F, -pidData[2].F,
                duty(motor[0]), duty(motor[1]), duty(motor[2]), duty(motor[3]),
                mixerGetThrottle(),
                attitude.values.roll / 10.0f, attitude.values.pitch / 10.0f, attitude.values.yaw / 10.0f,
            };
            fwrite(row, sizeof(row), 1, rows);
        }
    }
    return 0;
}
