import { appendFileSync } from 'node:fs';
import { it } from 'vitest';
import { checkCompatibility, computeLayout, PRESETS } from '../src/drone';
import { centreBattery } from '../src/ui/garage/lib/fix';
const out = (...x: unknown[]) => appendFileSync('.cache/polish/workshop/zz.txt', x.join(' ') + '\n');
it('cg', () => { for (const d of PRESETS) { const l = computeLayout(d); const z = l.cg[2] - l.motors.reduce((a, m) => a + m[1], 0) / 4; out(d.id.padEnd(20), 'cg behind motors', z.toFixed(1), 'mm, offset', d.battery_offset_mm[0], 'centred at', centreBattery(d), checkCompatibility(d).map((i) => i.text.en).join('; ')); } });
