import { useEffect, useState } from 'preact/hooks';
import type { CSSProperties } from 'preact';
import { app } from '../../../core/app';
import { L, t } from '../../../core/i18n';
import { settings } from '../../../core/store';
import type { Calibration, DeviceInfo } from '../../../input/index';
import { Button, Dialog, navEnabled, Progress } from '../../kit';
import { StickView, type StickSource } from '../../lib/sticks';

/** Pose every step asks for, shown as a ring on the stick picture. */
const POSE: Partial<Record<string, StickSource>> = {
  center: { roll: 0, pitch: 0, yaw: 0, throttle: .5 }, yaw: { roll: 0, pitch: 0, yaw: 1, throttle: 0 }, pitch: { roll: 0, pitch: 1, yaw: 0, throttle: 0 }, roll: { roll: 1, pitch: 0, yaw: 0, throttle: 0 },
};
function target(step: string): StickSource | null {
  const s = performance.now() / 1000;
  if (step === 'range') { const a = s * 2.2; const x = Math.max(-1, Math.min(1, Math.sin(a) * 1.35)), y = Math.max(-1, Math.min(1, Math.cos(a) * 1.35)); return { roll: x, pitch: y, yaw: -x, throttle: (y + 1) / 2 }; }
  if (step === 'throttle') return { roll: 0, pitch: 0, yaw: 0, throttle: s % 3 < 1.2 ? 0 : 1 };
  return POSE[step] ?? null;
}

export function CalibrationDialog({ pad, onClose }: { pad: DeviceInfo; onClose: () => void }) {
  const [cal, setCal] = useState<Calibration | null>(null);
  useEffect(() => {
    // The sticks are being calibrated, so they must not move the focus.
    navEnabled.value = false;
    const c = app.input.startCalibration(pad.key);
    setCal(c);
    return () => { c.cancel(); navEnabled.value = true; };
  }, [pad.key]);
  const s = cal?.state.value;
  if (!cal || !s) return null;
  const done = s.step === 'done', close = () => { cal.cancel(); onClose(); };
  const read = (): StickSource | null => {
    const v = cal.state.value;
    if (v.step === 'check' || v.step === 'done') return app.input.preview(pad.key);
    const by = (r: string) => v.axes.find((a) => a.role === r)?.value ?? 0;
    return { roll: by('roll'), pitch: by('pitch'), yaw: by('yaw'), throttle: (by('throttle') + 1) / 2 };
  };
  return (
    <Dialog open onClose={close} title={t(L('Calibrate {n}', '{n} kalibrasyonu'), { n: pad.name })} size="m" class="calib"
      actions={done ? <Button variant="primary" onClick={onClose} autoFocus>{t(L('Finish', 'Bitir'))}</Button> : <>
        <Button variant="primary" disabled={!s.canNext} onClick={() => cal.next()} autoFocus>{t(s.step === 'check' ? L('Save', 'Kaydet') : L('Next', 'İleri'))}</Button>
        {s.canSkip && <Button onClick={() => cal.skip()}>{t(L('Skip', 'Atla'))}</Button>}
        <Button variant="ghost" disabled={!s.canBack} onClick={() => cal.back()}>{t(L('Back', 'Geri'))}</Button></>}>
      <div class="calib-body">
        <div class="calib-text">
          <p class="t-muted t-small t-num">{t(L('Step {n} of {m}', 'Adım {n} / {m}'), { n: Math.min(s.index + 1, s.count), m: s.count })}</p>
          <h3 class="t-wide">{t(s.title)}</h3>
          <p>{t(s.text)}</p>
          <Progress value={done ? 1 : s.progress} label={t(s.title)} />
          <p class="calib-note" role="status">{s.note ? t(s.note) : ''}</p>
        </div>
        <StickView read={read} target={() => target(cal.state.value.step)} mode={settings.value.osd.sticks_mode} label={t(L('Stick positions', 'Stick konumları'))} />
        <ul class="channels calib-axes" aria-hidden="true">{s.axes.slice(0, 8).map((a, i) => <li key={i} style={a.role ? { '--c': `var(--axis-${a.role})` } as CSSProperties : undefined}><span>CH{i + 1}</span><div class="channel-bar"><u style={{ left: `${(a.min + 1) * 50}%`, right: `${(1 - a.max) * 50}%` }} /><i style={{ '--p': (a.value + 1) / 2 } as CSSProperties} /></div></li>)}</ul>
      </div>
    </Dialog>
  );
}
