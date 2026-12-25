import type { L10n, Vec3 } from '../../core/types';
import type { AntennaSpec, CameraSpec, EscSpec, ExtraSpec, FcSpec, ReceiverSpec, VtxSpec } from './design';
import { km, L, S } from './util';

const volts = (c: [number, number]) => (c[0] === c[1] ? `${c[0]}S` : `${c[0]}-${c[1]}S`);

type EscRow = { id: string; brand: string; name: string; mass: number; price: number; imax: number; pwm: number; ron: number; lat: number; cells: [number, number]; stack: number; aio?: boolean; pcb?: string; sink?: boolean; per?: number; blurb: L10n };
const esc = (r: EscRow): EscSpec => ({
  id: r.id, kind: 'esc', brand: r.brand, name: r.name, mass_g: r.mass, price_usd: r.price, blurb: r.blurb, i_max_a: r.imax, pwm_khz: r.pwm, r_on_ohm: r.ron, latency_us: r.lat, cells: r.cells, stack_mm: r.stack,
  design: { aio: r.aio ?? false, pcb: r.pcb ?? '#101418', sink: r.sink ?? false, per_side: r.per ?? 3 },
  specs: [[S.current, `${r.imax} A`], [S.cells, volts(r.cells)], [S.stack, `${r.stack}x${r.stack}`], [S.pwm, `${r.pwm} kHz`]],
});
export const ESCS: EscSpec[] = [
  esc({ id: 'nodewerk-aio-5a', brand: 'Nodewerk', name: 'Mote 5A stage', mass: 1.7, price: 24, imax: 5, pwm: 96, ron: 0.022, lat: 45, cells: [1, 1], stack: 25.5, aio: true, pcb: '#12191f', per: 1, blurb: L('Power half of a 1S whoop board. Weighs less than its solder.', '1S whoop kartının güç katı. Lehiminden hafif.') }),
  esc({ id: 'nodewerk-aio-12a', brand: 'Nodewerk', name: 'Mote 12A stage', mass: 2.2, price: 29, imax: 12, pwm: 96, ron: 0.012, lat: 45, cells: [1, 2], stack: 25.5, aio: true, pcb: '#1d1030', per: 1, blurb: L('1-2S stage that shrugs at race props.', 'Yarış pervanelerine omuz silken 1-2S katı.') }),
  esc({ id: 'nodewerk-aio-20a', brand: 'Nodewerk', name: 'Mote 20A stage', mass: 4.6, price: 38, imax: 20, pwm: 96, ron: 0.007, lat: 50, cells: [2, 4], stack: 25.5, aio: true, pcb: '#0e1512', per: 2, blurb: L('For 2 to 3 inch builds on up to four cells.', 'Dört hücreye kadar 2 - 3 inç yapılar için.') }),
  esc({ id: 'kuvars-aio-35a', brand: 'Kuvars', name: 'One 35A stage', mass: 6.8, price: 52, imax: 35, pwm: 48, ron: 0.0045, lat: 55, cells: [3, 6], stack: 25.5, aio: true, pcb: '#0c0f1c', per: 3, blurb: L('AIO power for 3 to 4 inch cruisers and cinewhoops.', '3 - 4 inç gezginler ve cinewhoop için AIO gücü.') }),
  esc({ id: 'kuvars-aio-45a', brand: 'Kuvars', name: 'One 45A stage', mass: 8.4, price: 64, imax: 45, pwm: 48, ron: 0.0036, lat: 55, cells: [3, 6], stack: 25.5, aio: true, pcb: '#0c0f1c', per: 3, blurb: L('Biggest single board that still makes sense in a race quad.', 'Yarış drone\'unda hâlâ mantıklı olan en güçlü tek kart.') }),
  esc({ id: 'nodewerk-4in1-35-20', brand: 'Nodewerk', name: 'Quad 35 Mini', mass: 7.2, price: 45, imax: 35, pwm: 48, ron: 0.0042, lat: 55, cells: [3, 6], stack: 20, blurb: L('20 mm stack for cinewhoops and light five inch.', 'Cinewhoop ve hafif beş inç için 20 mm stack.') }),
  esc({ id: 'nodewerk-4in1-50-20', brand: 'Nodewerk', name: 'Quad 50 Mini', mass: 9.0, price: 62, imax: 50, pwm: 48, ron: 0.003, lat: 50, cells: [3, 6], stack: 20, pcb: '#20090c', blurb: L('Race stack in a 20 mm footprint.', '20 mm boyutunda yarış katı.') }),
  esc({ id: 'nodewerk-4in1-45', brand: 'Nodewerk', name: 'Quad 45', mass: 13, price: 48, imax: 45, pwm: 24, ron: 0.0035, lat: 70, cells: [3, 6], stack: 30.5, blurb: L('Budget 8 bit 4-in-1 that has survived many schools.', 'Nice okul görmüş hesaplı 8 bit 4\'ü 1 arada.') }),
  esc({ id: 'kuvars-4in1-55', brand: 'Kuvars', name: 'Prisma 55', mass: 14.5, price: 69, imax: 55, pwm: 48, ron: 0.0025, lat: 55, cells: [3, 6], stack: 30.5, pcb: '#0c0f1c', blurb: L('32 bit, clean telemetry, the sensible choice for 6S.', '32 bit, temiz telemetri, 6S için mantıklı seçim.') }),
  esc({ id: 'kuvars-4in1-65', brand: 'Kuvars', name: 'Prisma 65 HS', mass: 19, price: 85, imax: 65, pwm: 48, ron: 0.0019, lat: 55, cells: [3, 6], stack: 30.5, pcb: '#0c0f1c', sink: true, blurb: L('Heat sink edition for torque addicts.', 'Tork bağımlıları için soğutuculu sürüm.') }),
  esc({ id: 'nodewerk-4in1-60r', brand: 'Nodewerk', name: 'Quad 60 Podium', mass: 12.5, price: 82, imax: 60, pwm: 96, ron: 0.0022, lat: 40, cells: [4, 6], stack: 30.5, pcb: '#20090c', blurb: L('96 kHz race firmware, fastest reaction in the drawer.', '96 kHz yarış yazılımı, çekmecedeki en hızlı tepki.') }),
  esc({ id: 'kuvars-4in1-70-8s', brand: 'Kuvars', name: 'Prisma 70 HV', mass: 21, price: 109, imax: 70, pwm: 48, ron: 0.0018, lat: 60, cells: [4, 8], stack: 30.5, pcb: '#141414', sink: true, per: 4, blurb: L('8S rated MOSFETs with real headroom.', 'Gerçek payı olan 8S MOSFET\'ler.') }),
  esc({ id: 'kuvars-4in1-80-8s', brand: 'Kuvars', name: 'Prisma 80 HV', mass: 25, price: 129, imax: 80, pwm: 48, ron: 0.0015, lat: 60, cells: [4, 8], stack: 30.5, pcb: '#141414', sink: true, per: 4, blurb: L('Lifter grade board under a thick aluminium plate.', 'Kalın alüminyum altında taşıyıcı sınıfı kart.') }),
  esc({ id: 'halden-lift-100', brand: 'Halden', name: 'Lift 100', mass: 41, price: 189, imax: 100, pwm: 32, ron: 0.0011, lat: 80, cells: [6, 8], stack: 30.5, pcb: '#0d1a12', sink: true, per: 5, blurb: L('A hundred amps per motor for people with insurance.', 'Sigortası olanlar için motor başına yüz amper.') }),
];

