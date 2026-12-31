// Everything about a build that is not a part from the shelf: where the battery sits, where the camera looks, how the props turn, colours, and the physical numbers for experts.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { decimalComma, L, lang, t } from '../../../core/i18n';
import type { DroneAppearance, DroneConfig, L10n } from '../../../core/types';
import { computeLayout, DEFAULT_APPEARANCE, hasPart, part, toSimParams, type Layout, type MotorSpec } from '../../../drone';
import { PARAM_DEFS, P, type ParamDef, type ParamKey } from '../../../sim/gen';
import { Button, ColorField, Icon, NumberField, SegmentedControl, Slider, TextField, Toggle } from '../../kit';
import { speed } from '../../lib/format';
import { centreBattery } from '../lib/fix';
import { parseNum } from '../lib/num';
import { edit, performanceOf } from '../state';

// ───────────────────────── battery

function Side({ l }: { l: Layout }) {
  // Side view in millimetres, nose to the left. Everything comes from the mass model, so the marker is where the simulator balances the drone.
  const all = [...l.motors.map(([, z]) => z - l.propRadius), ...l.motors.map(([, z]) => z + l.propRadius), l.battery_.pos[2] - l.battery_.size[2] / 2, l.battery_.pos[2] + l.battery_.size[2] / 2, l.camera_.pos[2] - l.camera_.size];
  const x0 = Math.min(...all) - 8, x1 = Math.max(...all) + 8, high = Math.max(l.propY + 10, l.battery_.pos[1] + l.battery_.size[1] / 2, l.camera_.pos[1] + l.camera_.size) + 8, low = Math.min(l.bellyY, l.battery_.pos[1] - l.battery_.size[1] / 2) - 10, w = x1 - x0, h = high - low;
  const mid = l.motors.reduce((a, m) => a + m[1], 0) / 4, zs = [...new Set(l.motors.map((m) => Math.round(m[1])))], off = l.cg[2] - mid, bad = Math.abs(off) > l.frame.wheelbase_mm * 0.045;
  const Y = (y: number) => high - y, box = (z: number, y: number, len: number, hh: number) => ({ x: z - len / 2, y: Y(y + hh / 2), width: len, height: hh }), u = w / 300;
  return (
    <svg class="g-side" viewBox={`${x0} 0 ${w} ${h + 26 * u}`} role="img" aria-label={t(L('Side view with the centre of gravity', 'Ağırlık merkezini gösteren yan görünüş'))}>
      <g class="body">
        <rect {...box((l.zFront + l.zBack) / 2, (l.bellyY + l.topPlateTop) / 2, l.zBack - l.zFront, l.topPlateTop - l.bellyY)} rx={2} />
        {zs.map((z) => <rect key={`a${z}`} x={Math.min(z, (l.zFront + l.zBack) / 2)} y={Y(0)} width={Math.abs(z - (l.zFront + l.zBack) / 2)} height={-l.armBottom || 5} />)}
        <rect {...box(l.camera_.pos[2], l.camera_.pos[1], l.camera_.size, l.camera_.size)} rx={2} transform={`rotate(${l.camera_.tilt} ${l.camera_.pos[2]} ${Y(l.camera_.pos[1])})`} />
      </g>
      <g class="motor">{zs.map((z) => <rect key={z} {...box(z, l.motorDim.height / 2, l.motorDim.od, l.motorDim.height)} rx={1.5} />)}</g>
      <g class="prop">{zs.map((z) => <path key={z} d={`M${z - l.propRadius} ${Y(l.propY)}H${z + l.propRadius}`} stroke-width={1.6 * u} />)}</g>
      <rect class="pack" {...box(l.battery_.pos[2], l.battery_.pos[1], l.battery_.size[2], l.battery_.size[1])} rx={2} />
      <path class="centre" d={`M${mid} ${Y(l.propY) - 6 * u}V${h}`} stroke-width={1 * u} stroke-dasharray={`${4 * u} ${3 * u}`} />
      <g class={bad ? 'cg bad' : 'cg'} transform={`translate(${l.cg[2]} ${Y(l.cg[1])})`}><circle r={7 * u} /><path d={`M0 0V${-7 * u}A${7 * u} ${7 * u} 0 0 1 ${7 * u} 0ZM0 0V${7 * u}A${7 * u} ${7 * u} 0 0 1 ${-7 * u} 0Z`} /></g>
      <text x={x0 + 4} y={h + 18 * u} font-size={10 * u}>{t(L('Nose', 'Burun'))}</text><text x={x1 - 4} y={h + 18 * u} font-size={10 * u} text-anchor="end">{t(L('Tail', 'Kuyruk'))}</text>
    </svg>
  );
}
export function BatterySetup({ drone }: { drone: DroneConfig }) {
  const l = computeLayout(drone), off = Math.round(l.cg[2] - l.motors.reduce((a, m) => a + m[1], 0) / 4), [z, up] = drone.battery_offset_mm, best = useMemo(() => centreBattery(drone), [drone.parts, drone.battery_mount, up]);
  const whoop = l.frame.design.build === 'whoop';
  return (
    <div class="g-setup">
      <Side l={l} />
      <p class="g-say">{Math.abs(off) < 1 ? t(L('Balanced. All four motors carry the same.', 'Dengede. Dört motor da aynı yükü taşıyor.')) : off > 0 ? t(L('{n} mm tail heavy. The rear motors work harder and the nose rises when you punch the throttle.', '{n} mm kuyruk ağır. Arka motorlar daha çok çalışır, gaza yüklenince burun kalkar.'), { n: off }) : t(L('{n} mm nose heavy. The front motors work harder and the nose dips when you punch the throttle.', '{n} mm burun ağır. Ön motorlar daha çok çalışır, gaza yüklenince burun düşer.'), { n: -off })}</p>
      <Slider label={t(L('Position', 'Konum'))} value={z} min={-60} max={60} step={1} default={0} unit="mm" ends={[t(L('Forward', 'Öne')), t(L('Back', 'Geriye'))]} onChange={(v) => edit((d) => ({ ...d, battery_offset_mm: [v, d.battery_offset_mm[1]] }), 'pack-z')} />
      {best !== z && <Button size="s" class="g-start" onClick={() => edit((d) => ({ ...d, battery_offset_mm: [best, d.battery_offset_mm[1]] }))}>{t(L('Balance it', 'Dengele'))}</Button>}
      {!whoop && <SegmentedControl label={t(L('Mount', 'Montaj'))} options={[{ value: 'top', label: t(L('On top', 'Üstte')), hint: t(L('Protected in a crash, and the normal place on a freestyle quad.', 'Çarpışmada korunur, freestyle drone’da alışılmış yer.')) }, { value: 'bottom', label: t(L('Underneath', 'Altta')), hint: t(L('Closer to the prop plane, rolls more evenly. Needs skids.', 'Pervane düzlemine yakın, daha dengeli roll atar. Ayak ister.')) }]} value={drone.battery_mount} onChange={(v) => edit((d) => ({ ...d, battery_mount: v }))} />}
      <Slider label={t(L('Spacer', 'Takoz'))} hint={t(L('Foam or a TPU mount between frame and pack.', 'Gövde ile batarya arasındaki sünger veya TPU parça.'))} value={up} min={0} max={20} step={1} default={0} unit="mm" onChange={(v) => edit((d) => ({ ...d, battery_offset_mm: [d.battery_offset_mm[0], v] }), 'pack-y')} />
    </div>
  );
}

