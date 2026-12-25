import type { ComponentChildren, CSSProperties } from 'preact';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { L, t } from '../../core/i18n';
import type { L10n } from '../../core/types';
import { Button, IconButton, clickSound, hoverSound, type ButtonProps } from './button';
import { Icon, type IconName } from './icons';
import { inputDevice, pushLayer } from './nav';

// ───────────────────────── tabs

export interface TabItem<T extends string> { id: T; label: string; icon?: IconName; /** Small count or mark after the text. */ badge?: string | number }
/** Horizontal or vertical tabs. The caller renders the panel; give it role="tabpanel". LB/RB on a gamepad switch the tabs with `shoulder`. */
export function Tabs<T extends string>({ tabs, value, onChange, label, vertical, size = 'm', shoulder, class: cls }: { tabs: TabItem<T>[]; value: T; onChange: (id: T) => void; label: string; vertical?: boolean; size?: 's' | 'm'; shoulder?: boolean; class?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const step = (d: number, focus: boolean) => {
    const i = tabs.findIndex((x) => x.id === value), next = tabs[(i + d + tabs.length) % tabs.length];
    if (!next || next.id === value) return;
    clickSound(); onChange(next.id);
    if (focus) (root.current?.querySelector(`[data-tab="${next.id}"]`) as HTMLElement | null)?.focus();
  };
  useEffect(() => {
    if (!shoulder) return;
    const fn = (e: Event) => step((e as CustomEvent<number>).detail, false);
    window.addEventListener('am-shoulder', fn);
    return () => window.removeEventListener('am-shoulder', fn);
  });
  useEffect(() => {
    const el = root.current?.querySelector('[aria-selected="true"]') as HTMLElement | null, box = root.current;
    if (el && box && box.scrollWidth > box.clientWidth) box.scrollTo({ left: el.offsetLeft - box.clientWidth / 2 + el.offsetWidth / 2, behavior: 'smooth' });
  }, [value]);
  return (
    <div ref={root} role="tablist" aria-label={label} aria-orientation={vertical ? 'vertical' : 'horizontal'} class={`k-tabs ${vertical ? 'k-tabs-v' : ''} k-tabs-${size} ${cls ?? ''}`}>
      {tabs.map((x) => (
        <button key={x.id} type="button" role="tab" data-tab={x.id} aria-selected={x.id === value} tabIndex={x.id === value ? 0 : -1} onPointerEnter={hoverSound}
          onClick={() => { if (x.id !== value) { clickSound(); onChange(x.id); } }}
          onKeyDown={(e) => { const d = e.key === (vertical ? 'ArrowDown' : 'ArrowRight') ? 1 : e.key === (vertical ? 'ArrowUp' : 'ArrowLeft') ? -1 : 0; if (d) { e.preventDefault(); e.stopPropagation(); step(d, true); } }}>
          {x.icon && <Icon name={x.icon} size={1.15} />}<span>{x.label}</span>{x.badge !== undefined && <span class="k-badge">{x.badge}</span>}
        </button>
      ))}
    </div>
  );
}

// ───────────────────────── surfaces

/** Graphite panel. `onClick` makes the whole card one button, `selected` turns it into a white number plate. */
export function Card({ children, onClick, selected, disabled, pad = true, label, class: cls, style }: { children: ComponentChildren; onClick?: () => void; selected?: boolean; disabled?: boolean; pad?: boolean; label?: string; class?: string; style?: CSSProperties }) {
  const c = `k-card ${pad ? 'k-card-pad' : ''} ${selected ? 'k-card-on' : ''} ${cls ?? ''}`;
  return onClick
    ? <button type="button" class={`${c} k-card-btn`} style={style} disabled={disabled} aria-label={label} aria-pressed={selected} onPointerEnter={hoverSound} onClick={() => { clickSound(); onClick(); }}>{children}</button>
    : <section class={c} style={style} data-hit aria-label={label}>{children}</section>;
}

/** Heat-shrink sleeve: a small coloured label. `color` is a token name, e.g. '--cat-race'. */
export function Tag({ children, color, icon, class: cls }: { children: ComponentChildren; color?: string; icon?: IconName; class?: string }) {
  return <span class={`k-tag ${color ? 'k-tag-c' : ''} ${cls ?? ''}`} style={color ? { '--c': `var(${color})` } as CSSProperties : undefined}>{icon && <Icon name={icon} size={.95} />}{children}</span>;
}

/** Pairs of name and value in columns, like the rating plate of a motor. */
export function Specs({ rows, class: cls }: { rows: [label: string, value: ComponentChildren][]; class?: string }) {
  return <dl class={`k-specs ${cls ?? ''}`}>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
}

export function EmptyState({ icon, title, text, action }: { icon?: IconName; title: string; text?: string; action?: ComponentChildren }) {
  return <div class="k-empty">{icon && <Icon name={icon} size={2.5} />}<h3 class="t-head">{title}</h3>{text && <p>{text}</p>}{action}</div>;
}

export function Stars({ value, max = 3, size = 1.1, label }: { value: number; max?: number; size?: number; label?: string }) {
  return (
    <span class="k-stars" role="img" aria-label={label ?? t(L('{n} of {m} stars', '{m} yıldızdan {n}'), { n: value, m: max })}>
      {Array.from({ length: max }, (_, i) => <Icon key={i} name={i < value ? 'star' : 'star_line'} size={size} class={i < value ? 'on' : ''} />)}
    </span>
  );
}

/** Linear gauge with graduation. Marks are thresholds, e.g. a current limit; `warn`/`bad` recolour the bar above them. */
export function Meter({ label, value, min = 0, max, unit, format, marks, warn, bad, hideValue, class: cls }: { label: string; value: number; min?: number; max: number; unit?: string; format?: (v: number) => string; marks?: { at: number; label?: string }[]; warn?: number; bad?: number; hideValue?: boolean; class?: string }) {
  const p = Math.min(1, Math.max(0, (value - min) / (max - min || 1)));
  const text = `${format ? format(value) : value}${unit ? ` ${unit}` : ''}`;
  const state = bad !== undefined && value >= bad ? 'bad' : warn !== undefined && value >= warn ? 'warn' : '';
  return (
    <div class={`k-meter ${state} ${cls ?? ''}`} role="meter" aria-label={label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} aria-valuetext={text}>
      <div class="k-meter-top"><span>{label}</span>{!hideValue && <span class="k-meter-value">{text}</span>}</div>
      <div class="k-meter-bar"><div style={{ transform: `scaleX(${p})` }} />
        {marks?.map((m) => <i key={m.at} style={{ left: `${Math.min(100, Math.max(0, (m.at - min) / (max - min) * 100))}%` }} title={m.label} />)}
      </div>
    </div>
  );
}

export function Progress({ value, label }: { /** 0..1, or undefined while the length is unknown */ value?: number; label: string }) {
  return <div class={`k-progress ${value === undefined ? 'k-progress-any' : ''}`} role="progressbar" aria-label={label} aria-valuenow={value === undefined ? undefined : Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}><div style={value === undefined ? undefined : { transform: `scaleX(${value})` }} /></div>;
}

// ───────────────────────── list

export interface ListItem { id: string; disabled?: boolean }
/** Single-choice list. Arrow keys, d-pad and the right stick of a radio move; Enter or the select button calls `onActivate`. */
export function List<I extends ListItem>({ items, value, onChange, onActivate, render, label, class: cls }: { items: I[]; value?: string; onChange: (id: string, item: I) => void; onActivate?: (id: string, item: I) => void; render: (item: I, selected: boolean) => ComponentChildren; label: string; class?: string }) {
  const root = useRef<HTMLUListElement>(null);
  useLayoutEffect(() => { root.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); }, [value]);
  const active = items.some((i) => i.id === value) ? value : items[0]?.id;
  return (
    <ul ref={root} role="listbox" aria-label={label} class={`k-list ${cls ?? ''}`}>
      {items.map((item) => (
        <li key={item.id} role="option" aria-selected={item.id === value} aria-disabled={item.disabled || undefined} tabIndex={item.id === active ? 0 : -1} class={`k-row ${item.id === value ? 'k-row-on' : ''}`} data-nav
          onPointerEnter={hoverSound}
          onFocus={(e) => { if (inputDevice.value !== 'mouse' && !item.disabled && item.id !== value && (e.currentTarget as HTMLElement).matches(':focus')) onChange(item.id, item); }}
          onClick={() => { if (item.disabled) return; if (item.id === value) { clickSound(onActivate ? 'confirm' : 'click'); onActivate?.(item.id, item); } else { clickSound(); onChange(item.id, item); } }}
          onDblClick={() => { if (!item.disabled) onActivate?.(item.id, item); }}>
          {render(item, item.id === value)}
        </li>
      ))}
    </ul>
  );
}

