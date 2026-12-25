// Light and air: sky, sun, haze, colours, weather, wind, sound. Everything shows at once in the scene.
import { useEffect, useRef } from 'preact/hooks';
import { L, t } from '../../core/i18n';
import type { SkyInfo } from '../../core/assets';
import type { EnvDef, L10n } from '../../core/types';
import { Button, clickSound, ColorField, Select, Slider, Toggle } from '../../ui/kit';
import { FLOODLIT, MOODS, skyName } from '../presets';
import { Glyph, Section, useEditor } from './context';

type Ambience = NonNullable<EnvDef['ambience']>[number];
const SOUNDS: Record<Ambience, L10n> = {
  meadow: L('Meadow', 'Çayır'), forest: L('Forest', 'Orman'), wind: L('Wind', 'Rüzgâr'), sea: L('Sea', 'Deniz'), river: L('River', 'Nehir'), rain: L('Rain', 'Yağmur'), city: L('City', 'Şehir'), industrial: L('Industry', 'Sanayi'), indoor: L('Hall', 'Salon'), night: L('Night', 'Gece'), crowd: L('Crowd', 'Kalabalık'),
};
const WEATHER: { value: NonNullable<EnvDef['weather']>['type']; label: L10n }[] = [
  { value: 'none', label: L('Dry', 'Yağış yok') }, { value: 'rain', label: L('Rain', 'Yağmur') }, { value: 'snow', label: L('Snow', 'Kar') }, { value: 'dust', label: L('Dust', 'Toz') }, { value: 'leaves', label: L('Leaves', 'Yaprak') },
];
const KINDS: SkyInfo['kind'][] = ['day', 'golden', 'overcast', 'dusk', 'night', 'indoor'];

/** Drops what equals the default, so that the file stays small and readable. */
const put = <T extends object, K extends keyof T>(o: T | undefined, k: K, v: T[K], neutral: T[K]): T | undefined => {
  const out = { ...o, [k]: v } as T;
  if (v === neutral) delete out[k];
  return Object.keys(out).length ? out : undefined;
};