// ───────────────────────── camera

/** What the goggles show at a given pitch of the drone: horizon, ground and a line of gates in the right perspective. */
function Goggles({ tilt, fov, lean, aspect }: { tilt: number; fov: number; lean: number; aspect: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!, draw = () => {
      const dpr = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
      if (!w) return;
      c.width = w * dpr; c.height = h * dpr;
      const g = c.getContext('2d')!; g.scale(dpr, dpr);
      // FPV lenses are close to equidistant: the angle grows evenly from the centre, so wide lenses bend straight lines.
      const half = Math.hypot(w, h) / 2, f = half / (fov / 2 * Math.PI / 180), up = (tilt - lean) * Math.PI / 180, cs = Math.cos(up), sn = Math.sin(up);
      const P3 = (x: number, y: number, z: number): [number, number, boolean] => { const fw = z * cs + y * sn, uy = y * cs - z * sn, r = Math.hypot(x, uy), a = Math.atan2(r, fw), k = r > 1e-6 ? a * f / r : 0; return [w / 2 + x * k, h / 2 - uy * k, a < 1.7]; };
      g.fillStyle = '#87a6b8'; g.fillRect(0, 0, w, h);
      const line = (pts: [number, number, number][], close = false) => { g.beginPath(); let pen = false; for (const p of pts) { const [x, y, ok] = P3(...p); if (!ok) { pen = false; continue; } if (pen) g.lineTo(x, y); else g.moveTo(x, y); pen = true; } if (close) g.closePath(); };
      const eye = 2.2;
      // Ground: everything below the horizon line, found on a ring far away.
      const ring: [number, number, number][] = []; for (let i = -60; i <= 60; i++) { const a = i / 60 * Math.PI * 0.62; ring.push([Math.sin(a) * 4000, 0, Math.cos(a) * 4000]); }
      line(ring); g.lineTo(w * 2, h * 3); g.lineTo(-w, h * 3); g.closePath(); g.fillStyle = '#5d6f4c'; g.fill();
      g.strokeStyle = 'rgb(255 255 255 / .16)'; g.lineWidth = 1;
      for (let x = -40; x <= 40; x += 5) { const pts: [number, number, number][] = []; for (let z = -2; z < 160; z += z < 20 ? 1 : 8) pts.push([x, -eye, z]); line(pts); g.stroke(); }
      for (let z = 0; z < 120; z += 5) { const pts: [number, number, number][] = []; for (let x = -40; x <= 40; x += 2) pts.push([x, -eye, z]); line(pts); g.stroke(); }
      for (const [x, z] of [[1.5, 46], [-1.5, 27], [0, 12]] as const) {
        const a = 0.9, top = 2.0, pts: [number, number, number][] = []; const seg = (x0: number, y0: number, x1: number, y1: number) => { for (let i = 0; i <= 10; i++) pts.push([x + x0 + (x1 - x0) * i / 10, y0 + (y1 - y0) * i / 10, z]); };
        seg(-a, -eye, -a, top - eye + 0.3); seg(-a, top - eye + 0.3, a, top - eye + 0.3); seg(a, top - eye + 0.3, a, -eye);
        line(pts); g.strokeStyle = '#f0503c'; g.lineWidth = Math.max(1.5, 0.22 * f / z); g.lineJoin = 'round'; g.stroke();
      }
      line(ring); g.strokeStyle = 'rgb(255 255 255 / .75)'; g.lineWidth = 1; g.stroke();
      g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(w / 2 - 9, h / 2); g.lineTo(w / 2 - 3, h / 2); g.moveTo(w / 2 + 3, h / 2); g.lineTo(w / 2 + 9, h / 2); g.stroke();
    };
    draw(); const ro = new ResizeObserver(draw); ro.observe(c); return () => ro.disconnect();
  }, [tilt, fov, lean]);
  return <canvas ref={ref} style={{ aspectRatio: String(aspect) }} role="img" aria-label={t(L('Goggles picture', 'Gözlük görüntüsü'))} />;
}
/** Speed at which a forward lean is in balance, in m/s: the drag of the body, and for ducts the air they have to turn around. */
export function speedAtLean(deg: number, p: Float32Array): number {
  const a = Math.min(deg, 80) * Math.PI / 180, w = p[P['veh.mass']] * 9.81, d = p[P['prop.diameter']], area = p[P['aero.cda_z']] * Math.cos(a) + p[P['aero.cda_y']] * Math.sin(a);
  const k2 = 1.225 * area / (2 * w) * 0.86, k1 = p[P['prop.duct']] / (2 * Math.sqrt(w / (2 * 1.225 * Math.PI * d * d)));
  return (Math.sqrt(k1 * k1 + 4 * k2 * Math.tan(a)) - k1) / (2 * k2);
}
export function CameraSetup({ drone }: { drone: DroneConfig }) {
  const tilt = drone.camera_tilt_deg, perf = performanceOf(drone), l = computeLayout(drone), params = useMemo(() => toSimParams(drone), [drone.parts, drone.overrides, drone.battery_mount, drone.battery_offset_mm]), v = Math.min(perf?.max_speed_ms ?? Infinity, speedAtLean(tilt, params)) * 3.6, aspect = l.camera.aspect === '16:9' ? 16 / 9 : 4 / 3;
  return (
    <div class="g-setup">
      <div class="g-goggles">
        <figure><Goggles tilt={tilt} fov={drone.camera_fov_deg} lean={0} aspect={aspect} /><figcaption>{t(L('Hovering', 'Havada asılı'))}</figcaption></figure>
        <figure><Goggles tilt={tilt} fov={drone.camera_fov_deg} lean={tilt} aspect={aspect} /><figcaption>{tilt > 2 ? t(L('Straight ahead at {v}', '{v} ile düz gidiş'), { v: speed(v) }) : t(L('Straight ahead', 'Düz gidiş'))}</figcaption></figure>
      </div>
      <Slider label={t(L('Camera tilt', 'Kamera açısı'))} hint={tilt < 20 ? t(L('Slow flying, filming and learning.', 'Yavaş uçuş, çekim ve öğrenme için.')) : tilt < 36 ? t(L('Freestyle. Comfortable at medium speed.', 'Freestyle. Orta hızda rahat.')) : t(L('Race. Below this speed you look into the sky.', 'Yarış. Bu hızın altında gökyüzüne bakarsın.'))} value={tilt} min={0} max={65} step={1} unit="°" onChange={(x) => edit((d) => ({ ...d, camera_tilt_deg: x }), 'tilt')} />
      <Slider label={t(L('Field of view', 'Görüş açısı'))} hint={t(L('Measured corner to corner. Wider feels faster and shows more of the gate next to you.', 'Köşeden köşeye. Geniş açı daha hızlı hissettirir, yanındaki kapıyı daha çok gösterir.'))} value={drone.camera_fov_deg} min={90} max={170} step={1} default={l.camera.fov_deg} unit="°" onChange={(x) => edit((d) => ({ ...d, camera_fov_deg: x }), 'fov')} />
    </div>
  );
}

