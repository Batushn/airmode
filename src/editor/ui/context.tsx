// Small parts that every panel of the designer uses.
import type { ComponentChildren } from 'preact';
import { createContext } from 'preact';
import { useContext, useState } from 'preact/hooks';
import { L, t } from '../../core/i18n';
import type { L10n, Vec3 } from '../../core/types';
import { clickSound, hoverSound, Icon, NumberField, type IconName } from '../../ui/kit';
import { int } from '../../ui/lib/format';
import { decimal } from '../../ui/kit/units';
import type { Designer } from '../index';
import type { Editor } from '../editor';
import { EdIcon, type EdIconName } from './icons';

export const DesignerContext = createContext<Designer | null>(null);
export const useDesigner = (): Designer => useContext(DesignerContext)!;
export const useEditor = (): Editor => useDesigner().editor.value!;

export type AnyIcon = IconName | { ed: EdIconName };
export function Glyph({ icon, size }: { icon: AnyIcon; size?: number }) { return typeof icon === 'string' ? <Icon name={icon} size={size} /> : <EdIcon name={icon.ed} size={size} />; }

/** Square tool button. A white plate means "on". */
export function ToolButton({ icon, label, keys, on, onClick, disabled, text, class: cls = '' }: { icon: AnyIcon; class?: string; label: L10n; keys?: string; on?: boolean; onClick: () => void; disabled?: boolean; /** Shown next to the icon. */ text?: string }) {
  const name = t(label);
  return (
    <button type="button" class={`ed-tool ${on ? 'on' : ''} ${text ? 'ed-tool-text' : ''} ${cls}`} aria-pressed={on} aria-label={name} title={keys ? `${name}  (${keys})` : name} disabled={disabled}
      onPointerEnter={hoverSound} onClick={() => { clickSound(); onClick(); }}><Glyph icon={icon} />{text && <span>{text}</span>}</button>
  );
}

export function Section({ title, end, children, open = true, id }: { title: string; end?: ComponentChildren; children: ComponentChildren; open?: boolean; id?: string }) {
  const [on, set] = useState(() => (id ? folded.get(id) ?? open : open));
  const flip = (): void => { set(!on); if (id) folded.set(id, !on); };
  return (
    <section class={`ed-sec ${on ? '' : 'ed-sec-shut'}`}>
      <header><button type="button" aria-expanded={on} onClick={flip}><Icon name="chevron" size={0.8} /><h3>{title}</h3></button>{end}</header>
      {on && <div class="ed-sec-body">{children}</div>}
    </section>
  );
}
/** Folding survives switching between panels. */
const folded = new Map<string, boolean>();

const AXES = ['x', 'y', 'z'] as const;
/** Three numbers with the axis colours of the gizmo. A value that differs between the selected things shows a dash. */
export function VecField({ label, value, mixed, step, unit, onChange, disabled }: { label: string; value: Vec3; mixed?: [boolean, boolean, boolean]; step: number; unit?: string; onChange: (axis: 0 | 1 | 2, v: number) => void; disabled?: boolean }) {
  return (
    <div class="ed-vec" role="group" aria-label={label}>
      <span class="ed-vec-name">{label}</span>
      {AXES.map((a, i) => (
        <span key={a} class={`ed-axis ed-axis-${a}`}><i>{a.toUpperCase()}</i>
          <NumberField size="s" label={`${label} ${a.toUpperCase()}`} value={value[i]} step={step} unit={unit} disabled={disabled} format={mixed?.[i] ? () => '—' : (v) => decimal(String(Number(v.toFixed(3))))} onChange={(v) => onChange(i as 0 | 1 | 2, v)} />
        </span>
      ))}
    </div>
  );
}
/** Grouped whole numbers and broken ones, both in the language of the interface. Times keep the point, like everywhere in the game. */
export const fmt = (n: number, d = 0): string => (d ? decimal(n.toFixed(d)) : int(n));
export const SECOND = L('s', 'sn');
export const seconds = (s: number): string => (s >= 60 ? `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}` : `${s.toFixed(1)} ${t(SECOND)}`);
export { t };
