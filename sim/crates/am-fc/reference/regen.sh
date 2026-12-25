#!/bin/bash
# Prints src/golden/loop.txt afresh with the original C code. The scenarios are the "# " lines of the present file, a new one only
# needs its header line before this runs. usage: regen.sh <Betaflight 2026.12 checkout> [print a row every so many steps]
set -e
bf=$(readlink -f "$1")
here=$(dirname "$(readlink -f "$0")")
golden=$here/../src/golden/loop.txt
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

defines="-DUNIT_TEST"
for f in ITERM_RELAX RC_SMOOTHING_FILTER LAUNCH_CONTROL FEEDFORWARD ACRO_TRAINER D_MAX DYN_LPF DYN_IDLE THRUST_LINEARIZATION THROTTLE_BOOST \
    YAW_SPIN_RECOVERY ACC DSHOT DSHOT_TELEMETRY RPM_FILTER DYN_NOTCH_FILTER BATTERY_VOLTAGE_SAG_COMPENSATION ALTITUDE_HOLD; do
    defines="$defines -DUSE_$f"
done
# no fused multiply and add: neither the Rust build nor wasm uses it
cc="gcc -c -O2 -ffp-contract=off -std=gnu11 -w $defines -I$bf/src/test/unit -I$bf/src/main -I$bf/src/platform/common -I$bf/src/platform/common/stm32"
for f in flight/{pid,pid_init,mixer,mixer_init,rpm_filter,dyn_notch_filter,imu} common/{filter,maths,vector,sdft,pwl} sensors/gyro \
    fc/{rc,controlrate_profile,runtime_config}; do
    $cc "$bf/src/main/$f.c" -o "$tmp/$(basename "$f").o"
done
# the reset functions of two parameter groups are static
objcopy --globalize-symbol=pgResetFn_gyroConfig "$tmp/gyro.o"
objcopy --globalize-symbol=pgResetFn_mixerConfig "$tmp/mixer_init.o"
$cc "$here/bfref.c" -o "$tmp/bfref.o"
# the rest of the firmware is never called
gcc -no-pie -Wl,--unresolved-symbols=ignore-all "$tmp"/*.o -lm -o "$tmp/bfref"

defaults=$(sed -n 's/^defaults //p' "$golden")
{
    echo "defaults $defaults"
    grep '^# ' "$golden" | while read -r _ scenario; do
        "$tmp/bfref" "$defaults" "$scenario" "${2:-800}"
    done
} > "$tmp/loop.txt"
cp "$tmp/loop.txt" "$golden"
