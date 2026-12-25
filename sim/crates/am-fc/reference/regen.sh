#!/bin/bash
# Writes the answers in tests/golden afresh with the original C code. A new case only has to be added to tests/golden.rs before.
# usage: regen.sh <Betaflight 2026.12.2 checkout> [record]
# With "record" the flight in flight.bin is flown anew as well, by the present state of the port.
set -e
bf=$(readlink -f "$1")
here=$(dirname "$(readlink -f "$0")")
root=$(readlink -f "$here/../../../..")
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

defines="-DUNIT_TEST"
for f in ITERM_RELAX RC_SMOOTHING_FILTER LAUNCH_CONTROL FEEDFORWARD ACRO_TRAINER D_MAX DYN_LPF DYN_IDLE THRUST_LINEARIZATION THROTTLE_BOOST \
    YAW_SPIN_RECOVERY ACC DSHOT DSHOT_TELEMETRY RPM_FILTER DYN_NOTCH_FILTER BATTERY_VOLTAGE_SAG_COMPENSATION ALTITUDE_HOLD; do
    defines="$defines -DUSE_$f"
done
# a header of a library that the checkout does not contain, nothing in it is used
mkdir -p "$tmp/stub/common"
: > "$tmp/stub/common/mavlink.h"
# no fused multiply and add: neither the Rust build nor wasm uses it
cc="clang -c -O2 -ffp-contract=off -std=gnu11 -w $defines -I$tmp/stub -I$bf/src/test/unit -I$bf/src/main -I$bf/src/platform/common -I$bf/src/platform/common/stm32"
for f in flight/{pid,pid_init,mixer,mixer_init,rpm_filter,dyn_notch_filter,imu,failsafe} \
    common/{filter,maths,vector,sdft,pwl,sensor_alignment,bitarray,crc} \
    sensors/{gyro,boardalignment,acceleration,acceleration_init} \
    fc/{rc,controlrate_profile,runtime_config,core,rc_controls,rc_modes} rx/rx pg/{pg,rx,dyn_notch,rpm_filter}; do
    $cc "$bf/src/main/$f.c" -o "$tmp/${f//\//_}.o"
done
$cc "$here/bfref.c" -o "$tmp/bfref.o"
# names that the linker makes __start_ and __stop_ symbols for, in place of the firmware's linker script
for o in "$tmp"/*.o; do
    objcopy --rename-section .pg_registry=pg_registry --rename-section .pg_resetdata=pg_resetdata "$o"
done
sections=""
for s in pg_registry pg_resetdata; do
    sections="$sections,--defsym=__${s}_start=__start_$s,--defsym=__${s}_end=__stop_$s"
done
# the rest of the firmware is never called
clang -no-pie -Wl,--unresolved-symbols=ignore-all "$tmp"/*.o "-Wl$sections" -lm -o "$tmp/bfref"

mkdir "$tmp/work"
run() {
    BFREF=$tmp/bfref BFREF_TMP=$tmp/work node "$root/tools/cargo.mjs" test --release -p am-fc --test golden -- --ignored --exact "$1"
}
cd "$root"
[ "$2" != record ] || run record_flight
run regenerate