// ───────────────────────── prop direction

function Spin({ out }: { out: boolean }) {
  // Motors in Betaflight order: rear right, front right, rear left, front left. The flag is clockwise seen from above.
  const m: [number, number, boolean][] = [[72, 76, !out], [72, 24, out], [28, 76, out], [28, 24, !out]];
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <path class="arm" d="M28 24 72 76M72 24 28 76" /><rect class="hull" x="42" y="32" width="16" height="38" rx="3" /><path class="nose" d="M50 21l5 7H45z" />
      {m.map(([x, y, cw], i) => { const a = cw ? [-150, 100] : [-30, -280], p = (d: number) => `${x + 16 * Math.cos(d * Math.PI / 180)} ${y + 16 * Math.sin(d * Math.PI / 180)}`, end = a[1], tip = (end + (cw ? 90 : -90)) * Math.PI / 180, [ex, ey] = p(end).split(' ').map(Number); return (
        <g key={i} class="rotor"><path d={`M${p(a[0])}A16 16 0 1 ${cw ? 1 : 0} ${p(end)}`} /><path class="tip" d={`M${ex + 6 * Math.cos(tip)} ${ey + 6 * Math.sin(tip)}L${ex - 4 * Math.sin(tip)} ${ey + 4 * Math.cos(tip)}L${ex + 4 * Math.sin(tip)} ${ey - 4 * Math.cos(tip)}Z`} /></g>); })}
    </svg>
  );
}
export function DirectionSetup({ drone }: { drone: DroneConfig }) {
  const o = [
    { out: true, name: L('Props out', 'Dışa dönüş'), text: L('Blades leave the nose outwards: dirt and branches fly away from the camera, and it keeps its yaw in hard corners.', 'Kanatlar burundan dışarı döner: çamur ve dal kameradan uzağa gider, sert virajda yaw’ı daha iyi tutar.') },
    { out: false, name: L('Props in', 'İçe dönüş'), text: L('The Betaflight default. Smoother air over the body, but it throws grass at the lens.', 'Betaflight varsayılanı. Gövde üstünde daha sakin hava, ama çimi merceğe fırlatır.') },
  ];
  return <div class="g-setup g-spin" role="radiogroup" aria-label={t(L('Prop direction', 'Pervane yönü'))}>{o.map((x) => <button key={x.name.en} type="button" role="radio" aria-checked={drone.props_out === x.out} onClick={() => edit((d) => (d.props_out === x.out ? d : { ...d, props_out: x.out }))}><Spin out={x.out} /><span><b>{t(x.name)}</b>{t(x.text)}</span></button>)}</div>;
}