// ───────────────────────── overlays

export interface DialogProps { open: boolean; onClose?: () => void; title: string; children?: ComponentChildren; /** Buttons, main action first. */ actions?: ComponentChildren; size?: 's' | 'm' | 'l'; icon?: IconName; class?: string }
/** Modal dialog: takes the focus, gives it back, closes with Escape or the back button when `onClose` is given. */
export function Dialog({ open, onClose, title, children, actions, size = 's', icon, class: cls }: DialogProps) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose); close.current = onClose;
  const id = useId();
  useLayoutEffect(() => (open && ref.current ? pushLayer(ref.current, () => close.current?.()) : undefined), [open]);
  if (!open) return null;
  return (
    <div class="k-scrim" data-hit onPointerDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={id} class={`k-dialog k-dialog-${size} ${cls ?? ''}`} data-hit>
        <header><h2 id={id} class="t-head">{icon && <Icon name={icon} />}{title}</h2>{onClose && <IconButton icon="close" label={t(L('Close', 'Kapat'))} size="s" sound="back" onClick={onClose} />}</header>
        {children !== undefined && <div class="k-dialog-body">{children}</div>}
        {actions && <footer>{actions}</footer>}
      </div>
    </div>
  );
}

const asking = signal<{ title: L10n | string; text?: L10n | string; yes: L10n | string; no?: L10n | string; danger?: boolean; resolve: (v: boolean) => void } | null>(null);
const str = (s: L10n | string) => (typeof s === 'string' ? s : t(s));
/** Promise based question: `if (await confirm({ title, text, yes, danger: true })) ...` */
export function confirm(q: { title: L10n | string; text?: L10n | string; yes: L10n | string; no?: L10n | string; danger?: boolean }): Promise<boolean> {
  asking.value?.resolve(false);
  return new Promise((resolve) => { asking.value = { ...q, resolve }; });
}

