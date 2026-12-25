// Skill marks of the coach over the last flights: where the pilot stands, and what to train next.
import { useEffect, useState } from 'preact/hooks';
import { L, t } from '../../core/i18n';
import { loadSkills, skillCurve, skillHistory, skillLevels, type SkillLevel } from '../../game/coach';
import { lessons } from '../content';
import { Button, EmptyState } from '../kit';
import { date } from '../lib/format';
import { startLesson } from './train';

const W = 220, H = 44, PAD = 5, SHOWN = 30;

export function Skills() {
  useEffect(() => { void loadSkills(); }, []);
  const list = skillHistory.value, levels = skillLevels(list);
  if (!levels.length) return <EmptyState icon="train" title={t(L('No marks yet', 'Henüz not yok'))} text={t(L('Fly a race, a freestyle run or a lesson. The coach watches your sticks, turns and gates and writes the marks down here.', 'Bir yarış, bir freestyle uçuşu ya da bir ders uç. Eğitmen stick’lerini, virajlarını ve kapılarını izler, notlarını buraya yazar.'))} />;
  return (
    <div class="skills" data-hit>
      <p class="train-blurb">{t(L('Marks out of 100, weakest first. The line shows your last flights.', '100 üzerinden notlar, en zayıfı üstte. Çizgi son uçuşlarını gösterir.'))}</p>
      <ol>{levels.map((l) => <Row key={l.info.id} level={l} />)}</ol>
    </div>
  );
}

function Row({ level: { info, now, change, flights } }: { level: SkillLevel }) {
  const [at, setAt] = useState<number | null>(null);
  const curve = skillCurve(skillHistory.value, info.id).slice(-SHOWN), n = curve.length, lesson = lessons.value.find((x) => x.id === info.lesson);
  const x = (i: number): number => (n < 2 ? W - PAD : PAD + (i / (n - 1)) * (W - 2 * PAD)), y = (v: number): number => H - PAD - (Math.max(0, Math.min(100, v)) / 100) * (H - 2 * PAD);
  const i = at ?? n - 1, p = curve[i]!;
  const move = (e: PointerEvent): void => { const r = (e.currentTarget as Element).getBoundingClientRect(); setAt(Math.max(0, Math.min(n - 1, Math.round((((e.clientX - r.left) / r.width) * W - PAD) / ((W - 2 * PAD) / Math.max(1, n - 1)))))); };
  const word = change >= 3 ? t(L('up {n}', '{n} arttı'), { n: change }) : change <= -3 ? t(L('down {n}', '{n} düştü'), { n: -change }) : t(L('steady', 'aynı'));
  return (
    <li>
      <div class="skill-name"><b>{t(info.name)}</b><span>{t(info.hint)}</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={t(L('{s}: {v} of 100 over {n} flights, {w}', '{s}: {n} uçuşta 100 üzerinden {v}, {w}'), { s: t(info.name), v: now, n: flights, w: word })} onPointerMove={move} onPointerLeave={() => setAt(null)}>
        <line class="skill-base" x1={PAD} x2={W - PAD} y1={y(0)} y2={y(0)} />
        {at !== null && <line class="skill-cursor" x1={x(i)} x2={x(i)} y1={PAD} y2={H - PAD} />}
        {n > 1 && <polyline class="skill-line" points={curve.map((c, k) => `${x(k).toFixed(1)},${y(c.smooth).toFixed(1)}`).join(' ')} />}
        <circle class="skill-dot" cx={x(i)} cy={y(at === null ? p.smooth : p.value)} r="4" />
      </svg>
      <p class="skill-mark"><b class="t-num">{at === null ? now : Math.round(p.value)}</b><span>{at === null ? word : date(p.date)}</span></p>
      {lesson && <Button size="s" icon="train" onClick={() => startLesson(lesson)}>{t(lesson.title)}</Button>}
    </li>
  );
}