/**
 * Gyro rate and PID divider as the firmware runs them: I-270 samples at 3.2 kHz, I-453 at 6.4, the others at 8. F4, F7 and G4 boards halve
 * an 8 kHz gyro for the PID loop once the motors report their speed (bidirectional DShot), an H7 keeps up with every sample.
 */
type FcRow = { id: string; brand: string; name: string; mass: number; price: number; gyro: string; noise: number; loop: number; denom: number; stack: number; aio?: boolean; pcb?: string; usb?: 'side' | 'front'; shield?: boolean; blurb: L10n };
const fc = (r: FcRow): FcSpec => ({
  id: r.id, kind: 'fc', brand: r.brand, name: r.name, mass_g: r.mass, price_usd: r.price, blurb: r.blurb, gyro: r.gyro, gyro_noise_dps: r.noise, looptime_khz: r.loop, pid_denom: r.denom, stack_mm: r.stack,
  design: { aio: r.aio ?? false, pcb: r.pcb ?? '#101418', usb: r.usb ?? 'side', shield: r.shield ?? false },
  specs: [[S.gyro, r.gyro], [S.noise, `${r.noise.toFixed(2)} °/s`], [S.loop, `${r.loop} / ${r.loop / r.denom} kHz`], [S.stack, `${r.stack}x${r.stack}`]],
});
export const FCS: FcSpec[] = [
  fc({ id: 'mote-f4-1s', brand: 'Nodewerk', name: 'Mote F4 1S', mass: 2.2, price: 38, gyro: 'I-270', noise: 0.22, loop: 3.2, denom: 1, stack: 25.5, aio: true, pcb: '#12191f', blurb: L('Whoop brain with built in receiver pads. Handle with tweezers.', 'Alıcısı üstünde whoop beyni. Cımbızla tut.') }),
  fc({ id: 'mote-g4-air', brand: 'Nodewerk', name: 'Mote G4 Air', mass: 1.8, price: 46, gyro: 'I-426', noise: 0.13, loop: 8, denom: 2, stack: 25.5, aio: true, pcb: '#1d1030', blurb: L('Newer chip, quieter gyro, a few tenths lighter.', 'Yeni işlemci, daha sessiz jiroskop, birkaç gram kesri hafif.') }),
  fc({ id: 'mote-f7-micro', brand: 'Nodewerk', name: 'Mote F7 Micro', mass: 4.4, price: 52, gyro: 'I-426', noise: 0.14, loop: 8, denom: 2, stack: 25.5, aio: true, pcb: '#0e1512', blurb: L('AIO logic for toothpicks, soft mounted on rubber.', 'Toothpick için lastik üstünde yumuşak montajlı AIO.') }),
  fc({ id: 'kuvars-one-f7', brand: 'Kuvars', name: 'One F7', mass: 6.2, price: 62, gyro: 'I-426', noise: 0.13, loop: 8, denom: 2, stack: 25.5, aio: true, pcb: '#0c0f1c', blurb: L('Six UARTs on a stamp for small cinema quads.', 'Küçük sinema drone\'ları için pul kadar kartta altı UART.') }),
  fc({ id: 'nodewerk-f7-mini', brand: 'Nodewerk', name: 'Trace F7 Mini', mass: 5.0, price: 48, gyro: 'M-6000', noise: 0.15, loop: 8, denom: 2, stack: 20, blurb: L('20 mm board that forgives vibration.', 'Titreşimi affeden 20 mm kart.') }),
  fc({ id: 'nodewerk-h7-mini', brand: 'Nodewerk', name: 'Trace H7 Mini', mass: 5.4, price: 69, gyro: 'I-426', noise: 0.11, loop: 8, denom: 1, stack: 20, pcb: '#20090c', blurb: L('Race computer with cycles to burn.', 'İşlem gücü fazlasıyla yeten yarış bilgisayarı.') }),
  fc({ id: 'okul-f4', brand: 'Tulpar', name: 'Okul F4', mass: 8.5, price: 29, gyro: 'I-270', noise: 0.24, loop: 3.2, denom: 1, stack: 30.5, pcb: '#0f2a4a', blurb: L('Cheap and well documented. Pads the size of a thumbnail.', 'Ucuz ve belgesi bol. Lehim noktaları tırnak kadar.') }),
  fc({ id: 'nodewerk-f7', brand: 'Nodewerk', name: 'Trace F7', mass: 7.8, price: 54, gyro: 'M-6000', noise: 0.14, loop: 8, denom: 2, stack: 30.5, blurb: L('A veteran gyro that ignores dirty motors.', 'Kirli motorları umursamayan emektar jiroskop.') }),
  fc({ id: 'kuvars-f7-pro', brand: 'Kuvars', name: 'Prisma F7', mass: 8.2, price: 65, gyro: 'I-426', noise: 0.12, loop: 8, denom: 2, stack: 30.5, pcb: '#0c0f1c', blurb: L('Clean power, clean gyro, plugs for everything.', 'Temiz besleme, temiz jiroskop, her şeye konnektör.') }),
  fc({ id: 'kuvars-h7-dual', brand: 'Kuvars', name: 'Prisma H7 Dual', mass: 9.4, price: 99, gyro: '2x I-426', noise: 0.08, loop: 8, denom: 1, stack: 30.5, pcb: '#141414', shield: true, blurb: L('Two gyros averaged in hardware. The quietest trace you will see.', 'Donanımda ortalaması alınan iki jiroskop. Göreceğin en sessiz iz.') }),
  fc({ id: 'nodewerk-h7-podium', brand: 'Nodewerk', name: 'Trace H7 Podium', mass: 6.8, price: 89, gyro: 'I-453', noise: 0.09, loop: 6.4, denom: 1, stack: 30.5, pcb: '#20090c', usb: 'front', blurb: L('Light, direct mounted, made for D gains that scare people.', 'Hafif, doğrudan montajlı, insanı korkutan D değerleri için.') }),
  fc({ id: 'halden-nav-h7', brand: 'Halden', name: 'Nav H7', mass: 12, price: 119, gyro: 'I-453', noise: 0.1, loop: 6.4, denom: 1, stack: 30.5, pcb: '#0d1a12', shield: true, blurb: L('Barometer, compass port and spare UARTs for long trips.', 'Barometre, pusula girişi ve uzun yol için yedek UART\'lar.') }),
];

