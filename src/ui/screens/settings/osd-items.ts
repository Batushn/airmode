// Names, sample texts and footprints of the OSD elements for the layout editor. Ids are those of OSD_DEFAULT.
import { L } from '../../../core/i18n';
import type { L10n } from '../../../core/types';

export interface OsdItem { name: L10n; /** What it looks like in flight, one string per row */ sample: string[]; /** Position is the centre instead of the left end */ centred?: boolean }
export const OSD_ITEMS: Record<string, OsdItem> = {
  rssi: { name: L('Video signal', 'Görüntü sinyali'), sample: ['▂▄▆█ 98'] },
  link_quality: { name: L('Radio link', 'Kumanda bağlantısı'), sample: ['LQ 100'] },
  timer: { name: L('Flight timer', 'Uçuş süresi'), sample: ['01:24.3'] },
  flight_mode: { name: L('Flight mode', 'Uçuş modu'), sample: ['ACRO'] },
  vbat: { name: L('Pack voltage', 'Pil voltajı'), sample: ['23.41V'] },
  cell_voltage: { name: L('Cell voltage', 'Hücre voltajı'), sample: ['3.90V'] },
  current: { name: L('Current', 'Akım'), sample: ['38.2A'] },
  mah: { name: L('Used capacity', 'Harcanan kapasite'), sample: ['412mAh'] },
  throttle: { name: L('Throttle', 'Gaz'), sample: ['THR 34'] },
  speed: { name: L('Speed', 'Hız'), sample: ['86km/h'] },
  altitude: { name: L('Height', 'Yükseklik'), sample: ['12.4m'] },
  crosshair: { name: L('Crosshair', 'Nişangâh'), sample: ['─┼─'], centred: true },
  horizon: { name: L('Artificial horizon', 'Yapay ufuk'), sample: ['', '───────   ───────', ''], centred: true },
  warnings: { name: L('Warnings', 'Uyarılar'), sample: ['LOW VOLTAGE'] },
  craft_name: { name: L('Pilot name', 'Pilot adı'), sample: ['PILOT'] },
  gforce: { name: L('G force', 'G kuvveti'), sample: ['2.4G'] },
  motor_rpm: { name: L('Motor speed', 'Motor devri'), sample: ['24180', '24320', '23990', '24050'] },
  esc_temp: { name: L('ESC temperature', 'ESC sıcaklığı'), sample: ['54C'] },
  heading: { name: L('Compass', 'Pusula'), sample: ['NW 312'] },
  home_arrow: { name: L('Way home', 'Eve dönüş oku'), sample: ['↑ 84m'], centred: true },
  power: { name: L('Power', 'Güç'), sample: ['894W'] },
  pid_debug: { name: L('PID values', 'PID değerleri'), sample: ['R  45  80  30', 'P  47  84  34', 'Y  45  80   0'] },
};
export const COLS = 53, ROWS = 20;
export function footprint(id: string): { w: number; h: number; ox: number; oy: number } {
  const it = OSD_ITEMS[id], w = Math.max(1, ...(it?.sample.map((s) => s.length) ?? [4])), h = it?.sample.length ?? 1;
  return { w, h, ox: it?.centred ? Math.floor(w / 2) : 0, oy: it?.centred ? Math.floor(h / 2) : 0 };
}
