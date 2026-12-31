import type { L10n } from '../../core/types';

export const L = (en: string, tr: string): L10n => ({ en, tr });
export const IN = 25.4;

/** Labels of the part cards. */
export const S = {
  wheelbase: L('Wheelbase', 'Dingil mesafesi'), propMax: L('Largest prop', 'En büyük pervane'), arm: L('Arms', 'Kollar'), stack: L('Stack', 'Stack'), layout: L('Geometry', 'Geometri'),
  mount: L('Motor mount', 'Motor montajı'), stator: L('Stator', 'Stator'), kv: L('KV', 'KV'), cells: L('Voltage', 'Voltaj'), res: L('Resistance', 'Direnç'), peak: L('Peak current', 'Tepe akımı'),
  idle: L('No-load current', 'Boşta akım'), size: L('Size', 'Ölçü'), pitch: L('Prop pitch', 'Hatve'), blades: L('Blades', 'Kanat'), width: L('Blade width', 'Kanat genişliği'),
  capacity: L('Capacity', 'Kapasite'), rating: L('Rating', 'Deşarj'), energy: L('Energy', 'Enerji'), ir: L('Cell resistance', 'Hücre direnci'), chem: L('Chemistry', 'Kimya'),
  current: L('Current per motor', 'Motor başına akım'), pwm: L('PWM', 'PWM'), gyro: L('Gyro', 'Jiroskop'), noise: L('Gyro noise', 'Jiroskop gürültüsü'), loop: L('Gyro / PID rate', 'Jiro / PID hızı'),
  feed: L('Video', 'Görüntü'), fov: L('Field of view', 'Görüş açısı'), latency: L('Latency', 'Gecikme'), sensor: L('Body', 'Gövde'), power: L('Output power', 'Çıkış gücü'), range: L('Range', 'Menzil'),
  gain: L('Gain', 'Kazanç'), rate: L('Packet rate', 'Paket hızı'), protocol: L('Protocol', 'Protokol'), drag: L('Drag', 'Sürükleme'), plug: L('Connector', 'Konnektör'),
};
export const km = (m: number): string => (m >= 1000 ? `${(m / 1000).toFixed(m % 1000 ? 1 : 0)} km` : `${m} m`);
