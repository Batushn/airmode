// Focus handling for keyboard arrows, gamepads and radios. One poll loop for the whole interface, asleep while nothing is connected.
import { signal } from '@preact/signals';
import { app } from '../../core/app';
import { bus } from '../../core/events';

export type InputDevice = 'mouse' | 'keyboard' | 'touch' | 'gamepad' | 'radio';
/** The device the user touched last. Hints and focus rings follow it. */
export const inputDevice = signal<InputDevice>('mouse');
/** The in-game layer sets this to false while the sticks fly the drone. */
export const navEnabled = signal(true);

export type Direction = 'up' | 'down' | 'left' | 'right';

// ───────────────────────── layers: a dialog owns the focus while it is open

interface Layer { root: HTMLElement; back?: () => void; restore: HTMLElement | null }
const layers: Layer[] = [];
const FOCUSABLE = 'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]';

const base = () => document.querySelector<HTMLElement>('.am') ?? document.body;
const scope = () => layers.at(-1)?.root ?? base();

function visible(el: HTMLElement): boolean {
  if (el.closest('[inert], [aria-hidden="true"]')) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
}
/** Everything the pad can reach. Members of a roving group (tabs, radios, list options) all count, not only the one with tabindex 0. */
function targets(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => (el.tabIndex >= 0 || el.matches('[role=tab], [role=radio], [data-nav]')) && !el.closest('[data-nav-skip]') && visible(el));
}

/** Registers a modal layer. Returns the function that removes it and gives the focus back. */
export function pushLayer(root: HTMLElement, back?: () => void): () => void {
  const layer: Layer = { root, back, restore: document.activeElement as HTMLElement | null };
  layers.push(layer);
  focusFirst(root);
  return () => {
    const i = layers.indexOf(layer);
    if (i >= 0) layers.splice(i, 1);
    if (layer.restore?.isConnected) layer.restore.focus({ preventScroll: true });
  };
}
export function focusFirst(root: HTMLElement = scope()): void {
  const list = targets(root);
  const el = root.querySelector<HTMLElement>('[data-autofocus]:not(:disabled)') ?? list.find((e) => e.matches('[aria-selected=true]')) ?? list.find((e) => !e.matches('.k-dialog > header *')) ?? list[0];
  el?.focus({ preventScroll: true });
}

const backHandlers: (() => boolean | void)[] = [];
/** Screens register what "back" does; the last one that does not return false wins. */
export function onBack(fn: () => boolean | void): () => void {
  backHandlers.push(fn);
  return () => { const i = backHandlers.indexOf(fn); if (i >= 0) backHandlers.splice(i, 1); };
}
export function goBack(): void {
  const top = layers.at(-1);
  if (top) { if (top.back) { bus.emit('ui:back'); top.back(); } return; }
  for (let i = backHandlers.length - 1; i >= 0; i--) if (backHandlers[i]!() !== false) { bus.emit('ui:back'); return; }
}

// ───────────────────────── spatial movement

