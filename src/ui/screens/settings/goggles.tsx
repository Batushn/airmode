import { useEffect, useRef } from 'preact/hooks';
import { defaultSettings } from '../../../core/defaults';
import { L, t } from '../../../core/i18n';
import { setSetting, settings } from '../../../core/store';
import type { CameraPart, FeedSettings } from '../../../core/types';
import { hasPart, part } from '../../../drone';
import { currentDrone } from '../../content';
import { SegmentedControl, Slider, Toggle } from '../../kit';
import { parsePct, pct } from '../../lib/format';
import { useSamplePicture } from '../../lib/sample';
import { Group, Page } from './index';

const D = defaultSettings().feed;
const cameraDelay = (): number => { const d = currentDrone.value, p = d && hasPart(d.parts.camera) ? part<CameraPart>(d.parts.camera) : undefined; return Math.round(p?.latency_ms ?? 25); };
export function Goggles() {
  const f = settings.value.feed, set = (p: Partial<FeedSettings>) => setSetting('feed', p);
  return (
    <Page side={<FeedPreview feed={f} />}>
      <Group title={t(L('Video system', 'Görüntü sistemi'))}>
        <SegmentedControl hideLabel label={t(L('Video system', 'Görüntü sistemi'))} value={f.style} onChange={(v) => set({ style: v })} options={[
          { value: 'camera', label: t(L('Drone’s own', 'Drone’daki')), hint: t(L('Looks like the camera and VTX fitted in the garage.', 'Garajda takılı kamera ve VTX nasılsa öyle görünür.')) },
          { value: 'clean', label: t(L('Clean', 'Temiz')), hint: t(L('No noise, no compression.', 'Parazit yok, sıkıştırma yok.')) },
          { value: 'digital', label: t(L('Digital', 'Dijital')), hint: t(L('Sharp, breaks into blocks when the link gets weak.', 'Net, sinyal zayıflayınca bloklara ayrılır.')) },
          { value: 'analog', label: t(L('Analog', 'Analog')), hint: t(L('Soft and noisy, but never freezes.', 'Yumuşak ve parazitli ama hiç donmaz.')) }]} />
        <Slider label={t(L('Signal loss', 'Sinyal kaybı'))} value={f.signal_loss} default={D.signal_loss} min={0} max={1} step={.05} format={pct} parse={parsePct} onChange={(v) => set({ signal_loss: v })} hint={t(L('How much distance and concrete disturb the picture.', 'Mesafe ve beton görüntüyü ne kadar bozsun.'))} />
        <Toggle label={t(L('Video delay', 'Görüntü gecikmesi'))} value={!!f.latency} onChange={(v) => set({ latency: v })} hint={t(L('Shows the picture as late as the camera of your drone does, {n} ms. True to life, but harder to fly.', 'Görüntüyü drone’undaki kamera kadar geç gösterir, {n} ms. Gerçeğe uygun ama uçması daha zor.'), { n: cameraDelay() })} />
      </Group>
      <Group title={t(L('Lens', 'Lens'))}>
        <Slider label={t(L('Curvature', 'Kavis'))} value={f.lens} default={D.lens} min={0} max={1} step={.05} format={pct} parse={parsePct} onChange={(v) => set({ lens: v })} ends={[t(L('Flat', 'Düz')), t(L('Fisheye', 'Balıkgözü'))]} />
        <Slider label={t(L('Dark corners', 'Köşe karartma'))} value={f.vignette} default={D.vignette} min={0} max={1} step={.05} format={pct} parse={parsePct} onChange={(v) => set({ vignette: v })} />
        <SegmentedControl label={t(L('Shape', 'Oran'))} value={f.aspect} onChange={(v) => set({ aspect: v })} options={[{ value: 'fill', label: t(L('Whole window', 'Tüm pencere')) }, { value: '16:9', label: '16:9' }, { value: '4:3', label: '4:3' }]} />
        <Toggle label={t(L('Props in view', 'Pervaneler görünsün'))} value={f.props_in_view} onChange={(v) => set({ props_in_view: v })} />
      </Group>
      <Group title={t(L('Sensor', 'Sensör'))}>
        <Slider label={t(L('Grain', 'Kumlanma'))} value={f.grain} default={D.grain} min={0} max={1} step={.05} format={pct} parse={parsePct} onChange={(v) => set({ grain: v })} />
        <Slider label={t(L('Sharpness', 'Keskinlik'))} value={f.sharpen} default={D.sharpen} min={0} max={1} step={.05} format={pct} parse={parsePct} onChange={(v) => set({ sharpen: v })} />
      </Group>
    </Page>
  );
}