export function EnvironmentPanel() {
  const ed = useEditor(), env = ed.history.map.value.env, stale = ed.lightStale.value, busy = ed.busy.value;
  const set = (patch: Partial<EnvDef>, label: L10n = L('Light and air', 'Işık ve hava')): void => {
    ed.edit(label, (m) => { const e = { ...m.env, ...patch }; for (const k of Object.keys(e) as (keyof EnvDef)[]) if (e[k] === undefined) delete e[k]; return { ...m, env: e }; }, { key: `env-${Object.keys(patch).join()}` });
  };
  const fog = env.fog ?? { density: 0 }, wind = env.wind ?? { x: 0, z: 0, turbulence: 0, gust: 0 }, grade = env.grade ?? {};
  const speed = Math.hypot(wind.x, wind.z), from = ((Math.atan2(-wind.x, wind.z) * 180) / Math.PI + 360) % 360;
  // Direction is where the wind comes from, like in a weather report; 0 is the far side of the map (-Z)
  const setWind = (s: number, deg: number, rest: Partial<typeof wind> = {}): void => { const a = (deg * Math.PI) / 180; set({ wind: { ...wind, ...rest, x: Math.round(-Math.sin(a) * s * 100) / 100, z: Math.round(Math.cos(a) * s * 100) / 100 } }); };
  const skies = Object.entries(ed.host.engine.assets.manifest.skies).sort((a, b) => KINDS.indexOf(a[1].kind) - KINDS.indexOf(b[1].kind));
  const isNight = (sky: string): boolean => ed.host.engine.assets.manifest.skies[sky]?.kind === 'night';
  const flood = env.floodlight, night = isNight(env.sky);
  const NO_FLOOD = { floodlight: undefined, exposure: undefined, ambient_intensity: undefined };
  const FLOOD = (): Partial<EnvDef> => ({ ...FLOODLIT, floodlight: { ...FLOODLIT.floodlight, radius: Math.min(Math.round(ed.map.bounds.radius), 400) } });
  const setFlood = (patch: Partial<NonNullable<EnvDef['floodlight']>>): void => set({ floodlight: { ...flood!, ...patch } });
  const setGrade = (k: keyof typeof grade, v: number, n: number): void => set({ grade: put<NonNullable<EnvDef['grade']>, keyof typeof grade>(env.grade, k, v, n) });
  return (
    <div class="ed-scroll">
      <Section title={t(L('Mood', 'Hava'))}><div class="ed-chips">{MOODS.filter((m) => !!m.room === !ed.map.terrain && ed.host.engine.assets.has('sky', m.env.sky)).map((m) => <button key={m.id} type="button" class="ed-chip" onClick={() => { clickSound(); ed.edit(L('Mood', 'Hava'), (map) => ({ ...map, env: { ...structuredClone(m.env), ...(m.env.floodlight ? FLOOD() : {}) } })); }}>{t(m.name)}</button>)}</div></Section>
      <Section title={t(L('Sky', 'Gökyüzü'))}>
        <div class="ed-skies">{skies.map(([id, s]) => <button key={id} type="button" aria-pressed={env.sky === id} onClick={() => { clickSound(); set({ sky: id, ...(flood && !isNight(id) ? NO_FLOOD : {}) }, L('Sky', 'Gökyüzü')); }}><SkyPicture sky={s} /><span>{t(skyName(id))}</span></button>)}</div>
        <Slider compact label={t(L('Turn the sun', 'Güneşi çevir'))} unit="°" min={0} max={360} step={1} default={0} value={env.sky_rotation ?? 0} onChange={(v) => set({ sky_rotation: v || undefined })} />
        <Slider compact label={t(L('Brightness', 'Parlaklık'))} unit="EV" min={flood ? -6 : -3} max={flood ? 0 : 3} step={0.1} default={flood ? FLOODLIT.exposure : 0} value={env.exposure ?? 0} onChange={(v) => set({ exposure: v || undefined })} />
        {!flood && <Slider compact label={t(L('Sun', 'Güneş'))} min={0} max={3} step={0.05} default={1} value={env.sun_intensity ?? 1} onChange={(v) => set({ sun_intensity: v === 1 ? undefined : v })} />}
        <Slider compact label={t(L('Sky light', 'Gök ışığı'))} min={0} max={flood ? 6 : 3} step={0.05} default={flood ? FLOODLIT.ambient_intensity : 1} value={env.ambient_intensity ?? 1} onChange={(v) => set({ ambient_intensity: v === 1 ? undefined : v })} />
        {(night || flood) && <Toggle label={night ? t(L('Stadium light', 'Stadyum ışığı')) : t(L('Key light', 'Ana ışık'))} value={!!flood} onChange={(on) => set(on ? FLOOD() : NO_FLOOD, L('Stadium light', 'Stadyum ışığı'))} />}
        {night && flood && <>
          <p class="ed-note">{t(L('Lights the whole track evenly from one side, with shadows. Lamps and masts you place only add to it.', 'Tüm pisti bir yandan eşit aydınlatır, gölge de düşürür. Koyduğun lambalar ve direkler buna eklenir.'))}</p>
          <Slider compact label={t(L('Strength (lux)', 'Güç (lüks)'))} min={5} max={150} step={5} default={FLOODLIT.floodlight.lux} value={flood.lux} onChange={(lux) => setFlood({ lux })} />
          <Slider compact label={t(L('Height of the light', 'Işığın yüksekliği'))} unit="°" min={15} max={85} step={1} default={FLOODLIT.floodlight.elevation} value={flood.elevation} onChange={(elevation) => setFlood({ elevation })} />
          <Slider compact label={t(L('Reach (m)', 'Menzil (m)'))} min={20} max={400} step={5} value={flood.radius} onChange={(radius) => setFlood({ radius })} />
        </>}
      </Section>
      <Section title={t(L('Bounced light', 'Yansıyan ışık'))}>
        <p class="ed-note">{t(busy ? L('One moment, you can go on working.', 'Bir an, sen çalışmaya devam edebilirsin.') : stale ? L('You changed the map since the light was calculated. Shadows are correct, indirect light is old.', 'Işık hesaplandıktan sonra haritayı değiştirdin. Gölgeler doğru, dolaylı ışık eski.') : L('Indirect light matches the map.', 'Dolaylı ışık haritayla uyumlu.'))}</p>
        <Button block variant={stale ? 'primary' : 'solid'} disabled={!!busy} onClick={() => { void ed.stage.bake(); }}>{t(L('Calculate the light', 'Işığı hesapla'))}</Button>
      </Section>
      <Section id="e-air" title={t(L('Haze', 'Pus'))}>
        <Slider compact label={t(L('Density', 'Yoğunluk'))} min={0} max={1} step={0.01} value={fogTo(fog.density)} onChange={(v) => set({ fog: v ? { ...fog, density: fogFrom(v) } : undefined })} />
        {fog.density > 0 && <>
          <Slider compact label={t(L('Hugs the ground', 'Yere çöker'))} min={0} max={0.2} step={0.005} default={0} value={fog.height_falloff ?? 0} onChange={(v) => set({ fog: { ...fog, height_falloff: v } })} />
          <Slider compact label={t(L('Starts at (m)', 'Başladığı kot (m)'))} min={-50} max={150} step={1} default={0} value={fog.base_y ?? 0} onChange={(v) => set({ fog: { ...fog, base_y: v || undefined } })} />
          <Toggle label={t(L('Own colour', 'Kendi rengi'))} value={!!fog.color} onChange={(on) => { const { color: _, ...rest } = fog; set({ fog: on ? { ...fog, color: '#c4ced6' } : rest }); }} />
          {fog.color && <ColorField label={t(L('Colour', 'Renk'))} value={fog.color} swatches={['#c4ced6', '#e6c9a4', '#9fb3c4', '#d8a07a', '#556270']} onChange={(color) => set({ fog: { ...fog, color } })} />}
        </>}
      </Section>
      <Section id="e-wind" title={t(L('Wind and weather', 'Rüzgâr ve hava durumu'))}>
        <Slider compact label={t(L('Wind', 'Rüzgâr'))} unit="m/s" min={0} max={20} step={0.5} default={0} value={Math.round(speed * 2) / 2} onChange={(v) => setWind(v, from)} />
        {speed > 0 && <Slider compact label={t(L('Comes from', 'Estiği yön'))} unit="°" min={0} max={355} step={5} value={Math.round(from / 5) * 5 % 360} onChange={(v) => setWind(speed, v)} />}
        <Slider compact label={t(L('Gusts', 'Hamle'))} unit="m/s" min={0} max={3} step={0.1} default={0} value={wind.gust} onChange={(gust) => set({ wind: { ...wind, gust } })} />
        <Slider compact label={t(L('Turbulence', 'Türbülans'))} min={0} max={1.5} step={0.05} default={0} value={wind.turbulence} onChange={(turbulence) => set({ wind: { ...wind, turbulence } })} />
        <Select label={t(L('Falling from the sky', 'Yağış'))} value={env.weather?.type ?? 'none'} options={WEATHER.map((w) => ({ value: w.value, label: t(w.label) }))} onChange={(type) => set({ weather: type === 'none' ? undefined : { type, amount: env.weather?.amount || 0.5 } })} />
        {env.weather && env.weather.type !== 'none' && <Slider compact label={t(L('Amount', 'Miktar'))} min={0.05} max={1} step={0.05} value={env.weather.amount} onChange={(amount) => set({ weather: { ...env.weather!, amount } })} />}
        <Slider compact label={t(L('Wet ground', 'Islak zemin'))} min={0} max={1} step={0.05} default={0} value={env.wetness ?? 0} onChange={(v) => set({ wetness: v || undefined })} />
        <Slider compact label={t(L('Temperature', 'Sıcaklık'))} unit="°C" min={-20} max={45} step={1} default={20} value={env.temperature_c ?? 20} onChange={(v) => set({ temperature_c: v === 20 ? undefined : v })} />
      </Section>
      <Section id="e-pic" title={t(L('Picture', 'Görüntü'))} open={false}>
        <Slider compact label={t(L('Contrast', 'Kontrast'))} min={0.7} max={1.4} step={0.01} default={1} value={grade.contrast ?? 1} onChange={(v) => setGrade('contrast', v, 1)} />
        <Slider compact label={t(L('Saturation', 'Doygunluk'))} min={0} max={1.6} step={0.01} default={1} value={grade.saturation ?? 1} onChange={(v) => setGrade('saturation', v, 1)} />
        <Slider compact label={t(L('Warmth', 'Sıcak ton'))} min={-0.5} max={0.5} step={0.01} default={0} value={grade.temperature ?? 0} onChange={(v) => setGrade('temperature', v, 0)} />
        <Slider compact label={t(L('Green / magenta', 'Yeşil / macenta'))} min={-0.5} max={0.5} step={0.01} default={0} value={grade.tint ?? 0} onChange={(v) => setGrade('tint', v, 0)} />
        <Slider compact label={t(L('Dark parts', 'Koyu tonlar'))} min={-0.1} max={0.1} step={0.005} default={0} value={grade.lift ?? 0} onChange={(v) => setGrade('lift', v, 0)} />
        <Slider compact label={t(L('Bright parts', 'Açık tonlar'))} min={0.7} max={1.4} step={0.01} default={1} value={grade.gain ?? 1} onChange={(v) => setGrade('gain', v, 1)} />
        <Slider compact label={t(L('Glow', 'Işıma'))} min={0} max={3} step={0.05} default={1} value={env.bloom ?? 1} onChange={(v) => set({ bloom: v === 1 ? undefined : v })} />
      </Section>
      <Section id="e-sound" title={t(L('Sounds around you', 'Ortam sesleri'))}>
        <div class="ed-chips">{(Object.keys(SOUNDS) as Ambience[]).map((s) => { const on = env.ambience?.includes(s) ?? false; return <button key={s} type="button" class="ed-chip" aria-pressed={on} onClick={() => { clickSound(); const next = on ? env.ambience!.filter((x) => x !== s) : [...(env.ambience ?? []), s]; set({ ambience: next.length ? next : undefined }); }}>{on && <Glyph icon="check" size={0.9} />}{t(SOUNDS[s])}</button>; })}</div>
      </Section>
    </div>
  );
}
/** Slider position to fog density and back. Most of the useful range is tiny, so the scale is cubic. */
const FOG_MAX = 0.04;
const fogTo = (d: number): number => Math.round(Math.cbrt(Math.min(1, d / FOG_MAX)) * 100) / 100;
const fogFrom = (v: number): number => Number((v ** 3 * FOG_MAX).toPrecision(3));

