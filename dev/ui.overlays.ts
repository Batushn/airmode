// Every situation of the in-game interface, by name.
import { L } from '../src/core/i18n';
import { paused, route } from '../src/core/store';
import { PRESETS } from '../src/drone/presets';
import type { InputFrame, MapDef, RaceState, Recording } from '../src/core/types';
import { infoOf, pendingMap } from '../src/ui/content';
import { hud, resetHud, sticks, type LessonView, type PromptKind } from '../src/ui/hud-state';
import type { fakeApp } from './ui.app';
import { MAPS } from './ui.fixtures';

const race = (p: Partial<RaceState> = {}): RaceState => ({ phase: 'running', time: 31.482, lap: 2, laps: 3, gate: 5, gates: 9, splits: [], lapTimes: [25.914], best: 78.41, delta: -.214, countdown: 0, ...p });
const lesson: LessonView = {
  id: 'hover', title: L('Hold a hover', 'Havada asılı kal'), step: 2, steps: 5, stepTitle: L('Stay in the box', 'Kutunun içinde kal'),
  text: L('Keep the drone inside the painted box for eight seconds. Small throttle moves, wait, then correct.', 'Drone’u sekiz saniye boyunca boyalı kutunun içinde tut. Gazı azıcık oynat, bekle, sonra düzelt.'),
  focus: L('Watch the horizon, not the ground', 'Yere değil ufka bak'),
  goals: [{ label: L('Between 1 and 3 m high', '1 ile 3 m arasında'), done: true, value: '2.1 m' }, { label: L('Inside the box', 'Kutunun içinde'), done: false, progress: .62, value: '5.0 s' }, { label: L('Lean under 12°', 'Eğim 12°’nin altında'), done: false, value: '7°' }],
  progress: .62, anim: { loop: 2, keys: [{ t: 0, throttle: .3 }, { t: .5, throttle: .38, pitch: .1 }, { t: 1, throttle: .27, roll: -.12 }, { t: 1.5, throttle: .33 }, { t: 2, throttle: .3 }], focus: ['throttle'] }, skip: () => undefined, demo: () => undefined,
};

export const OVERLAYS = ['loading', 'loading-lesson', 'arm', 'throttle', 'switch', 'tilted', 'turtle', 'no_input', 'throttle_up', 'countdown', 'go', 'race', 'lap', 'missed', 'lesson', 'lesson-wait', 'freestyle', 'crash', 'battery', 'bounds', 'failsafe', 'stats', 'pause', 'result', 'result-lesson', 'result-freestyle', 'result-slow', 'lost', 'photo', 'replay', 'touch'] as const;
export type OverlayName = (typeof OVERLAYS)[number];