export function moveFocus(dir: Direction): void {
  const root = scope();
  const list = targets(root);
  const from = document.activeElement as HTMLElement | null;
  if (!from || !root.contains(from) || from === root) { focusFirst(root); return; }
  if (from instanceof HTMLInputElement && from.type === 'range' && (dir === 'left' || dir === 'right')) {
    const step = Number(from.step) || 1, big = (Number(from.max) - Number(from.min)) / 40;
    const v = from.valueAsNumber + (dir === 'right' ? 1 : -1) * Math.max(step, Math.round(big / step) * step);
    from.value = String(v);
    from.dispatchEvent(new Event('input', { bubbles: true })); from.dispatchEvent(new Event('change', { bubbles: true }));
    return;
  }
  const a = from.getBoundingClientRect();
  const horizontal = dir === 'left' || dir === 'right';
  const header = from.closest('.screen-head');
  let best: HTMLElement | undefined, score = Infinity;
  for (const el of list) {
    if (el === from || from.contains(el) || el.contains(from)) continue;
    // Sideways stays in the header or in the content, otherwise a list row next to a tall panel would jump up into the tabs.
    if (horizontal && el.closest('.screen-head') !== header) continue;
    const b = el.getBoundingClientRect();
    const ahead = dir === 'right' ? b.left - a.right : dir === 'left' ? a.left - b.right : dir === 'down' ? b.top - a.bottom : a.top - b.bottom;
    const centre = dir === 'right' ? b.left + b.width / 2 - a.left - a.width / 2 : dir === 'left' ? a.left + a.width / 2 - b.left - b.width / 2 : dir === 'down' ? b.top + b.height / 2 - a.top - a.height / 2 : a.top + a.height / 2 - b.top - b.height / 2;
    if (centre <= 1 || ahead < -Math.min(horizontal ? a.width : a.height, horizontal ? b.width : b.height) * .6) continue;
    const overlap = horizontal ? Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) : Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const across = overlap > 0 ? 0 : -overlap;
    const s = Math.max(0, ahead) + across * (horizontal ? 4 : 2.2) + (overlap > 0 ? 0 : 40);
    if (s < score) { score = s; best = el; }
  }
  if (best) { best.focus({ preventScroll: true }); best.scrollIntoView({ block: 'nearest', inline: 'nearest' }); bus.emit('ui:hover'); }
}
export function activate(): void {
  const el = document.activeElement as HTMLElement | null;
  if (!el || !scope().contains(el) || el === scope()) focusFirst();
  else if (el instanceof HTMLSelectElement) { el.selectedIndex = (el.selectedIndex + 1) % el.options.length; el.dispatchEvent(new Event('change', { bubbles: true })); }
  else el.click();
}

// ───────────────────────── devices

/** What is connected and how its sticks are mapped comes from the input module. */
export const padKind = (p: Pick<Gamepad, 'id' | 'mapping' | 'index'>): 'gamepad' | 'radio' => app?.input.connected.value.find((d) => d.index === p.index)?.type ?? (p.mapping === 'standard' ? 'gamepad' : 'radio');

let held: string | null = null, repeatAt = 0, seen = new Map<number, boolean[]>(), frame = 0, installed = false;
/** The sticks have just flown. They have to be let go once, otherwise the last turn of a race would leave its result page. */
let settle = false;

function readPad(p: Gamepad, press: (i: number) => boolean): { cmd: string | null } {
  if (padKind(p) === 'gamepad') {
    const x = p.axes[0] ?? 0, y = p.axes[1] ?? 0, down = (i: number) => p.buttons[i]?.pressed ?? false;
    if (press(0)) activate();
    if (press(1)) goBack();
    if (press(4)) window.dispatchEvent(new CustomEvent('am-shoulder', { detail: -1 }));
    if (press(5)) window.dispatchEvent(new CustomEvent('am-shoulder', { detail: 1 }));
    if (down(12) || y < -.6) return { cmd: 'up' };
    if (down(13) || y > .6) return { cmd: 'down' };
    if (down(14) || x < -.6) return { cmd: 'left' };
    if (down(15) || x > .6) return { cmd: 'right' };
    return { cmd: null };
  }
  // Radio: the stored or guessed mapping says which axis is what. The throttle does not spring back, so it is ignored.
  const key = app?.input.connected.value.find((d) => d.index === p.index)?.key;
  const v = key === undefined ? null : app.input.preview(key);
  if (!v) return { cmd: null };
  const r = v.roll, f = v.pitch, y = v.yaw;
  if (y > .7) return { cmd: 'select' };
  if (y < -.7) return { cmd: 'back' };
  if (Math.abs(f) > Math.abs(r)) return { cmd: f > .55 ? 'up' : f < -.55 ? 'down' : null };
  return { cmd: r > .55 ? 'right' : r < -.55 ? 'left' : null };
}