/** Small picture of a sky painted from its light data. Loading 24 panoramas for a list of buttons would cost 30 MB. */
function SkyPicture({ sky }: { sky: SkyInfo }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const c = ref.current?.getContext('2d'); if (c) paintSky(c, sky); }, [sky]);
  return <canvas ref={ref} width={48} height={27} aria-hidden="true" />;
}
function paintSky(c: CanvasRenderingContext2D, s: SkyInfo): void {
  const { width: w, height: h } = c.canvas, img = c.createImageData(w, h), a = s.sun ? Math.atan2(s.sun.dir[0], -s.sun.dir[2]) : 0;
  const out = [0, 0, 0];
  // 100 degrees wide view towards the sun, a little upwards
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const yaw = a + ((i + 0.5) / w - 0.5) * 1.75, pitch = 0.75 - (j / h) * 0.95;
    const x = Math.sin(yaw) * Math.cos(pitch), y = Math.sin(pitch), z = -Math.cos(yaw) * Math.cos(pitch);
    const d = s.sun ? x * s.sun.dir[0] + y * s.sun.dir[1] + z * s.sun.dir[2] : 0;
    const glow = s.sun ? Math.pow(Math.max(0, d), 220) * 3 + (d > 0.9988 ? 8 : 0) : 0, near = Math.max(0, 1 - Math.abs(y) * 5) * 0.7;
    for (let k = 0; k < 3; k++) {
      const q = (n: number): number => s.sh[n]?.[k] ?? 0;
      // Radiance from the nine coefficients, basis of THREE.SphericalHarmonics3
      let v = q(0) * 0.282095 + 0.488603 * (q(1) * y + q(2) * z + q(3) * x) + 1.092548 * (q(4) * x * y + q(5) * y * z + q(7) * x * z) + q(6) * 0.315392 * (3 * z * z - 1) + q(8) * 0.546274 * (x * x - y * y);
      v = Math.max(0, v) * (1 - near) + s.horizon[k] * near;
      if (y < -0.02) v *= 0.35;
      out[k] = (v + glow * (s.sun?.color[k] ?? 0)) * s.exposure * 1.1;
    }
    const o = (j * w + i) * 4;
    for (let k = 0; k < 3; k++) img.data[o + k] = 255 * Math.pow(out[k] / (1 + out[k] * 0.55), 1 / 2.2);
    img.data[o + 3] = 255;
  }
  c.putImageData(img, 0, 0);
}