type CamRow = { id: string; brand: string; name: string; mass: number; price: number; feed: CameraSpec['feed']; fov: number; aspect: '4:3' | '16:9'; lat: number; size: number; body?: string; ring?: string; coat?: string; barrel?: number; bare?: boolean; blurb: L10n };
const FEED = { analog: 'Analog', digital: 'Digital HD', digital_pro: 'Digital Pro 4K' };
const cam = (r: CamRow): CameraSpec => ({
  id: r.id, kind: 'camera', brand: r.brand, name: r.name, mass_g: r.mass, price_usd: r.price, blurb: r.blurb, feed: r.feed, fov_deg: r.fov, aspect: r.aspect, latency_ms: r.lat, size_mm: r.size,
  design: { body: r.body ?? '#15161a', ring: r.ring ?? '#2a2c31', coat: r.coat ?? '#3b2b7a', barrel_mm: r.barrel ?? (r.size < 15 ? 9.4 : 13.4), bare: r.bare ?? false },
  specs: [[S.feed, FEED[r.feed]], [S.fov, `${r.fov}°`], [S.latency, `${r.lat} ms`], [S.sensor, `${r.size} mm, ${r.aspect}`]],
});
export const CAMERAS: CameraSpec[] = [
  cam({ id: 'kivilcim-nano', brand: 'Kıvılcım', name: 'Nano', mass: 1.5, price: 17, feed: 'analog', fov: 160, aspect: '4:3', lat: 8, size: 14, barrel: 7.4, bare: true, coat: '#2a5b8c', blurb: L('Naked whoop camera at a gram and a half.', 'Bir buçuk gramlık çıplak whoop kamerası.') }),
  cam({ id: 'kivilcim-nano-pro', brand: 'Kıvılcım', name: 'Nano Pro', mass: 2.4, price: 27, feed: 'analog', fov: 155, aspect: '4:3', lat: 6, size: 14, barrel: 8.4, coat: '#6d2a8c', blurb: L('Better night picture for whoops that fly after bedtime.', 'Gece yatma vaktinden sonra uçan whoop için daha iyi görüntü.') }),
  cam({ id: 'kivilcim-micro', brand: 'Kıvılcım', name: 'Micro 1200', mass: 5.5, price: 25, feed: 'analog', fov: 150, aspect: '4:3', lat: 5, size: 19, body: '#9b1f22', ring: '#1b1c1f', coat: '#2a5b8c', blurb: L('Racing picture, no frills, instant reaction.', 'Sade yarış görüntüsü, anında tepki.') }),
  cam({ id: 'kivilcim-gece', brand: 'Kıvılcım', name: 'Baykuş', mass: 8.8, price: 39, feed: 'analog', fov: 140, aspect: '4:3', lat: 7, size: 19, body: '#17181b', ring: '#a0712a', coat: '#8c5a1a', barrel: 14.4, blurb: L('Starlight sensor that sees the branch before you do.', 'Dalı senden önce gören yıldız ışığı sensörü.') }),
  cam({ id: 'kivilcim-okul', brand: 'Kıvılcım', name: 'Okul Cam', mass: 7.2, price: 19, feed: 'analog', fov: 145, aspect: '4:3', lat: 9, size: 19, body: '#d9dade', ring: '#1b1c1f', coat: '#2a6d8c', blurb: L('Cheap, wide and easy to replace.', 'Ucuz, geniş açılı, değiştirmesi kolay.') }),
  cam({ id: 'iridia-lite', brand: 'Iridia', name: 'Lite', mass: 3.2, price: 45, feed: 'digital', fov: 150, aspect: '16:9', lat: 24, size: 14, barrel: 8.8, coat: '#1f7a5b', blurb: L('Digital picture for two inch whoops.', 'İki inç whoop için dijital görüntü.') }),
  cam({ id: 'iridia-micro', brand: 'Iridia', name: 'Micro HD', mass: 7.4, price: 59, feed: 'digital', fov: 155, aspect: '16:9', lat: 22, size: 19, coat: '#1f7a5b', blurb: L('1080p with natural colours and quick recovery from the sun.', 'Doğal renkli 1080p, güneşten çabuk toparlar.') }),
  cam({ id: 'iridia-race', brand: 'Iridia', name: 'Race 120', mass: 6.4, price: 69, feed: 'digital', fov: 150, aspect: '4:3', lat: 14, size: 19, body: '#c9ccd2', ring: '#1b1c1f', coat: '#285c9c', blurb: L('120 frames for gates at full tilt.', 'Kapılara tam gaz girerken 120 kare.') }),
  cam({ id: 'iridia-night', brand: 'Iridia', name: 'Dusk HD', mass: 9.6, price: 75, feed: 'digital', fov: 145, aspect: '16:9', lat: 26, size: 19, ring: '#a0712a', coat: '#8c5a1a', barrel: 15, blurb: L('Large pixels for the blue hour.', 'Mavi saat için büyük pikseller.') }),
  cam({ id: 'telgraf-air', brand: 'Telgraf', name: 'Air Cam', mass: 8.2, price: 99, feed: 'digital_pro', fov: 155, aspect: '16:9', lat: 22, size: 20, ring: '#3a3d44', coat: '#6d2a8c', barrel: 15.4, blurb: L('4K sensor with ten bit colour in a 20 mm body.', '20 mm gövdede on bit renkli 4K sensör.') }),
  cam({ id: 'telgraf-air-wide', brand: 'Telgraf', name: 'Air Cam Wide', mass: 9.0, price: 115, feed: 'digital_pro', fov: 165, aspect: '16:9', lat: 22, size: 20, ring: '#3a3d44', coat: '#1f4e9c', barrel: 16.4, blurb: L('Wider lens for proximity lines that look faster than they are.', 'Olduğundan hızlı görünen yakın uçuşlar için daha geniş lens.') }),
  cam({ id: 'telgraf-air-lite', brand: 'Telgraf', name: 'Air Cam Lite', mass: 5.6, price: 89, feed: 'digital_pro', fov: 150, aspect: '16:9', lat: 24, size: 14, ring: '#3a3d44', coat: '#6d2a8c', barrel: 9.8, blurb: L('The big picture for small frames.', 'Küçük gövdeler için büyük görüntü.') }),
  cam({ id: 'telgraf-cine', brand: 'Telgraf', name: 'Cine Cam', mass: 12.5, price: 159, feed: 'digital_pro', fov: 140, aspect: '16:9', lat: 28, size: 20, body: '#2a2c31', ring: '#7b1118', coat: '#205a55', barrel: 17.4, blurb: L('Glass lens and a one inch attitude.', 'Cam lens ve bir inçlik tavır.') }),
  cam({ id: 'iridia-hybrid', brand: 'Iridia', name: 'Hybrid 4K', mass: 11.5, price: 85, feed: 'digital', fov: 150, aspect: '16:9', lat: 30, size: 19, body: '#2a2c31', ring: '#1f7a5b', coat: '#1f7a5b', barrel: 15, blurb: L('Records on board while it transmits. One camera less to carry.', 'Yayın yaparken karta da kaydeder. Taşınacak bir kamera eksik.') }),
];

