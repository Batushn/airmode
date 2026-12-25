import type { ComponentChildren, CSSProperties } from 'preact';
import { useEffect, useId, useRef, useState } from 'preact/hooks';
import { L, t } from '../../core/i18n';
import { clickSound, hoverSound } from './button';
import { Icon, type IconName } from './icons';
import { decimal, unitFirst, withUnit } from './units';

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const decimals = (step: number) => { const s = String(step); return s.includes('e-') ? Number(s.split('e-')[1]) : (s.split('.')[1]?.length ?? 0); };
/** Rounds to the grid of `step`, without floating point dust. */
export const snapTo = (v: number, min: number, max: number, step: number) => Number(clamp(Math.round((v - min) / step) * step + min, min, max).toFixed(Math.max(decimals(step), decimals(min))));

const RESET = L('Back to default ({v})', 'Varsayılana dön ({v})');

export interface FieldProps {
  label: string;
  /** One line under the control: what it changes, in the words of a pilot. */
  hint?: string;
  disabled?: boolean;
  /** Hides the label visually (it stays readable for screen readers). */
  hideLabel?: boolean;
  class?: string;
}

/** Label, control and hint in the usual arrangement. `side` puts the control to the right of the label. */
export function Field({ label, hint, hideLabel, side, htmlFor, end, children, disabled, class: cls }: FieldProps & { side?: boolean; htmlFor?: string; end?: ComponentChildren; children: ComponentChildren }) {
  return (
    <div class={`k-field ${side ? 'k-field-side' : ''} ${disabled ? 'k-off' : ''} ${cls ?? ''}`}>
      <div class={`k-field-top ${hideLabel && !end ? 'sr' : ''}`}>
        <label for={htmlFor} class={hideLabel ? 'sr' : ''}>{label}</label>
        {end}
      </div>
      <div class="k-field-control">{children}</div>
      {hint && <p class="k-hint">{hint}</p>}
    </div>
  );
}

// ───────────────────────── numbers

export interface NumberFieldProps {
  value: number;
  onChange: (v: number) => void;
  min?: number; max?: number; step?: number;
  unit?: string;
  /** Accessible name when the field stands alone. */
  label: string;
  disabled?: boolean;
  /** Text for a value, e.g. percent. Typing always happens in raw numbers unless `parse` is given. */
  format?: (v: number) => string;
  parse?: (s: string) => number;
  size?: 's' | 'm';
  id?: string;
  class?: string;
}
/** Text box for a number: type it, arrow up/down (Shift = 10 steps), or drag the unit sideways. */
export function NumberField({ value, onChange, min = -Infinity, max = Infinity, step = 1, unit, label, disabled, format, parse, size = 'm', id, class: cls }: NumberFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const show = format ? format(value) : decimal(value.toFixed(decimals(step)));
  const set = (v: number) => { if (Number.isFinite(v)) { const n = Number.isFinite(min) ? snapTo(v, min, max, step) : clamp(v, min, max); if (n !== value) onChange(n); } };
  const commit = () => { if (draft !== null) { set(parse ? parse(draft) : parseFloat(draft.replace(',', '.'))); setDraft(null); } };
  const drag = useRef<{ x: number; v: number } | null>(null);
  return (
    <span class={`k-num k-num-${size} ${disabled ? 'k-off' : ''} ${cls ?? ''}`}>
      <input id={id} type="text" inputMode="decimal" autocomplete="off" spellcheck={false} aria-label={label} disabled={disabled} value={draft ?? show}
        style={{ width: `${Math.max(3, (draft ?? show).length + .6)}ch` }}
        onFocus={(e) => { setDraft(format && !parse ? String(value) : show); const el = e.currentTarget; requestAnimationFrame(() => el.select()); }}
        onInput={(e) => setDraft(e.currentTarget.value)} onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { commit(); e.currentTarget.blur(); }
          else if (e.key === 'Escape') { setDraft(null); e.stopPropagation(); e.currentTarget.blur(); }
          else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); setDraft(null); set(value + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1)); }
        }} />
      {unit && <span class={`k-num-unit ${unitFirst(unit) ? 'first' : ''}`} aria-hidden="true"
        onPointerDown={(e) => { if (disabled) return; drag.current = { x: e.clientX, v: value }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { if (drag.current) set(drag.current.v + Math.round((e.clientX - drag.current.x) / 4) * step); }}
        onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>{unit}</span>}
    </span>
  );
}

