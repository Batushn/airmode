// Everything that can be placed: search, kinds, favourites, last used. Click to place, drag into the scene, star to keep.
import { signal } from '@preact/signals';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { L, lang, t } from '../../core/i18n';
import type { PrefabCategory, PrefabDef } from '../../core/types';
import { allPrefabs, getPrefab } from '../../world/prefabs/registry';
import { clickSound, Icon, Slider, TextField, Toggle } from '../../ui/kit';
import { CATEGORY_NAME, searchPrefabs } from '../search';
import { useDesigner, useEditor } from './context';
import { Outliner } from './outliner';

type Filter = 'all' | 'fav' | 'recent' | PrefabCategory;
const query = signal(''), filter = signal<Filter>('all'), side = signal<'library' | 'list'>('library');

export function Library() {
  return (
    <>
      <div class="ed-switch" role="tablist" aria-label={t(L('Library or list', 'Kitaplık ya da liste'))}>
        <button type="button" role="tab" aria-selected={side.value === 'library'} onClick={() => { clickSound(); side.value = 'library'; }}>{t(L('Library', 'Kitaplık'))}</button>
        <button type="button" role="tab" aria-selected={side.value === 'list'} onClick={() => { clickSound(); side.value = 'list'; }}>{t(L('On the map', 'Haritada'))}</button>
      </div>
      {side.value === 'library' ? <Shelf /> : <Outliner />}
    </>
  );
}

function Shelf() {
  const ed = useEditor(), pr = ed.prefs.value, all = allPrefabs(), f = filter.value, q = query.value;
  const small = ed.map.scale === 'whoop';
  const cats = useMemo(() => (Object.keys(CATEGORY_NAME) as PrefabCategory[]).filter((c) => all.some((d) => d.category === c)), [all.length]);
  const list = useMemo(() => {
    const from = f === 'fav' ? pr.favourites.map(getPrefab).filter((d) => d !== undefined) : f === 'recent' ? pr.recent.map(getPrefab).filter((d) => d !== undefined) : f === 'all' ? all : all.filter((d) => d.category === f);
    // In a room for tiny drones, furniture and small gates come before the big ones
    const rank = (d: PrefabDef): number => cats.indexOf(d.category) + (small && !d.tags?.some((x) => x === 'whoop' || x === 'indoor') ? 100 : 0);
    // A search looks everywhere, whatever kind is open
    return q.trim() ? searchPrefabs(q, all) : f === 'all' ? [...from].sort((a, b) => rank(a) - rank(b)) : from;
  }, [f, q, pr.favourites, pr.recent, all.length, small, lang.value]);
  const chip = (id: Filter, label: string, icon?: 'star' | 'timer') => (
    <button key={id} type="button" class="ed-chip" aria-pressed={!q && f === id} onClick={() => { clickSound(); filter.value = id; query.value = ''; }}>{icon && <Icon name={icon} size={0.9} />}{label}</button>
  );
  return (
    <>
      <TextField class="ed-search" hideLabel label={t(L('Search pieces', 'Parça ara'))} placeholder={t(L('Search pieces', 'Parça ara'))} icon="search" value={q} onChange={(v) => { query.value = v; }} />
      <div class="ed-chips">
        {chip('all', t(L('All', 'Hepsi')))}{pr.favourites.length > 0 && chip('fav', t(L('Favourites', 'Favoriler')), 'star')}{pr.recent.length > 0 && chip('recent', t(L('Recent', 'Son')), 'timer')}
        {cats.map((c) => chip(c, t(CATEGORY_NAME[c])))}
      </div>
      <div class="ed-shelf" role="listbox" aria-label={t(L('Pieces', 'Parçalar'))}>
        {list.map((d) => <Piece key={d.id} def={d} fav={pr.favourites.includes(d.id)} />)}
        {!list.length && <p class="ed-none">{q ? t(L('Nothing found. Try another word.', 'Bir şey bulunamadı. Başka bir kelime dene.')) : t(L('Nothing here yet.', 'Burada henüz bir şey yok.'))}</p>}
      </div>
      <BrushOptions />
    </>
  );
}

function Piece({ def, fav }: { def: PrefabDef; fav: boolean }) {
  const ed = useEditor();
  const on = ed.tool.value === 'place' && ed.armed.value === def.id;
  return (
    <div class={`ed-piece ${on ? 'on' : ''}`} role="option" aria-selected={on}>
      <button type="button" class="ed-piece-main" draggable title={t(def.name)}
        onClick={() => { clickSound(); if (on) ed.setTool('select'); else ed.startPlacing(def.id); }}
        onDragStart={(e) => { ed.dragging = def.id; e.dataTransfer?.setData('text/plain', def.id); e.dataTransfer?.setDragImage(EMPTY, 0, 0); }}
        onDragEnd={() => { ed.dragging = null; if (ed.tool.peek() === 'place' && ed.place.once) ed.setTool('select'); }}>
        <PieceImage id={def.id} /><span>{t(def.name)}</span>
      </button>
      <button type="button" class={`ed-fav ${fav ? 'on' : ''}`} aria-pressed={fav} aria-label={t(L('Favourite', 'Favori'))} onClick={() => { clickSound(); ed.toggleFavourite(def.id); }}><Icon name={fav ? 'star' : 'star_line'} size={1} /></button>
    </div>
  );
}
const EMPTY = new Image();
EMPTY.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

/** The picture is only rendered once the tile comes into view. */
export function PieceImage({ id }: { id: string }) {
  const thumbs = useDesigner().thumbs, ref = useRef<HTMLSpanElement>(null), seen = useMemo(() => signal(false), [id]);
  useEffect(() => {
    if (!ref.current) return;
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { seen.value = true; io.disconnect(); } }, { rootMargin: '120px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [id]);
  const url = seen.value && thumbs ? thumbs.get(id).value : null;
  return <span class="ed-pic" ref={ref}>{url && <img src={url} alt="" draggable={false} />}</span>;
}

function BrushOptions() {
  const ed = useEditor(), b = ed.place.brush.value;
  if (ed.tool.value !== 'place') return null;
  const set = (p: Partial<typeof b>): void => { ed.place.brush.value = { ...b, ...p }; ed.place.hover(ed.pointer); ed.refreshHints(); };
  const whoop = ed.map.scale === 'whoop';
  return (
    <div class="ed-foot">
      <Toggle label={t(L('Paint many at once', 'Fırçayla çok sayıda yerleştir'))} value={b.on} onChange={(on) => set({ on })} />
      {b.on && <>
        <Slider compact label={t(L('Brush', 'Fırça'))} unit="m" min={0.2} max={whoop ? 5 : 60} step={0.1} value={b.radius} onChange={(radius) => set({ radius })} />
        <Slider compact label={t(L('Spacing', 'Aralık'))} unit="m" min={0.1} max={whoop ? 3 : 30} step={0.1} value={b.spacing} onChange={(spacing) => set({ spacing })} />
        <Slider compact label={t(L('Smallest', 'En küçük'))} unit="×" min={0.2} max={1} step={0.05} value={b.scaleMin} onChange={(scaleMin) => set({ scaleMin })} />
        <Slider compact label={t(L('Largest', 'En büyük'))} unit="×" min={1} max={3} step={0.05} value={b.scaleMax} onChange={(scaleMax) => set({ scaleMax })} />
        <Toggle label={t(L('Random direction', 'Rastgele yön'))} value={b.turn} onChange={(turn) => set({ turn })} />
      </>}
    </div>
  );
}