type VtxRow = { id: string; brand: string; name: string; mass: number; price: number; system: VtxSpec['system']; mw: number; range: number; size: Vec3; form: VtxSpec['design']['form']; body?: string; ant?: 1 | 2 | 4; onboard?: boolean; blurb: L10n };
const vtx = (r: VtxRow): VtxSpec => ({
  id: r.id, kind: 'vtx', brand: r.brand, name: r.name, mass_g: r.mass, price_usd: r.price, blurb: r.blurb, system: r.system, power_mw: r.mw, range_m: r.range, size_mm: r.size,
  design: { form: r.form, body: r.body ?? '#2b2e34', antennas: r.ant ?? 1, onboard: r.onboard ?? false },
  specs: [[S.feed, FEED[r.system]], [S.power, `${r.mw} mW`], [S.range, km(r.range)]],
});
export const VTXS: VtxSpec[] = [
  vtx({ id: 'telsiz-25', brand: 'Telsiz', name: 'Whoop 25', mass: 0.5, price: 9, system: 'analog', mw: 25, range: 250, size: [10, 2, 10], form: 'board', onboard: true, blurb: L('Built into the whoop board. Good for one flat and a corridor.', 'Whoop kartına gömülü. Bir daire ve koridora yeter.') }),
  vtx({ id: 'telsiz-200', brand: 'Telsiz', name: 'Nano 200', mass: 2, price: 17, system: 'analog', mw: 200, range: 900, size: [15, 4, 16], form: 'board', blurb: L('Two grams of analog for toothpicks.', 'Toothpick için iki gramlık analog.') }),
  vtx({ id: 'telsiz-race', brand: 'Telsiz', name: 'Race 400', mass: 4.6, price: 29, system: 'analog', mw: 400, range: 1500, size: [20, 5, 24], form: 'shielded', blurb: L('Clean channels, eight pilots in the air at once.', 'Temiz kanallar, sekiz pilot aynı anda havada.') }),
  vtx({ id: 'telsiz-800', brand: 'Telsiz', name: 'Bando 800', mass: 7.4, price: 39, system: 'analog', mw: 800, range: 4000, size: [29, 6, 30], form: 'shielded', blurb: L('Punches through three concrete floors.', 'Üç kat betonu deler geçer.') }),
  vtx({ id: 'telsiz-2500', brand: 'Telsiz', name: 'Doruk 2.5W', mass: 21, price: 75, system: 'analog', mw: 2500, range: 20000, size: [34, 13, 38], form: 'finned', body: '#7b1118', blurb: L('Hot, heavy, heard behind the mountain.', 'Sıcak, ağır, dağın arkasından duyulur.') }),
  vtx({ id: 'iridia-link-lite', brand: 'Iridia', name: 'Link Lite', mass: 6.8, price: 79, system: 'digital', mw: 500, range: 2500, size: [25, 8, 25], form: 'shielded', ant: 1, blurb: L('Smallest HD unit, single antenna.', 'En küçük HD ünite, tek anten.') }),
  vtx({ id: 'iridia-link', brand: 'Iridia', name: 'Link HD', mass: 17.5, price: 129, system: 'digital', mw: 1000, range: 5000, size: [33, 12, 34], form: 'finned', body: '#1f4f41', ant: 2, blurb: L('HD freestyle workhorse with two antennas and internal storage.', 'İki antenli, dahili hafızalı HD freestyle emektarı.') }),
  vtx({ id: 'iridia-link-race', brand: 'Iridia', name: 'Link Race', mass: 9.5, price: 99, system: 'digital', mw: 400, range: 1800, size: [29, 8, 30], form: 'shielded', body: '#c9ccd2', ant: 1, blurb: L('Low latency mode for head to head racing.', 'Kapı kapıya yarış için düşük gecikme modu.') }),
  vtx({ id: 'iridia-link-long', brand: 'Iridia', name: 'Link 2W', mass: 29, price: 179, system: 'digital', mw: 2000, range: 14000, size: [36, 16, 40], form: 'finned', body: '#1f4f41', ant: 2, blurb: L('Long range digital with a serious heat sink.', 'Ciddi soğutuculu uzun menzil dijital.') }),
  vtx({ id: 'telgraf-air-lite-u', brand: 'Telgraf', name: 'Air Unit Lite', mass: 8.2, price: 119, system: 'digital_pro', mw: 1000, range: 8000, size: [30, 6, 30], form: 'module', ant: 1, blurb: L('Single antenna air unit for frames without spare space.', 'Fazla yeri olmayan gövdeler için tek antenli ünite.') }),
  vtx({ id: 'telgraf-air-pro', brand: 'Telgraf', name: 'Air Unit Pro', mass: 28, price: 229, system: 'digital_pro', mw: 1000, range: 13000, size: [33, 13, 33], form: 'module', ant: 2, blurb: L('4K recording and the cleanest picture in the goggles.', '4K kayıt ve gözlükteki en temiz görüntü.') }),
  vtx({ id: 'telgraf-air-max', brand: 'Telgraf', name: 'Air Unit Max', mass: 36, price: 289, system: 'digital_pro', mw: 2000, range: 20000, size: [36, 17, 42], form: 'finned', body: '#33363d', ant: 4, blurb: L('Four antennas, one mountain range.', 'Dört anten, bir sıradağ.') }),
];