function poll(now: number): void {
  frame = 0;
  const pads = navigator.getGamepads?.() ?? [];
  let any = false, cmd: string | null = null, device: InputDevice = 'gamepad';
  for (const p of pads) {
    if (!p) continue;
    any = true;
    const before = seen.get(p.index), nowDown = p.buttons.map((b) => b.pressed);
    seen.set(p.index, nowDown);
    if (!navEnabled.value) settle = true;
    if (!navEnabled.value || document.hidden) continue;
    const press = (i: number) => !!before && !!nowDown[i] && !before[i];
    if (nowDown.some((d, i) => d && before && !before[i])) inputDevice.value = padKind(p);
    const r = readPad(p, press);
    if (r.cmd && !cmd) { cmd = r.cmd; device = padKind(p); }
  }
  if (settle && navEnabled.value) { settle = cmd !== null; cmd = null; }
  if (navEnabled.value && cmd !== held) {
    held = cmd; repeatAt = now + 380;
    if (cmd) { inputDevice.value = device; run(cmd); }
  } else if (cmd && now > repeatAt && cmd !== 'select' && cmd !== 'back') { repeatAt = now + 110; run(cmd); }
  if (any) frame = requestAnimationFrame(poll);
}
function run(cmd: string): void {
  if (cmd === 'select') activate(); else if (cmd === 'back') goBack(); else moveFocus(cmd as Direction);
}
const wake = () => { if (!frame) frame = requestAnimationFrame(poll); };

/** Called once by the root of the interface. */
export function installNav(): () => void {
  if (installed) return () => {};
  installed = true;
  // A key that was held in flight goes on repeating when a menu opens: it still belongs to the flight.
  const pressed = new Set<string>(), up = (e: KeyboardEvent) => { pressed.delete(e.code); };
  const key = (e: KeyboardEvent) => {
    if (e.defaultPrevented || !navEnabled.value) return;
    if (!e.repeat) pressed.add(e.code); else if (!pressed.has(e.code)) { e.preventDefault(); return; }
    const el = e.target as HTMLElement, typing = el.matches?.('input[type=text], textarea');
    const dir = ({ ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' } as Record<string, Direction | undefined>)[e.key];
    if (dir) {
      // Sideways changes the value of a slider or a menu. Up and down leave it, a pilot without Tab in mind would be stuck otherwise; Alt+Down still opens the menu.
      if (typing || (el.matches?.('select, input[type=range]') && (dir === 'left' || dir === 'right' || e.altKey))) return;
      inputDevice.value = 'keyboard'; e.preventDefault(); moveFocus(dir);
    } else if (e.key === 'Escape') { if (!typing) { e.preventDefault(); goBack(); } }
    else if (e.key === 'Enter' && el.matches?.('[role=option]')) { e.preventDefault(); el.click(); }
    else if (e.key === 'Tab') {
      inputDevice.value = 'keyboard';
      const top = layers.at(-1);
      if (!top) return;
      const list = targets(top.root).filter((x) => x.tabIndex >= 0), i = list.indexOf(document.activeElement as HTMLElement);
      if (i < 0 || (e.shiftKey ? i === 0 : i === list.length - 1)) { e.preventDefault(); list[e.shiftKey ? list.length - 1 : 0]?.focus(); }
    }
  };
  const pointer = (e: PointerEvent) => { const d = e.pointerType === 'touch' ? 'touch' : 'mouse'; if (inputDevice.peek() !== d && (e.type === 'pointerdown' || Math.abs(e.movementX) + Math.abs(e.movementY) > 3)) inputDevice.value = d; };
  window.addEventListener('keydown', key);
  window.addEventListener('keyup', up);
  window.addEventListener('pointerdown', pointer, { capture: true, passive: true });
  window.addEventListener('pointermove', pointer, { capture: true, passive: true });
  window.addEventListener('gamepadconnected', wake);
  wake();
  return () => {
    installed = false; cancelAnimationFrame(frame); frame = 0;
    window.removeEventListener('keydown', key); window.removeEventListener('keyup', up); window.removeEventListener('pointerdown', pointer, { capture: true }); window.removeEventListener('pointermove', pointer, { capture: true }); window.removeEventListener('gamepadconnected', wake);
  };
}