export interface ToastOptions { kind?: 'info' | 'ok' | 'warn' | 'error'; icon?: IconName; /** ms, 0 stays until dismissed */ time?: number; action?: { label: L10n | string; run: () => void } }
interface Toast extends ToastOptions { id: number; text: L10n | string }
const toasts = signal<Toast[]>([]);
let toastId = 0;
const drop = (id: number) => { toasts.value = toasts.value.filter((x) => x.id !== id); };
export function toast(text: L10n | string, o: ToastOptions = {}): () => void {
  const id = ++toastId;
  toasts.value = [...toasts.value.slice(-3), { id, text, ...o }];
  const time = o.time ?? (o.action ? 7000 : 3500);
  if (time) setTimeout(() => drop(id), time);
  return () => drop(id);
}
const TOAST_ICON = { info: 'info', ok: 'check', warn: 'warning', error: 'warning' } as const;

/** Mounted once by the root of the interface: toasts and confirm(). */
export function KitHost() {
  const q = asking.value;
  const done = (v: boolean) => { asking.value = null; q?.resolve(v); };
  return (
    <>
      <div class="k-toasts" role="status" aria-live="polite">
        {toasts.value.map((x) => (
          <div key={x.id} class={`k-toast k-toast-${x.kind ?? 'info'}`} data-hit>
            <Icon name={x.icon ?? TOAST_ICON[x.kind ?? 'info']} /><span>{str(x.text)}</span>
            {x.action && <Button size="s" variant="ghost" onClick={() => { x.action!.run(); drop(x.id); }}>{str(x.action.label)}</Button>}
          </div>
        ))}
      </div>
      <Dialog open={!!q} onClose={() => done(false)} title={q ? str(q.title) : ''} actions={q && <>
        <Button variant={q.danger ? 'danger' : 'primary'} onClick={() => done(true)} autoFocus={!q.danger}>{str(q.yes)}</Button>
        <Button sound="back" onClick={() => done(false)} autoFocus={q.danger}>{q.no ? str(q.no) : t(L('Cancel', 'Vazgeç'))}</Button></>}>
        {q?.text && <p>{str(q.text)}</p>}
      </Dialog>
    </>
  );
}

