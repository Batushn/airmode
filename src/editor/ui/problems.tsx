// What the checks found. A click goes to the place.
import { L, t } from '../../core/i18n';
import type { MapProblem } from '../../world/validate';
import { Icon } from '../../ui/kit';
import { getXform, refGate, refObject, refSpawn } from '../xform';
import type { Editor } from '../editor';
import { Section, useEditor } from './context';
import { nameOf } from './outliner';

function show(ed: Editor, p: MapProblem): void {
  const c = p.course && ed.map.courses.find((x) => x.id === p.course), g = c && p.gate !== undefined ? c.gates[p.gate] : undefined;
  const ref = p.object ? refObject(p.object) : g?.object ? refObject(g.object) : g && c ? refGate(c.id, p.gate!) : p.spawn !== undefined ? refSpawn(p.spawn) : null;
  if (c) ed.courseId.value = c.id;
  if (!ref || !getXform(ed.map, ref, ed.ground)) { if (p.course) ed.setTab('course'); return; }
  ed.setTool('select');
  ed.setSelection([ref], 'set', false);
  ed.focusSelection();
}
/** The checks know pieces by their id, people know them by their name. */
const named = (ed: Editor, text: string): string => text.replace(/“(o\d+)”/g, (all, id: string) => { const o = ed.object(id); return o ? `“${nameOf(o)}”` : all; });
export function ProblemList({ filter = () => true, all }: { filter?: (p: MapProblem) => boolean; /** Also says when everything is fine. */ all?: boolean }) {
  const ed = useEditor(), list = ed.problems.value.filter(filter);
  if (!list.length && !all) return null;
  return (
    <Section id="problems" title={list.length ? t(L(`Check: ${list.length}`, `Denetim: ${list.length}`)) : t(L('Check', 'Denetim'))}>
      {!list.length && <p class="ed-note ed-good"><Icon name="check" size={1} />{t(L('Everything is in order.', 'Her şey yolunda.'))}</p>}
      <ul class="ed-problems">{list.slice(0, 40).map((p, i) => <li key={i}><button type="button" class={p.level} onClick={() => show(ed, p)}><Icon name={p.level === 'error' ? 'warning' : 'info'} size={1} /><span>{named(ed, t(p.text))}</span></button></li>)}</ul>
    </Section>
  );
}