const W = 480, H = 270;
/** The picture of the camera put through a small software version of the feed. Good enough to judge every slider without starting a flight. */
export function FeedPreview({ feed }: { feed: FeedSettings }) {
  const ref = useRef<HTMLCanvasElement>(null), live = useRef(feed); live.current = feed;
  const picture = useSamplePicture();
  useEffect(() => {
    if (!picture) return;
    const c = ref.current!, g = c.getContext('2d', { willReadFrequently: true })!;
    const img = new Image(); let timer: ReturnType<typeof setInterval> | undefined, src: Uint8ClampedArray | undefined, dead = false;
    const out = g.createImageData(W, H);
    img.onload = () => {
      if (dead) return;
      const o = new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: true })!;
      const k = Math.max(W / img.width, H / img.height);
      o.drawImage(img, (W - img.width * k) / 2, (H - img.height * k) / 2, img.width * k, img.height * k);
      src = o.getImageData(0, 0, W, H).data;
      paint(); timer = setInterval(() => { if (!document.hidden) paint(); }, 80);
    };
    img.src = picture;
    let seed = 1;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    function paint() {
      if (!src) return;
      const f = live.current, d = out.data, analog = f.style === 'analog', digital = f.style === 'digital';
      const cx = W / 2, cy = H / 2, rr = 1 / (cx * cx + cy * cy), bend = f.lens * .55, zoom = 1 / (1 + bend);
      const loss = f.signal_loss, grain = (f.grain * 34 + (analog ? 12 + loss * 26 : 0)), sharp = f.sharpen * (analog ? .4 : 1.1), tear = analog ? loss * 7 : 0;
      const block = digital && loss > .3 ? Math.round(rnd() * 5 * loss) : 0, bx = Math.floor(rnd() * (W / 32)) * 32, by = Math.floor(rnd() * (H / 16)) * 16;
      const bar = f.aspect === '4:3' ? (W - H * 4 / 3) / 2 : 0;
      for (let y = 0; y < H; y++) {
        const shift = tear && rnd() < .05 * loss ? (rnd() - .5) * tear * 3 : 0, line = analog && y & 1 ? .93 : 1;
        for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 4;
          if (x < bar || x >= W - bar) { d[i] = d[i + 1] = d[i + 2] = 8; d[i + 3] = 255; continue; }
          const dx = x - cx, dy = y - cy, r2 = (dx * dx + dy * dy) * rr, k = (1 + bend * r2) * zoom;
          let sx = Math.round(cx + dx * k + shift), sy = Math.round(cy + dy * k);
          if (block && y >= by && y < by + 32 && x >= bx && x < bx + block * 32) { sx = bx + (((x - bx) >> 4) << 4); sy = by + (((y - by) >> 3) << 3); }
          sx = sx < 0 ? 0 : sx >= W ? W - 1 : sx; sy = sy < 0 ? 0 : sy >= H ? H - 1 : sy;
          const j = (sy * W + sx) * 4, l = sx > 0 ? j - 4 : j, u = sy > 0 ? j - W * 4 : j;
          const v = (1 - f.vignette * 1.05 * r2) * line, n = (rnd() - .5) * grain;
          let R = src[j]!, G = src[j + 1]!, B = src[j + 2]!;
          const e = ((R - (src[l]! + src[u]!) / 2) + (G - (src[l + 1]! + src[u + 1]!) / 2)) * .5 * sharp;
          if (analog) { const c1 = sx > 3 ? j - 12 : j, Y = .3 * R + .59 * G + .11 * B, Yc = .3 * src[c1]! + .59 * src[c1 + 1]! + .11 * src[c1 + 2]!; R = Y + (src[c1]! - Yc) * .85 + 6; G = Y + (src[c1 + 1]! - Yc) * .85 + 6; B = Y + (src[c1 + 2]! - Yc) * .85 + 8; }
          d[i] = (R + e) * v + n; d[i + 1] = (G + e) * v + n; d[i + 2] = (B + e) * v + n; d[i + 3] = 255;
        }
      }
      g.putImageData(out, 0, 0);
    }
    return () => { dead = true; clearInterval(timer); };
  }, [picture]);
  return <figure class="feed"><canvas ref={ref} width={W} height={H} role="img" aria-label={t(L('Preview of the goggle picture', 'Gözlük görüntüsü önizlemesi'))} /></figure>;
}