export interface SliderProps extends FieldProps {
  value: number;
  /** Called while dragging and typing. */
  onChange: (v: number) => void;
  /** Called once at the end of a drag, for expensive work. */
  onCommit?: (v: number) => void;
  min: number; max: number; step?: number;
  /** Shows a notch on the scale and a reset button while the value differs. */
  default?: number;
  unit?: string;
  format?: (v: number) => string;
  parse?: (s: string) => number;
  /** Words at both ends of the scale, e.g. Soft / Sharp. */
  ends?: [string, string];
  /** Label, scale and number on one line, for dense lists of parameters. */
  compact?: boolean;
  /** Colour of the filled part, a token name such as '--axis-roll'. */
  color?: string;
}
/** A graduated scale with a needle, a notch at the default value and numeric entry. */
export function Slider({ label, hint, hideLabel, disabled, value, onChange, onCommit, min, max, step = 1, default: def, unit, format, parse, ends, compact, color, class: cls }: SliderProps) {
  const id = useId();
  const span = max - min || 1;
  const pos = (v: number) => clamp((v - min) / span, 0, 1);
  // Graduation: real steps while they are few, otherwise 20 divisions with a long line on every fifth.
  const steps = Math.round(span / step);
  const n = steps <= 24 ? steps : 20;
  const major = n === 20 ? 5 : n % 4 === 0 && n > 4 ? n / 4 : n % 5 === 0 && n > 5 ? 5 : n;
  const changed = def !== undefined && Math.abs(value - def) > step / 2;
  const text = format ? format(value) : withUnit(decimal(value.toFixed(decimals(step))), unit);
  const zero = min < 0 && max > 0 ? pos(0) : 0;
  const p = pos(value);
  const style = { '--p': p, '--a': Math.min(p, zero), '--b': Math.max(p, zero), '--n': n, '--maj': major, ...(color ? { '--fill': `var(${color})` } : {}) } as CSSProperties;
  const away = def === undefined ? '' : format ? format(def) : withUnit(decimal(String(def)), unit);
  const reset = def !== undefined && (
    <button type="button" class={`k-reset ${changed ? '' : 'k-hidden'}`} tabIndex={changed ? 0 : -1} aria-hidden={!changed} disabled={disabled || !changed}
      title={t(RESET, { v: away })} aria-label={`${label}: ${t(RESET, { v: away })}`} onClick={() => { clickSound(); onChange(def); onCommit?.(def); }}><Icon name="reset" size={.95} /></button>
  );
  const num = <NumberField label={label} value={value} min={min} max={max} step={step} unit={unit} format={format} parse={parse} disabled={disabled} size="s" onChange={(v) => { onChange(v); onCommit?.(v); }} />;
  const scale = (
    <div class="k-scale" style={style}>
      <div class="k-scale-ticks" aria-hidden="true" />
      <div class="k-scale-track" aria-hidden="true" />
      {def !== undefined && <div class="k-scale-notch" style={{ '--d': pos(def) } as CSSProperties} aria-hidden="true" />}
      <input id={id} type="range" min={min} max={max} step={step} value={value} disabled={disabled} aria-valuetext={text} aria-label={hideLabel || compact ? label : undefined}
        onInput={(e) => onChange(snapTo(e.currentTarget.valueAsNumber, min, max, step))} onChange={(e) => { onCommit?.(snapTo(e.currentTarget.valueAsNumber, min, max, step)); }}
        onDblClick={() => { if (def !== undefined) { onChange(def); onCommit?.(def); } }} />
    </div>
  );
  if (compact) {
    return <div class={`k-slider-compact ${disabled ? 'k-off' : ''} ${cls ?? ''}`} title={hint}><label for={id} class={hideLabel ? 'sr' : ''}>{label}</label>{scale}{num}{reset}</div>;
  }
  return (
    <Field label={label} hint={hint} hideLabel={hideLabel} htmlFor={id} disabled={disabled} class={`k-slider ${cls ?? ''}`} end={<span class="k-slider-value">{reset}{num}</span>}>
      {scale}
      {ends && <div class="k-ends" aria-hidden="true"><span>{ends[0]}</span><span>{ends[1]}</span></div>}
    </Field>
  );
}

// ───────────────────────── choices

export function Toggle({ label, hint, value, onChange, disabled, class: cls }: FieldProps & { value: boolean; onChange: (v: boolean) => void }) {
  const id = useId();
  return (
    <div class={`k-field k-toggle-row ${disabled ? 'k-off' : ''} ${cls ?? ''}`}>
      <button type="button" role="switch" id={id} aria-checked={value} disabled={disabled} class="k-toggle" aria-describedby={hint ? `${id}h` : undefined} onClick={() => { clickSound(); onChange(!value); }}>
        <span class="k-toggle-label">{label}</span><span class="k-toggle-body" aria-hidden="true"><span /></span>
      </button>
      {hint && <p class="k-hint" id={`${id}h`}>{hint}</p>}
    </div>
  );
}

export interface Option<T extends string | number> { value: T; label: string; icon?: IconName; hint?: string; disabled?: boolean }

