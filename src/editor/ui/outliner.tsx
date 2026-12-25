// List of what stands on the map: find, select, hide, lock.
import { signal } from '@preact/signals';
import { useMemo } from 'preact/hooks';
import { L, t } from '../../core/i18n';
import type { ObjectDef } from '../../core/types';
import { getPrefab } from '../../world/prefabs/registry';
import { Icon, TextField } from '../../ui/kit';
import { fold } from '../search';
import { refObject } from '../xform';
import { useEditor } from './context';
import { EdIcon } from './icons';

const query = signal('');
/** Long lists are cut: the search is quicker than scrolling through thousands of rows. */
const MAX_ROWS = 400;
export const nameOf = (o: ObjectDef): string => { const d = getPrefab(o.prefab); return d ? t(d.name) : o.prefab; };

export function Outliner() {
  const ed = useEditor(), map = ed.history.map.value, sel = new Set(ed.history.sel.value), locked = ed.locked.value, hidden = ed.hidden.value, q = fold(query.value);
  const gates = useMemo(() => new Map(map.courses.flatMap((c) => c.gates.flatMap((g, i) => (g.object ? [[g.object, i + 1] as const] : [])))), [map.courses]);
  const list = useMemo(() => map.objects.filter((o) => !q || fold(`${nameOf(o)} ${o.id} ${o.group ?? ''}`).includes(q)), [map.objects, q]);
  const kinds = useMemo(() => {
    const m = new Map<string, ObjectDef[]>();
    for (const o of list) { const k = o.prefab; const l = m.get(k); if (l) l.push(o); else m.set(k, [o]); }
    return [...m.values()].sort((a, b) => nameOf(a[0]).localeCompare(nameOf(b[0])));
  }, [list]);
  let rows = 0;
  const flags = (ids: string[]) => {
    const h = ids.every((i) => hidden.has(i)), k = ids.every((i) => locked.has(i));
    return (
      <span class="ed-row-flags">
        <button type="button" class={h ? 'on' : ''} aria-pressed={h} title={t(h ? L('Show', 'Göster') : L('Hide while editing', 'Düzenlerken gizle'))} onClick={() => ed.setHidden(ids, !h)}>{h ? <EdIcon name="hide" size={1} /> : <Icon name="eye" size={1} />}</button>
        <button type="button" class={k ? 'on' : ''} aria-pressed={k} title={t(k ? L('Unlock', 'Kilidi aç') : L('Lock', 'Kilitle'))} onClick={() => ed.setLocked(ids, !k)}>{k ? <Icon name="lock" size={1} /> : <EdIcon name="unlock" size={1} />}</button>
      </span>
    );
  };
  const pick = (ids: string[], e: MouseEvent, focus = false): void => { ed.setTool('select'); ed.setSelection(ids.filter((i) => !locked.has(i)).map(refObject), e.shiftKey || e.ctrlKey || e.metaKey ? 'toggle' : 'set', false); if (focus) ed.focusSelection(); };
  return (
    <>
      <TextField class="ed-search" hideLabel label={t(L('Search the map', 'Haritada ara'))} placeholder={t(L('Search the map', 'Haritada ara'))} icon="search" value={query.value} onChange={(v) => { query.value = v; }} />
      <div class="ed-outline">
        {!map.objects.length && <p class="ed-none">{t(L('The map is empty. Pick a piece from the library and click into the scene.', 'Harita boş. Kitaplıktan bir parça seç ve sahneye tıkla.'))}</p>}
        {kinds.map((os) => {
          const ids = os.map((o) => o.id);
          return (
            <div key={os[0].prefab}>
              <div class={`ed-row ed-row-kind ${ids.every((i) => sel.has(refObject(i))) ? 'on' : ''}`}><button type="button" onClick={(e) => pick(ids, e)} onDblClick={(e) => pick(ids, e, true)}><b>{nameOf(os[0])}</b><span class="t-num">{os.length}</span></button>{flags(ids)}</div>
              {(q || os.length <= 12 || ids.some((i) => sel.has(refObject(i)))) && os.map((o) => (++rows > MAX_ROWS ? null : (
                <div key={o.id} class={`ed-row ${sel.has(refObject(o.id)) ? 'on' : ''} ${hidden.has(o.id) ? 'off' : ''}`}>
                  <button type="button" onClick={(e) => pick([o.id], e)} onDblClick={(e) => pick([o.id], e, true)}><span>{o.id}{o.group ? ` · ${o.group}` : ''}</span>{gates.has(o.id) && <span class="ed-num">{gates.get(o.id)}</span>}</button>{flags([o.id])}
                </div>
              )))}
            </div>
          );
        })}
      </div>
    </>
  );
}