type AntRow = { id: string; name: string; mass: number; price: number; gain: number; form: AntennaSpec['design']['form']; len: number; cap: number; blurb: L10n };
const ant = (r: AntRow): AntennaSpec => ({
  id: r.id, kind: 'antenna', brand: 'Tepe RF', name: r.name, mass_g: r.mass, price_usd: r.price, blurb: r.blurb, gain_dbi: r.gain, design: { form: r.form, length_mm: r.len, cap_mm: r.cap },
  specs: [[S.gain, `${r.gain} dBi`], [S.size, `${r.len} mm`]],
});
export const ANTENNAS: AntennaSpec[] = [
  ant({ id: 'tepe-whip', name: 'Whip', mass: 0.2, price: 2, gain: 1.2, form: 'whip', len: 24, cap: 0.8, blurb: L('A piece of wire that knows its length.', 'Boyunu bilen bir parça tel.') }),
  ant({ id: 'tepe-micro', name: 'Micro Lolly', mass: 0.9, price: 9, gain: 1.4, form: 'lollipop', len: 30, cap: 8.5, blurb: L('Circular polarised dot for toothpicks.', 'Toothpick için dairesel polarize nokta.') }),
  ant({ id: 'tepe-stub', name: 'Stub 45', mass: 4.2, price: 15, gain: 1.6, form: 'stubby', len: 45, cap: 13, blurb: L('Short, tough, lives inside a TPU mount.', 'Kısa, sağlam, TPU yuvanın içinde yaşar.') }),
  ant({ id: 'tepe-stub-long', name: 'Stub 75', mass: 6.1, price: 17, gain: 1.7, form: 'stubby', len: 75, cap: 13, blurb: L('Longer stem to clear big batteries.', 'Büyük bataryaların üstünden bakan uzun sap.') }),
  ant({ id: 'tepe-pagoda', name: 'Pagoda', mass: 5.0, price: 10, gain: 1.9, form: 'pagoda', len: 58, cap: 24, blurb: L('Three discs, a perfect donut and no crash resistance at all.', 'Üç disk, kusursuz bir yayılım ve sıfır düşme dayanımı.') }),
  ant({ id: 'tepe-cube', name: 'Cube', mass: 2.6, price: 18, gain: 1.5, form: 'cube', len: 26, cap: 11, blurb: L('Hides between the plates, survives everything.', 'Plakaların arasına saklanır, her şeyden sağ çıkar.') }),
  ant({ id: 'tepe-pair', name: 'Twin Dipole', mass: 3.0, price: 12, gain: 1.8, form: 'dipole', len: 62, cap: 4.4, blurb: L('Two straight dipoles for digital diversity.', 'Dijital çeşitleme için iki düz dipol.') }),
  ant({ id: 'tepe-lolly-hd', name: 'HD Lolly Pair', mass: 5.4, price: 24, gain: 1.7, form: 'lollipop', len: 52, cap: 14, blurb: L('Pair of circular antennas on stiff stems.', 'Sert saplı bir çift dairesel anten.') }),
];