/** Two to five short options side by side. */
export function SegmentedControl<T extends string | number>({ label, hint, hideLabel, options, value, onChange, disabled, size = 'm', class: cls }: FieldProps & { options: Option<T>[]; value: T; onChange: (v: T) => void; size?: 's' | 'm' }) {
  const id = useId();
  const move = (e: KeyboardEvent, i: number) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault(); e.stopPropagation();
    let j = i;
    do { j += d; } while (options[j]?.disabled);
    if (options[j]) { clickSound(); onChange(options[j].value); ((e.currentTarget as HTMLElement).parentElement!.children[j] as HTMLElement).focus(); }
  };
  const hintText = options.find((o) => o.value === value)?.hint ?? hint;
  return (
    <Field label={label} hint={hintText} hideLabel={hideLabel} htmlFor={id} disabled={disabled} class={cls}>
      <div role="radiogroup" aria-label={label} class={`k-seg k-seg-${size}`}>
        {options.map((o, i) => (
          <button key={o.value} type="button" role="radio" id={i === 0 ? id : undefined} aria-checked={o.value === value} tabIndex={o.value === value ? 0 : -1} disabled={disabled || o.disabled}
            onPointerEnter={hoverSound} onKeyDown={(e) => move(e, i)} onClick={() => { clickSound(); onChange(o.value); }}>
            {o.icon && <Icon name={o.icon} size={1.1} />}<span>{o.label}</span>
          </button>
        ))}
      </div>
    </Field>
  );
}

/** Native select, so phones and screen readers get their own list. */
export function Select<T extends string | number>({ label, hint, hideLabel, options, value, onChange, disabled, side, class: cls }: FieldProps & { options: Option<T>[]; value: T; onChange: (v: T) => void; side?: boolean }) {
  const id = useId();
  return (
    <Field label={label} hint={hint} hideLabel={hideLabel} htmlFor={id} disabled={disabled} side={side} class={cls}>
      <span class="k-select">
        <select id={id} disabled={disabled} value={String(value)} onChange={(e) => { clickSound(); const o = options[e.currentTarget.selectedIndex]; if (o) onChange(o.value); }}>
          {options.map((o) => <option key={o.value} value={String(o.value)} disabled={o.disabled}>{o.label}</option>)}
        </select>
        <Icon name="down" size={1} />
      </span>
    </Field>
  );
}

export function TextField({ label, hint, hideLabel, value, onChange, placeholder, maxLength, disabled, icon, onEnter, class: cls }: FieldProps & { value: string; onChange: (v: string) => void; placeholder?: string; maxLength?: number; icon?: IconName; onEnter?: () => void }) {
  const id = useId();
  return (
    <Field label={label} hint={hint} hideLabel={hideLabel} htmlFor={id} disabled={disabled} class={cls}>
      <span class="k-text">{icon && <Icon name={icon} size={1.1} />}
        <input id={id} type="text" value={value} placeholder={placeholder} maxLength={maxLength} disabled={disabled} autocomplete="off" spellcheck={false}
          onInput={(e) => onChange(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') { onEnter?.(); e.currentTarget.blur(); } }} />
      </span>
    </Field>
  );
}

const HEX = /^#?([0-9a-f]{6})$/i;
/** Swatches, a free colour picker and hex entry. */
export function ColorField({ label, hint, hideLabel, value, onChange, swatches = [], names, disabled, class: cls }: FieldProps & { value: string; onChange: (v: string) => void; swatches?: string[]; /** Words for swatches that stand for more than a colour, e.g. the factory finish. */ names?: Record<string, string> }) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  useEffect(() => setDraft(null), [value]);
  const same = (a: string) => a.toLowerCase() === value.toLowerCase();
  return (
    <Field label={label} hint={hint} hideLabel={hideLabel} htmlFor={id} disabled={disabled} class={cls} end={
      <input class="k-hex" type="text" aria-label={`${label}, hex`} value={draft ?? value} maxLength={7} spellcheck={false} disabled={disabled}
        onInput={(e) => { const v = e.currentTarget.value; setDraft(v); const m = HEX.exec(v.trim()); if (m) onChange(`#${m[1]!.toLowerCase()}`); }} onBlur={() => setDraft(null)} />}>
      <div class="k-swatches">
        {swatches.map((c) => <button key={c} type="button" class="k-swatch" style={{ background: c }} aria-label={`${label} ${names?.[c] ?? c}`} title={names?.[c]} aria-pressed={same(c)} disabled={disabled} onClick={() => { clickSound(); onChange(c); }} />)}
        <span class={`k-swatch k-swatch-any ${swatches.some(same) ? '' : 'on'}`} style={{ '--c': value } as CSSProperties}>
          <input id={id} type="color" value={value} disabled={disabled} onInput={(e) => onChange(e.currentTarget.value)} />
        </span>
      </div>
    </Field>
  );
}