// ───────────────────────── look

const VIVID = ['#f0503c', '#ff8b3d', '#ffc629', '#43c07c', '#29c4ff', '#3a7bff', '#b06cff', '#ff4f9a'], METAL = ['#17181b', '#3d4249', '#8b8f98', '#d8dade', '#b02a30', '#2c4f9e', '#c0762b', '#a78434'], PROP = ['#d8e4ea', '#17181b', ...VIVID], TPU = ['#17181b', '#f2f3f5', ...VIVID];
/** The default motor colour stands for the bell as its maker delivers it, a real black is a hair lighter. */
const AS_MADE = DEFAULT_APPEARANCE.motor_color, BLACK = '#16171a';
export function bellColorOf(d: DroneConfig): string { const c = d.appearance.motor_color.toLowerCase(); return c === AS_MADE && hasPart(d.parts.motor) ? part<MotorSpec>(d.parts.motor).design.bell_color.toLowerCase() : c; }
export function LookSetup({ drone }: { drone: DroneConfig }) {
  const a = drone.appearance, set = (p: Partial<DroneAppearance>, key?: string) => edit((d) => ({ ...d, appearance: { ...d.appearance, ...p } }), key);
  const l = computeLayout(drone), whoop = l.frame.design.build === 'whoop', color = (k: keyof DroneAppearance & `${string}_color`, label: L10n, sw: string[]) => <ColorField label={t(label)} value={a[k]} swatches={sw} onChange={(v) => set({ [k]: v }, k)} />;
  const made = l.motor.design.bell_color.toLowerCase();
  return (
    <div class="g-setup">
      {!whoop && <SegmentedControl label={t(L('Carbon', 'Karbon'))} value={a.carbon_finish} onChange={(v) => set({ carbon_finish: v })} options={[{ value: 'matte', label: t(L('Matte twill', 'Mat dokuma')) }, { value: 'gloss', label: t(L('Gloss', 'Parlak')) }, { value: 'forged', label: t(L('Forged', 'Dövme')) }]} />}
      {color('frame_color', whoop ? L('Frame', 'Gövde') : L('Anodised parts', 'Eloksal parçalar'), [METAL[0], METAL[2], ...VIVID])}
      {color('arm_color', whoop ? L('Ducts', 'Halkalar') : L('Carbon tint', 'Karbon tonu'), ['#2a2b2e', '#17181b', '#3b4148', '#3a2320', '#1d2a3c', '#24352a', ...(whoop ? ['#f2f3f5', '#ff8a2b'] : [])])}
      {color('prop_color', L('Props', 'Pervaneler'), PROP)}
      <ColorField label={t(L('Motor bells', 'Motor çanları'))} names={{ [made]: t(L('Factory', 'Fabrika')) }} hint={bellColorOf(drone) === made ? t(L('Factory colour', 'Fabrika rengi')) : undefined} value={bellColorOf(drone)} swatches={[made, ...(parseInt(made.slice(1, 3), 16) > 0x2a ? [BLACK] : []), ...METAL.slice(1).filter((c) => c !== made)]} onChange={(v) => set({ motor_color: v === made ? AS_MADE : v === AS_MADE ? BLACK : v }, 'motor_color')} />
      {color('tpu_color', L('TPU prints', 'TPU baskılar'), TPU)}
      {color('strap_color', L('Battery strap', 'Batarya kayışı'), TPU)}
      <SegmentedControl label={t(L('Canopy', 'Kabuk'))} value={a.canopy} onChange={(v) => set({ canopy: v })} options={[{ value: 'none', label: t(L('None', 'Yok')) }, { value: 'low', label: t(L('Low', 'Alçak')) }, { value: 'full', label: t(L('Full', 'Tam')) }]} />
      <SegmentedControl label={t(L('LEDs', 'LED’ler'))} size="s" value={a.led_mode} onChange={(v) => set({ led_mode: v })} hint={t(L('Seen on LED strips and arm lights from the extras shelf.', 'Ekstralardaki LED şeritlerinde ve kol ışıklarında görünür.'))} options={[{ value: 'off', label: t(L('Off', 'Kapalı')) }, { value: 'solid', label: t(L('Solid', 'Sabit')) }, { value: 'blink', label: t(L('Blink', 'Flaş')) }, { value: 'throttle', label: t(L('Throttle', 'Gaz')) }, { value: 'rainbow', label: t(L('Rainbow', 'Gökkuşağı')) }]} />
      {a.led_mode !== 'off' && a.led_mode !== 'rainbow' && color('led_color', L('LED colour', 'LED rengi'), ['#ffffff', ...VIVID])}
    </div>
  );
}