/** Explains the control it wraps, on hover and on keyboard focus. */
export function Tooltip({ text, children, side = 'top' }: { text: string; children: ComponentChildren; side?: 'top' | 'bottom' | 'left' | 'right' }) {
  const id = useId();
  const [on, setOn] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = (d: number) => { clearTimeout(timer.current); timer.current = setTimeout(() => setOn(true), d); };
  const hide = () => { clearTimeout(timer.current); setOn(false); };
  useEffect(() => hide, []);
  return (
    <span class="k-tipbox" aria-describedby={on ? id : undefined} onPointerEnter={() => show(350)} onPointerLeave={hide} onFocusCapture={() => show(500)} onBlurCapture={hide} onPointerDown={hide}>
      {children}{on && <span role="tooltip" id={id} class={`k-tip k-tip-${side}`}>{text}</span>}
    </span>
  );
}

// ───────────────────────── key hints

/** Physical control of the interface and what it is called on each device. */
export type HintKey = 'select' | 'back' | 'move' | 'tabs' | 'pause' | 'reset' | 'restart' | 'arm' | 'camera';
const HINTS: Record<HintKey, { key: L10n; pad: string; radio: L10n }> = {
  select: { key: L('Enter', 'Enter'), pad: 'A', radio: L('Yaw right', 'Yaw sağ') },
  back: { key: L('Esc', 'Esc'), pad: 'B', radio: L('Yaw left', 'Yaw sol') },
  move: { key: L('Arrows', 'Oklar'), pad: '✚', radio: L('Right stick', 'Sağ stik') },
  tabs: { key: L('Tab', 'Tab'), pad: 'LB RB', radio: L('Right stick', 'Sağ stik') },
  pause: { key: L('Esc', 'Esc'), pad: '≡', radio: L('Esc', 'Esc') },
  reset: { key: L('R', 'R'), pad: 'Y', radio: L('Reset switch', 'Reset anahtarı') },
  restart: { key: L('Backspace', 'Backspace'), pad: 'X', radio: L('Restart switch', 'Yeniden başlat anahtarı') },
  arm: { key: L('Space', 'Boşluk'), pad: 'A', radio: L('Arm switch', 'Arm anahtarı') },
  camera: { key: L('C', 'C'), pad: 'RB', radio: L('C', 'C') },
};
export function KeyHint({ k, keys, pad, children }: { /** Adapts to the active input device. */ k?: HintKey; /** Or literal key names. */ keys?: string[]; /** `keys` are buttons of a controller: drawn round, so that B on the pad is not taken for B on the keyboard. */ pad?: boolean; children?: ComponentChildren }) {
  const d = inputDevice.value;
  const names = keys ?? (k ? [d === 'gamepad' ? HINTS[k].pad : d === 'radio' ? t(HINTS[k].radio) : t(HINTS[k].key)] : []);
  return <span class={`k-hintkey ${pad ?? (k && (d === 'gamepad' || d === 'radio')) ? 'k-hintpad' : ''}`}>{names.map((n) => <kbd key={n}>{n}</kbd>)}{children !== undefined && <span>{children}</span>}</span>;
}

export type { ButtonProps };
