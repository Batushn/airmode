// Pictures and drawings of maps: photo with fallback, plan of the course like on a race programme, medal scale.
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { CSSProperties } from 'preact';
import { db } from '../../core/db';
import { L, t } from '../../core/i18n';
import type { CourseDef, MapDef, Vec3 } from '../../core/types';
import { pictures } from '../content';
import { MEDAL, MEDALS, time, type MedalId } from './format';

/** Gate positions seen from above. Gates that sit on an object take its place. */
export function gatePoints(map: Pick<MapDef, 'objects'>, course: CourseDef): Vec3[] {
  const objects = new Map(map.objects.map((o) => [o.id, o]));
  return course.gates.flatMap((g): Vec3[] => { const p = g.pos ?? (g.object ? objects.get(g.object)?.pos : undefined); return p ? [p] : []; });
}

export interface Plan { path: string; gates: { x: number; y: number; a: number }[]; box: [number, number, number, number]; length: number }
/** Smooth line through the gates (or the racing line of the course), fitted into a box of 100 units. */
export function coursePlan(map: Pick<MapDef, 'objects'>, course: CourseDef): Plan | null {
  const gates = gatePoints(map, course);
  const line = course.line && course.line.length > 3 ? course.line : gates;
  if (line.length < 2) return null;
  const closed = course.kind === 'race' || course.kind === 'whoop';
  const all = [...line, ...gates], xs = all.map((p) => p[0]), zs = all.map((p) => p[2]);
  const x0 = Math.min(...xs), z0 = Math.min(...zs), w = Math.max(...xs) - x0, h = Math.max(...zs) - z0, k = 100 / Math.max(w, h, 1);
  const X = (p: Vec3) => (p[0] - x0) * k, Y = (p: Vec3) => (p[2] - z0) * k;
  const n = line.length, at = (i: number) => line[closed ? (i + n) % n : Math.min(n - 1, Math.max(0, i))]!;
  let d = `M${X(line[0]!).toFixed(1)} ${Y(line[0]!).toFixed(1)}`, length = 0;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${(X(b) + (X(c) - X(a)) / 6).toFixed(1)} ${(Y(b) + (Y(c) - Y(a)) / 6).toFixed(1)} ${(X(c) - (X(e) - X(b)) / 6).toFixed(1)} ${(Y(c) - (Y(e) - Y(b)) / 6).toFixed(1)} ${X(c).toFixed(1)} ${Y(c).toFixed(1)}`;
    length += Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]);
  }
  return {
    path: d, length, box: [-8, -8, w * k + 16, h * k + 16],
    gates: gates.map((p, i) => { const q = gates[(i + 1) % gates.length]!, r = gates[(i - 1 + gates.length) % gates.length]!; return { x: X(p), y: Y(p), a: Math.atan2(Y(q) - Y(r), X(q) - X(r)) * 180 / Math.PI }; }),
  };
}

export function CoursePlan({ map, course, gate, class: cls }: { map: Pick<MapDef, 'objects'>; course: CourseDef; /** Highlights the next gate */ gate?: number; class?: string }) {
  const plan = useMemo(() => coursePlan(map, course), [map, course]);
  if (!plan) return null;
  return (
    <svg class={`plan ${cls ?? ''}`} viewBox={plan.box.join(' ')} role="img" aria-label={t(L('Plan of the course', 'Parkur planı'))}>
      <path d={plan.path} class="plan-edge" /><path d={plan.path} class="plan-line" />
      {plan.gates.map((g, i) => <path key={i} d="M0 -4.2V4.2" class={`plan-gate ${i === 0 ? 'start' : ''} ${i === gate ? 'on' : ''}`} transform={`translate(${g.x.toFixed(1)} ${g.y.toFixed(1)}) rotate(${g.a.toFixed(0)})`} />)}
    </svg>
  );
}

/** Photo of a map. Without a picture the plain graphite ground stays, the name is always beside it. */
export function MapPicture({ id, small, class: cls, lazy }: { id: string; small?: boolean; class?: string; lazy?: boolean }) {
  const own = id.startsWith('user-');
  const [bad, setBad] = useState(own), [mine, setMine] = useState<string | null>(null);
  // Maps of the pilot have a picture that the designer took and stored in the browser
  useEffect(() => {
    setBad(own); setMine(null);
    if (!own) return undefined;
    let url: string | null = null, live = true;
    db.get<Blob>('cache', `map-thumb/${id}`).then((b) => { if (b && live) { setMine((url = URL.createObjectURL(b))); setBad(false); } }, () => undefined);
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [id]);
  return bad ? <span class={`pic pic-none ${cls ?? ''}`} aria-hidden="true" /> : <img class={`pic ${cls ?? ''}`} src={mine ?? pictures.url(id, !!small)} alt="" loading={lazy ? 'lazy' : undefined} decoding="async" draggable={false} onError={() => setBad(true)} />;
}

/** Medal disc: a colour, a ring and a letter free shape per rank, so it can be told apart without colour. */
export function MedalMark({ medal, size = 1.5 }: { medal?: MedalId; size?: number }) {
  const n = medal ? { bronze: 1, silver: 2, gold: 3, author: 4 }[medal] : 0;
  return (
    <svg class={`medal medal-${medal ?? 'none'}`} viewBox="0 0 24 24" style={{ width: `${size}rem`, height: `${size}rem` }} role="img" aria-label={medal ? t(MEDAL[medal]) : t(L('No medal yet', 'Henüz madalya yok'))}>
      <circle cx="12" cy="12" r="10" class="medal-disc" />
      {medal === 'author' ? <path d="m12 5.2 1.9 4.3 4.6.4-3.5 3.1 1.1 4.6-4.1-2.5-4.1 2.5 1.1-4.6-3.5-3.1 4.6-.4z" class="medal-sign" />
        : n > 0 && Array.from({ length: n }, (_, i) => <path key={i} d={`M${12 + (i - (n - 1) / 2) * 4.2} 7.5v9`} class="medal-bar" />)}
    </svg>
  );
}

/** A course from the map designer starts without medal times: all of them are 0. */
export const hasMedals = (m: CourseDef['medals']): boolean => MEDALS.every((k) => m[k] > 0);
/** Graduated time scale with the four medal times and the pilot's own time as the needle. Faster is right. */
export function MedalScale({ medals, best, now }: { medals: CourseDef['medals']; best?: number; /** Time of the run that was just flown */ now?: number }) {
  const mine = now ?? best;
  if (!hasMedals(medals)) return <p class="t-small t-muted">{t(L('This course has no medal times yet. In the map designer the autopilot can fly it and set them.', 'Bu parkurda henüz madalya süresi yok. Harita tasarımında parkuru otopilota uçurtarak ayarlayabilirsin.'))}</p>;
  const slow = Math.max(medals.bronze * 1.06, Math.min(mine ?? 0, medals.bronze * 1.35)), fast = Math.min(medals.author * .97, (mine ?? Infinity) * .985);
  const p = (s: number) => Math.min(1, Math.max(0, (slow - s) / (slow - fast)));
  const style = (s: number) => ({ '--p': p(s) }) as CSSProperties;
  const next = [...MEDALS].reverse().find((k) => mine === undefined || mine > medals[k]);
  return (
    <div class="mscale">
      <div class="mscale-bar" aria-hidden="true">
        <div class="mscale-fill" style={{ transform: `scaleX(${mine === undefined ? 0 : p(mine)})` }} />
        {MEDALS.map((k) => <i key={k} style={style(medals[k])} class={mine !== undefined && mine <= medals[k] ? 'done' : ''} />)}
        {mine !== undefined && <b style={style(mine)} />}
        {now !== undefined && best !== undefined && best !== now && <u style={style(best)} />}
      </div>
      <ul class="mscale-rows">
        {[...MEDALS].reverse().map((k) => <li key={k} class={mine !== undefined && mine <= medals[k] ? 'done' : ''}><MedalMark medal={k} size={1.35} /><span>{t(MEDAL[k])}</span><span class="t-num">{time(medals[k], 2)}</span></li>)}
      </ul>
      <p class="t-small t-muted">{mine === undefined ? t(L('No time yet. Finish the course to set one.', 'Henüz süren yok. Parkuru bitir, süren yazılsın.')) : next === 'author' ? t(L('{d} s to the author time', 'Yapımcı süresine {d} s kaldı'), { d: (mine - medals.author).toFixed(2) }) : next ? t(L('{d} s to {m}', '{m} için {d} s'), { d: (mine - medals[next]).toFixed(2), m: t(MEDAL[next]).toLowerCase() }) : t(L('You beat the author time.', 'Yapımcı süresini geçtin.'))}</p>
    </div>
  );
}

/** Difficulty as five divisions of a gauge. */
export function Difficulty({ value, label }: { value: number; label: string }) {
  return <span class="diff" role="img" aria-label={label}>{[1, 2, 3, 4, 5].map((i) => <i key={i} class={i <= value ? 'on' : ''} />)}</span>;
}