type RxRow = { id: string; brand: string; name: string; mass: number; price: number; protocol: string; hz: number; lat: number; range: number; form: ReceiverSpec['design']['form']; len?: number; blurb: L10n };
const rx = (r: RxRow): ReceiverSpec => ({
  id: r.id, kind: 'receiver', brand: r.brand, name: r.name, mass_g: r.mass, price_usd: r.price, blurb: r.blurb, protocol: r.protocol, rate_hz: r.hz, latency_ms: r.lat, range_m: r.range, design: { form: r.form, length_mm: r.len ?? 26 },
  specs: [[S.protocol, r.protocol], [S.rate, `${r.hz} Hz`], [S.latency, `${r.lat} ms`], [S.range, km(r.range)]],
});
export const RECEIVERS: ReceiverSpec[] = [
  rx({ id: 'elr-onboard', brand: 'Sinyal', name: 'ELR onboard', mass: 0.1, price: 5, protocol: 'ELR 2.4 GHz', hz: 250, lat: 6.5, range: 1500, form: 'onboard', len: 12, blurb: L('Soldered to the whoop board with an enamelled wire antenna.', 'Whoop kartına gömülü, emaye tel antenli.') }),
  rx({ id: 'elr-nano-250', brand: 'Sinyal', name: 'ELR Nano 250', mass: 0.9, price: 12, protocol: 'ELR 2.4 GHz', hz: 250, lat: 6.5, range: 15000, form: 'tee', blurb: L('Everyday link: 250 packets a second and more range than courage.', 'Her günkü bağlantı: saniyede 250 paket, cesaretinden uzun menzil.') }),
  rx({ id: 'elr-nano-500', brand: 'Sinyal', name: 'ELR Nano 500', mass: 0.9, price: 13, protocol: 'ELR 2.4 GHz', hz: 500, lat: 4.8, range: 9000, form: 'tee', blurb: L('Twice the packets, sharper stick feel.', 'İki kat paket, daha keskin stick hissi.') }),
  rx({ id: 'elr-podium-1000', brand: 'Sinyal', name: 'ELR Podium 1000', mass: 1.1, price: 19, protocol: 'ELR F1000', hz: 1000, lat: 3.2, range: 3000, form: 'tee', blurb: L('Race mode. The shortest path from thumb to motor.', 'Yarış modu. Parmaktan motora en kısa yol.') }),
  rx({ id: 'elr-dual', brand: 'Sinyal', name: 'ELR Diversity', mass: 2.2, price: 26, protocol: 'ELR 2.4 GHz', hz: 250, lat: 6.5, range: 30000, form: 'dual', len: 32, blurb: L('Two radios, two antennas, no blind side.', 'İki radyo, iki anten, kör nokta yok.') }),
  rx({ id: 'elr-chip', brand: 'Sinyal', name: 'ELR Chip', mass: 0.5, price: 11, protocol: 'ELR 2.4 GHz', hz: 250, lat: 6.6, range: 4000, form: 'ceramic', len: 11, blurb: L('Ceramic antenna, half a gram, sticks anywhere.', 'Seramik anten, yarım gram, nereye olsa yapışır.') }),
  rx({ id: 'elr-900-lr', brand: 'Sinyal', name: 'ELR 900 LR', mass: 1.8, price: 22, protocol: 'ELR 900 MHz', hz: 100, lat: 12.5, range: 60000, form: 'tee', len: 72, blurb: L('Slow and unstoppable. Goes around mountains.', 'Yavaş ama durdurulamaz. Dağın arkasını dolanır.') }),
  rx({ id: 'crosslink-150', brand: 'Kervan', name: 'Kervan 150', mass: 1.5, price: 30, protocol: 'Kervan 868/915', hz: 150, lat: 13, range: 40000, form: 'tee', len: 66, blurb: L('The old caravan route: trusted since the first long range flights.', 'Eski kervan yolu: ilk uzun menzil uçuşlarından beri güvenilir.') }),
  rx({ id: 'ghostline-222', brand: 'Kervan', name: 'Hayalet 222', mass: 0.8, price: 25, protocol: 'Hayalet 2.4 GHz', hz: 222, lat: 5.6, range: 8000, form: 'tee', len: 30, blurb: L('Tiny receiver with telemetry good enough for the osd.', 'OSD\'ye yetecek telemetrisi olan minik alıcı.') }),
  rx({ id: 'okul-legacy-50', brand: 'Tulpar', name: 'Okul RX8', mass: 1.7, price: 9, protocol: 'Legacy 2.4 GHz', hz: 50, lat: 22, range: 900, form: 'dual', len: 38, blurb: L('Twenty year old protocol. You will feel every one of those years.', 'Yirmi yıllık protokol. O yılların her birini hissedersin.') }),
];