export async function showOverlay(name: string, fake: ReturnType<typeof fakeApp>, source: InputFrame['source'], mapId = 'meadow-gp'): Promise<void> {
  const map: MapDef = await MAPS.find((m) => m.id === mapId)!.load(), course = map.courses[0]!, drone = PRESETS[0]!;
  fake.stop();
  resetHud();
  hud.loading.value = null;
  paused.value = false;
  pendingMap.value = infoOf(map);
  hud.source.value = source;
  hud.showStats.value = name === 'stats';
  Object.assign(sticks, { roll: .24, pitch: .38, yaw: -.12, throttle: .46 });
  const on = { race: () => { hud.course.value = course; hud.race.value = race(); hud.clock.value = 31.482; } };
  switch (name as OverlayName) {
    case 'loading': case 'loading-lesson': hud.loading.value = { req: { map, mode: name === 'loading' ? 'race' : 'lesson', course: name === 'loading' ? course.id : undefined, drone } as never, map, progress: .58, label: L('Planting grass', 'Çimler ekiliyor') }; break;
    case 'arm': case 'throttle': case 'switch': case 'tilted': case 'turtle': case 'no_input': hud.prompt.value = name as PromptKind; break;
    case 'throttle_up': on.race(); hud.clock.value = 0; hud.race.value = race({ phase: 'staging', time: 0, lap: 1, gate: 0, lapTimes: [], delta: undefined }); hud.prompt.value = 'throttle_up'; break;
    case 'countdown': case 'go': on.race(); hud.clock.value = 0; hud.race.value = race(name === 'go' ? { time: .2, lap: 1, gate: 0, delta: undefined } : { phase: 'countdown', countdown: 2, time: 0, lap: 1, gate: 0, lapTimes: [], delta: undefined }); break;
    case 'race': on.race(); hud.split.value = { id: 1, gate: 4, time: 31.48, delta: -.214 }; break;
    case 'lap': on.race(); hud.race.value = race({ gate: 1, lap: 3, lapTimes: [25.914, 25.402] }); hud.lap.value = { id: 1, lap: 2, laps: 3, time: 25.402, best: true, delta: -.512 }; hud.speed.value = .5; break;
    case 'missed': on.race(); hud.race.value = race({ missed: true, delta: .84 }); break;
    case 'lesson': hud.lesson.value = lesson; break;
    case 'lesson-wait': hud.lesson.value = { ...lesson, step: 0, goals: [], progress: undefined, waiting: true, next: () => undefined, tip: L('You overcorrected. Half the stick is plenty here.', 'Fazla düzelttin. Burada stick’in yarısı yeter de artar.') }; break;
    case 'freestyle': hud.freestyle.value = { score: 18450, combo: 3200, multiplier: 4, hold: .7, timeLeft: 74 }; hud.tricks.value = [{ id: 1, name: L('Power loop', 'Power loop'), points: 800, combo: 2 }, { id: 2, name: L('Split-S', 'Split-S'), points: 650, combo: 3 }, { id: 3, name: L('Matty flip', 'Matty flip'), points: 1400, combo: 4 }]; break;
    case 'crash': hud.crash.value = { kind: 'crash', resetIn: 2.4 }; break;
    case 'battery': hud.battery.value = { level: 'critical', cell: 3.2, percent: 6 }; hud.note.value = { id: 1, text: L('Angle mode', 'Angle mod') }; break;
    case 'bounds': hud.bounds.value = { seconds: 4 }; break;
    case 'failsafe': hud.failsafe.value = { seconds: 1.2 }; hud.battery.value = { level: 'low', cell: 3.4, percent: 14 }; break;
    case 'stats': on.race(); hud.stats.value = { fps: 143, frameMs: 6.9, gpuMs: 5.2, simMs: .8, calls: 512, triangles: 1420000, scale: .92, inputMs: 2.4, inputHz: 496 }; break;
    case 'pause': on.race(); paused.value = true; break;
    case 'result': hud.result.value = { kind: 'race', map, drone: 'Kırlangıç Race', course, time: 76.284, laps: [25.914, 25.402, 24.968], medal: 'gold', previous: 78.41, best: true, next: { label: L('Next course', 'Sıradaki parkur'), run: () => undefined }, save: async () => undefined, watch: () => undefined }; break;
    case 'result-slow': hud.result.value = { kind: 'race', map, drone: 'Vanta 5', course, time: 128.93, laps: [44.02, 41.8, 43.11], previous: 101.2, save: async () => undefined, watch: () => undefined }; break;
    case 'result-lesson': hud.result.value = { kind: 'lesson', map, drone: 'Okul', lesson: { id: 'hover', title: L('Hold a hover', 'Havada asılı kal'), note: L('A steady hover is the base of everything else. Next you learn to land without a bounce.', 'Sakin bir hover her şeyin temeli. Sırada zıplamadan inmek var.') }, stars: 2, goals: [{ label: L('Lesson flown to the end', 'Ders sonuna kadar uçuldu'), done: true, star: 1 }, { label: L('Without a reset', 'Reset atmadan'), done: true, star: 2 }, { label: L('Less than 25 cm of drift', '25 cm’den az kayma'), done: false, value: '31 cm', star: 3 }], next: { label: L('Next lesson', 'Sıradaki ders'), run: () => undefined } }; break;
    case 'result-freestyle': hud.result.value = { kind: 'freestyle', map, drone: 'Vanta 5', score: 48250, previousScore: 41900, best: true, tricks: [{ name: L('Power loop', 'Power loop'), count: 4, points: 9200 }, { name: L('Split-S', 'Split-S'), count: 6, points: 7800 }, { name: L('Matty flip', 'Matty flip'), count: 2, points: 5600 }, { name: L('Proximity', 'Yakın geçiş'), count: 11, points: 4100 }], save: async () => undefined }; break;
    case 'lost': hud.lostController.value = { name: 'Poyraz TX16' }; break;
    case 'photo': hud.photo.value = true; break;
    case 'replay': fake.replay({ version: 1, hz: 50, stride: 12, data: new Float32Array(), drone, map: map.id, course: course.id, time: 78.41, date: '2026-11-12T18:24:00.000Z' } satisfies Recording, 31.4); break;
    case 'touch': on.race(); hud.source.value = 'touch'; break;
  }
  route.value = { screen: 'game', arg: map.id, mode: 'race' };
}