// ───────────────────────── expert values

const GROUPS: { id: string; label: L10n; re: RegExp }[] = [
  { id: 'veh', label: L('Mass and inertia', 'Kütle ve atalet'), re: /^veh\.(mass|i_|motor_tilt)/ }, { id: 'motor', label: L('Motor', 'Motor'), re: /^motor\./ }, { id: 'esc', label: L('ESC', 'ESC'), re: /^esc\./ }, { id: 'prop', label: L('Prop', 'Pervane'), re: /^prop\./ },
  { id: 'batt', label: L('Battery', 'Batarya'), re: /^batt\.(cells|capacity|r_cell|chem)/ }, { id: 'aero', label: L('Drag', 'Sürükleme'), re: /^aero\./ }, { id: 'imu', label: L('Gyro and vibration', 'Gyro ve titreşim'), re: /^imu\./ }, { id: 'geo', label: L('Motor positions', 'Motor konumları'), re: /^veh\.m\d/ }, { id: 'col', label: L('Collision', 'Çarpışma'), re: /^col\./ },
];
const TR: Partial<Record<ParamKey, string>> = {
  'veh.mass': 'Bataryayla toplam ağırlık', 'veh.i_pitch': 'Pitch ataleti', 'veh.i_yaw': 'Yaw ataleti', 'veh.i_roll': 'Roll ataleti', 'veh.motor_tilt': 'Motorların öne eğimi', 'motor.kv': 'Motor KV değeri', 'motor.r': '25 °C’de fazlar arası direnç', 'motor.i0': 'Boşta akım', 'motor.i0_v': 'Boşta akım ölçüm voltajı', 'motor.j': 'Rotor (çan) ataleti', 'motor.i_max': 'Tepe akım sınırı', 'motor.poles': 'Mıknatıs sayısı', 'motor.mass': 'Motor kütlesi, ısınma için', 'motor.k_cool': 'Hover hava akımında soğuma',
  'esc.i_max': 'ESC akım sınırı', 'esc.r_on': 'MOSFET ve kablo direnci', 'esc.pwm_khz': 'PWM frekansı', 'esc.latency_us': 'Komuttan motora gecikme', 'esc.braking': 'Aktif frenleme', 'prop.diameter': 'Çap', 'prop.pitch': 'Geometrik hatve', 'prop.blades': 'Kanat sayısı', 'prop.chord': 'Ortalama kord', 'prop.mass': 'Kütle', 'prop.j': 'Dönme ataleti', 'prop.ct_scale': 'Kanat modeli üstüne itki kalibrasyonu', 'prop.cq_scale': 'Tork kalibrasyonu', 'prop.stiffness': 'Kanat sertliği', 'prop.duct': 'Halka etkisi, 0 açık pervane, 1 tam halkalı',
  'batt.cells': 'Seri hücre sayısı', 'batt.capacity_ah': 'Kapasite', 'batt.r_cell': '25 °C’de hücre başına direnç', 'batt.chem': 'Kimya: 0 LiPo, 1 LiHV, 2 Li-ion', 'aero.cda_x': 'Yandan sürükleme alanı', 'aero.cda_y': 'Üstten sürükleme alanı', 'aero.cda_z': 'Önden sürükleme alanı', 'aero.cp_y': 'Basınç merkezi, ağırlık merkezinin üstünde', 'aero.cp_z': 'Basınç merkezi, ağırlık merkezinin gerisinde', 'aero.rot_drag': 'Gövdenin dönme sürüklemesi',
  'imu.noise_dps': 'Sensör bandında gyro gürültüsü', 'imu.vibration': 'Gyroya ulaşan motor ve pervane titreşimi', 'imu.frame_res_hz': 'Kol rezonans frekansı', 'imu.frame_damp': 'Kol rezonansı sönüm oranı', 'col.half_x': 'Pervaneler veya koruma dahil yarım genişlik', 'col.half_y': 'Gövde yarım yüksekliği', 'col.half_z': 'Pervaneler veya koruma dahil yarım uzunluk', 'col.body_top': 'En yüksek katı nokta', 'col.body_bottom': 'En alçak katı nokta', 'col.guards': 'Pervaneler korumalı', 'col.restitution': 'Gövdenin sekmesi', 'col.friction': 'Gövdenin sürtünmesi', 'col.toughness': 'Pervane ve kolların çarpışma dayanımı',
};
const EN: Partial<Record<ParamKey, string>> = { 'veh.mass': 'Ready to fly weight with battery', 'veh.i_pitch': 'Pitch inertia', 'veh.i_yaw': 'Yaw inertia', 'veh.i_roll': 'Roll inertia' };
const unitOf = (u: string) => (u === 'enum' ? undefined : u === 'deg' ? '°' : u === 'us' ? 'µs' : u === 'C' ? '°C' : u.replace(/\bm2\b/g, 'm²').replace(/ohm/, 'Ω').replace(/ m²/, '·m²'));
const describe = (d: ParamDef): string => {
  if (lang.value !== 'tr') { const en = EN[d.key as ParamKey] ?? d.desc; return t({ en, tr: en }); }
  const m = /^veh\.m(\d)_([xyz])$/.exec(d.key);
  if (m) return `Motor ${+m[1] + 1} (${['arka sağ', 'ön sağ', 'arka sol', 'ön sol'][+m[1]]}) ${m[2].toUpperCase()}${m[2] === 'y' ? ', ağırlık merkezinin üstünde' : m[2] === 'z' ? ', artı geride' : ', artı sağda'}`;
  return TR[d.key as ParamKey] ?? d.desc;
};
export function ExpertSetup({ drone }: { drone: DroneConfig }) {
  const [q, setQ] = useState(''), o = drone.overrides ?? {}, n = Object.keys(o).length;
  const base = useMemo(() => toSimParams({ ...drone, overrides: undefined }), [drone.parts, drone.battery_mount, drone.battery_offset_mm, drone.props_out, drone.camera_tilt_deg]);
  const set = (k: ParamKey, v: number | null) => edit((d) => { const x = { ...d.overrides }; if (v === null) delete x[k]; else x[k] = v; return { ...d, overrides: Object.keys(x).length ? x : undefined }; }, `o-${k}`);
  const words = q.trim().toLocaleLowerCase(lang.value);
  return (
    <div class="g-setup g-expert">
      <p class="g-say">{t(L('Normally these come from the parts. A value you type here wins until you reset it, whatever is fitted.', 'Bunlar normalde parçalardan gelir. Buraya yazdığın değer, sıfırlayana kadar takılı parçadan bağımsız geçerlidir.'))}</p>
      <div class="g-expert-top"><TextField label={t(L('Search', 'Ara'))} hideLabel icon="search" value={q} onChange={setQ} placeholder={t(L('Search, e.g. KV or drag', 'Ara, örneğin KV veya sürükleme'))} />{n > 0 && <Button size="s" icon="reset" onClick={() => edit((d) => ({ ...d, overrides: undefined }))}>{t(L('Reset {n}', '{n} değeri sıfırla'), { n })}</Button>}</div>
      {GROUPS.map((g) => {
        const rows = (PARAM_DEFS as readonly ParamDef[]).filter((d) => g.re.test(d.key) && (!words || `${d.key} ${describe(d)} ${d.desc} ${t(g.label)}`.toLocaleLowerCase(lang.value).includes(words)));
        const on = rows.filter((d) => o[d.key as ParamKey] !== undefined).length;
        return rows.length > 0 && (
          <details key={g.id} open={!!words || on > 0 || g.id === 'veh'}>
            <summary>{t(g.label)}{on > 0 && <span class="k-badge">{on}</span>}<Icon name="down" size={1} /></summary>
            {rows.map((d) => { const k = d.key as ParamKey, own = o[k], v = own ?? base[P[k]], from = base[P[k]]; return (
              <div key={k} class={`g-param ${own !== undefined ? 'on' : ''}`}>
                <span>{describe(d)}<small>{k}</small></span>
                {d.unit === 'bool' ? <Toggle label={describe(d)} class="g-bare" value={v > 0.5} onChange={(x) => set(k, (x ? 1 : 0) === from ? null : x ? 1 : 0)} />
                  : <NumberField size="s" label={describe(d)} value={Math.abs(v) < 0.01 && v !== 0 ? Number(v.toPrecision(4)) : Number(v.toFixed(4))} min={d.min} max={d.max} step={d.step} unit={unitOf(d.unit)} format={small} parse={parseNum} onChange={(x) => set(k, x)} />}
                <button type="button" class={`k-reset ${own === undefined ? 'k-hidden' : ''}`} aria-label={`${describe(d)}: ${t(L('from the part', 'parçadaki değer'))}`} title={t(L('From the part: {v}', 'Parçadaki değer: {v}'), { v: small(from) })} onClick={() => set(k, null)}><Icon name="reset" size={0.95} /></button>
              </div>); })}
          </details>
        );
      })}
    </div>
  );
}
const small = (v: number) => { const a = Math.abs(v); return a === 0 ? '0' : a < 0.001 ? v.toExponential(2) : String(Number(v.toPrecision(a >= 1000 ? 6 : 4))).replace('.', decimalComma() ? ',' : '.'); };