type ExRow = { id: string; brand: string; name: string; mass: number; price: number; size: Vec3; cda: number; form: ExtraSpec['design']['form']; blurb: L10n };
const extra = (r: ExRow): ExtraSpec => ({
  id: r.id, kind: 'extra', brand: r.brand, name: r.name, mass_g: r.mass, price_usd: r.price, blurb: r.blurb, size_mm: r.size, cda_add: r.cda, design: { form: r.form },
  specs: [[S.size, r.size.map((v) => Math.round(v)).join(' x ') + ' mm'], [S.drag, `+${(r.cda * 1e4).toFixed(1)} cm²`]],
});
export const EXTRAS: ExtraSpec[] = [
  extra({ id: 'cam-actio-full', brand: 'Actio', name: 'Actio 12 with mount', mass: 172, price: 399, size: [71, 51, 34], cda: 0.0034, form: 'actioncam', blurb: L('Full size action camera in a 3D printed cradle. Feels like a passenger.', '3D baskı yuvada tam boy aksiyon kamerası. Yolcu taşımak gibi.') }),
  extra({ id: 'cam-actio-naked', brand: 'Actio', name: 'Actio Naked', mass: 42, price: 239, size: [52, 38, 21], cda: 0.0016, form: 'nakedcam', blurb: L('Stripped camera: no screen, no battery, all of the picture.', 'Soyulmuş kamera: ekran yok, batarya yok, görüntünün tamamı var.') }),
  extra({ id: 'cam-thumb', brand: 'Actio', name: 'Thumb 2', mass: 29, price: 219, size: [24, 24, 55], cda: 0.0009, form: 'thumbcam', blurb: L('Thumb sized 4K camera with an ND filter.', 'ND filtreli, parmak boyunda 4K kamera.') }),
  extra({ id: 'gps-m10', brand: 'Halden', name: 'GPS M10', mass: 8.4, price: 22, size: [18, 8, 18], cda: 0.0002, form: 'gps', blurb: L('Ceramic patch on a rear TPU mount. A real quad finds its way home with it, here it only adds its weight.', 'Arkada TPU yuvada seramik anten. Gerçek drone evin yönünü bununla bulur, burada yalnızca ağırlığını taşırsın.') }),
  extra({ id: 'led-bar', brand: 'Fener', name: 'Tail Bar', mass: 3.2, price: 7, size: [38, 9, 3], cda: 0.0001, form: 'ledbar', blurb: L('Eight addressable LEDs under the tail so others see you leave.', 'Kuyrukta sekiz adreslenebilir LED, rakiplerin gidişini izlesin.') }),
  extra({ id: 'led-arms', brand: 'Fener', name: 'Arm Strips', mass: 6.5, price: 12, size: [10, 2, 60], cda: 0.0001, form: 'armled', blurb: L('Race wing lighting along all four arms.', 'Dört kol boyunca yarış ışığı.') }),
  extra({ id: 'buzzer', brand: 'Fener', name: 'Scream 100', mass: 5.5, price: 11, size: [15, 10, 21], cda: 0.0001, form: 'buzzer', blurb: L('Self powered buzzer for the tall grass.', 'Uzun otlar için kendi pili olan buzzer.') }),
  extra({ id: 'finder', brand: 'Fener', name: 'Lost Beacon', mass: 7.8, price: 35, size: [16, 9, 26], cda: 0.0002, form: 'finder', blurb: L('Tracker beacon with its own tiny pack.', 'Kendi minik pili olan takip vericisi.') }),
  extra({ id: 'tpu-skids', brand: 'Atölye', name: 'Skid Set', mass: 7.2, price: 6, size: [14, 12, 14], cda: 0.0003, form: 'skid', blurb: L('Four printed feet that save the battery strap and the belly.', 'Göbeği ve kayışı kurtaran dört baskı ayak.') }),
  extra({ id: 'tpu-bumpers', brand: 'Atölye', name: 'Arm Bumpers', mass: 11.5, price: 8, size: [30, 9, 22], cda: 0.0006, form: 'bumper', blurb: L('Motor protectors for brick lovers.', 'Tuğla sevenler için motor koruyucular.') }),
  extra({ id: 'prop-guards-5', brand: 'Atölye', name: 'Trainer Guards', mass: 46, price: 12, size: [150, 8, 150], cda: 0.0042, form: 'guard', blurb: L('Clip-on hoops for the first weeks. Slow, ugly, priceless.', 'İlk haftalar için takmalı halkalar. Yavaş, çirkin, paha biçilmez.') }),
  extra({ id: 'nd-filter', brand: 'Atölye', name: 'ND Set', mass: 2.4, price: 18, size: [20, 20, 3], cda: 0, form: 'ndfilter', blurb: L('Screw-on neutral density filter for real motion blur in the footage.', 'Görüntüde gerçek hareket bulanıklığı için vidalı ND filtre.') }),
];
