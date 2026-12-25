// What to change, in plain words, with one button that does it.
import { useMemo } from 'preact/hooks';
import { advise, cliLines, mergeChanges, tuneReader, type Advice, type Change } from '../../core/analysis/advice';
import { compareReports } from '../../core/analysis/compare';
import { tuneFromHeaders } from '../../core/analysis/fit';
import type { Report } from '../../core/analysis/report';
import { L, t } from '../../core/i18n';
import type { DroneConfig, L10n } from '../../core/types';
import { toSimParams } from '../../drone/physics';
import { P, type ParamKey } from '../../sim/gen';
import { Button, Icon, toast, type IconName } from '../kit';
import { COLOR, number } from './plot';
import { applyToDrone, axis, targetDrone, type Entry } from './state';
import { AXIS_NAME } from './traces';
import { changeText, paramName, percent, withUnit } from './words';

/** Reads the parameters a drone really flies with: its tune, its overrides, and what its parts give. */
export function droneReader(d: DroneConfig | null): (k: ParamKey) => number {
  let block: Float32Array | null = null;
  try { block = d && toSimParams(d); } catch (e) { console.warn('blackbox: parameters of the drone', e); }
  return tuneReader(d, block ? (k) => Number(block[P[k]].toPrecision(7)) : undefined);
}
const readerOf = (e: Entry): ((k: ParamKey) => number) => (e.log.source === 'csv' ? tuneReader({ tune: tuneFromHeaders(e.log.meta.headers) }) : droneReader(e.drone));

export function copy(text: string, done: L10n): void {
  navigator.clipboard.writeText(text).then(() => toast(done, { kind: 'ok' }), () => toast(L('The browser did not allow copying.', 'Tarayıcı kopyalamaya izin vermedi.'), { kind: 'error' }));
}

/** Old and new value of one parameter. */
export function Chip({ c, bare }: { c: Change; bare?: boolean }) {
  const v = changeText(c);
  const body = <><s>{v.from}</s><Icon name="next" size={0.8} /><b>{v.to}</b></>;
  return bare ? body : <span class="bb-change"><span>{paramName(c.key)}</span>{body}</span>;
}

const LEVEL: Record<Advice['level'], { icon: IconName; word: L10n }> = {
  bad: { icon: 'warning', word: L('Fix first', 'Önce bunu düzelt') }, warn: { icon: 'edit', word: L('Improve', 'İyileştir') },
  good: { icon: 'check', word: L('Good', 'İyi') }, info: { icon: 'info', word: L('Hint', 'İpucu') },
};

export function Tuning({ a, b, ra, rb, stale }: { a: Entry; b: Entry | null; ra: Report; rb: Report | null; stale: boolean }) {
  const real = a.log.source === 'csv';
  const target = targetDrone(a);
  const list = useMemo(() => advise(ra, readerOf(a)), [ra, a]);
  const now = useMemo(() => droneReader(target), [target]);
  const all = mergeChanges(list);
  const done = (c: Change[]): boolean => c.length > 0 && c.every((x) => Math.abs(now(x.key) - x.to) < 1e-6 * Math.max(1, Math.abs(x.to)));
  const cli = (c: Change[]): void => copy(cliLines(c, real && a.log.meta.headers.d_max === undefined), L('Copied. Paste it into the CLI tab of the Betaflight app.', 'Kopyalandı. Betaflight uygulamasında CLI sekmesine yapıştır.'));
  const open = list.filter((x) => x.changes.length && (real || !done(x.changes)));
  return (
    <div class={`bb-split bb-tuning ${stale ? 'stale' : ''}`}>
      <section class="bb-advice" data-hit>
        <header class="bb-tools">
          <p>{real
            ? t(L('Suggestions for your real quad. Change one thing, fly, look again.', 'Gerçek drone’un için öneriler. Tek bir şeyi değiştir, uç, tekrar bak.'))
            : t(L('Suggestions for {name}. Each one can be undone.', '{name} için öneriler. Hepsi geri alınabilir.'), { name: target?.name ?? a.log.name })}</p>
          <span class="bb-grow" />
          {all.some((c) => c.key.startsWith('fc.')) && <Button size="s" variant={real ? 'primary' : 'ghost'} icon="copy" onClick={() => cli(all)}>{t(L('Copy CLI lines', 'CLI satırlarını kopyala'))}</Button>}
          {!real && target && open.length > 1 && <Button size="s" variant="primary" icon="check" onClick={() => void applyToDrone(a, target, mergeChanges(open), t(L('All suggestions', 'Tüm öneriler')))}>{t(L('Apply all', 'Hepsini uygula'))}</Button>}
        </header>
        <ul>
          {list.map((x) => (
            <li key={x.id} class={`k-card k-card-pad bb-card lv-${x.level}`}>
              <span class="bb-level"><Icon name={LEVEL[x.level].icon} size={1.1} />{t(LEVEL[x.level].word)}</span>
              <h3 class="t-head">{t(x.title)}</h3>
              <p>{t(x.text)}</p>
              {x.changes.length > 0 && <div class="bb-changes">
                {x.changes.map((c) => <Chip key={c.key} c={c} />)}
                <span class="bb-grow" />
                {real ? <Button size="s" icon="copy" onClick={() => cli(x.changes)}>{t(L('Copy', 'Kopyala'))}</Button>
                  : done(x.changes) ? <span class="bb-done"><Icon name="check" size={1} />{t(L('Applied', 'Uygulandı'))}</span>
                    : target && <Button size="s" variant={open[0] === x ? 'plate' : 'solid'} onClick={() => void applyToDrone(a, target, x.changes, t(x.title))}>{t(L('Apply', 'Uygula'))}</Button>}
              </div>}
            </li>
          ))}
        </ul>
      </section>
      <Numbers a={a} b={b} ra={ra} rb={rb} />
    </div>
  );
}

function Numbers({ a, b, ra, rb }: { a: Entry; b: Entry | null; ra: Report; rb: Report | null }) {
  const ax = axis.value;
  const rows = compareReports(ra, rb, ax);
  const general: [L10n, string | null, string | null][] = [
    [L('Propwash score', 'Propwash puanı'), ra.propwash === null ? null : `${ra.propwash} / 100`, rb && rb.propwash !== null ? `${rb.propwash} / 100` : null],
    [L('Motors at idle', 'Rölantide motor'), ra.motors && percent(ra.motors.low * 100, 1), rb?.motors ? percent(rb.motors.low * 100, 1) : null],
    [L('Motor lag', 'Motor gecikmesi'), ra.motors?.lagMs ? `${number(ra.motors.lagMs, 0)} ms` : null, rb?.motors?.lagMs ? `${number(rb.motors.lagMs, 0)} ms` : null],
    [L('Lowest voltage', 'En düşük voltaj'), ra.battery && `${number(ra.battery.min, 1)} V`, rb?.battery ? `${number(rb.battery.min, 1)} V` : null],
    [L('Highest current', 'En yüksek akım'), ra.battery?.maxA ? `${number(ra.battery.maxA, 0)} A` : null, rb?.battery?.maxA ? `${number(rb.battery.maxA, 0)} A` : null],
    [L('Used charge', 'Harcanan kapasite'), ra.battery?.mah ? `${number(ra.battery.mah, 0)} mAh` : null, rb?.battery?.mah ? `${number(rb.battery.mah, 0)} mAh` : null],
  ];
  const head = rb && <thead><tr><th /><th scope="col"><i style={{ background: COLOR.a }} />A</th><th scope="col"><i style={{ background: COLOR.b }} />B</th></tr></thead>;
  const wins = rb ? rows.reduce((s, r) => s + (r.winner === 'a' ? 1 : r.winner === 'b' ? -1 : 0), 0) : 0;
  return (
    <section class="k-card k-card-pad bb-side" data-hit>
      <h2 class="t-head">{t(AXIS_NAME[ax])}</h2>
      {rb && b && <p class="t-small t-muted">{wins === 0 ? t(L('Both logs are equally good here.', 'Burada iki log eşit iyi.')) : t(L('Better in most lines: {name}', 'Çoğu satırda daha iyi: {name}'), { name: wins > 0 ? a.log.name : b.log.name })}</p>}
      <table class="bb-table">{head}
        <tbody>{rows.map((r) => <tr key={r.id}><th scope="row">{t(r.label)}</th><td class={r.winner === 'a' ? 'win' : ''}>{withUnit(r.a, r.unit, r.digits)}</td>{rb && <td class={r.winner === 'b' ? 'win' : ''}>{r.unit === '%' ? withUnit(r.b, r.unit, r.digits) : r.b === null || r.b === undefined || !Number.isFinite(r.b) ? '–' : number(r.b, r.digits)}</td>}</tr>)}</tbody>
      </table>
      <h2 class="t-head">{t(L('Whole quad', 'Tüm drone'))}</h2>
      <table class="bb-table">{head}
        <tbody>{general.filter((g) => g[1]).map(([k, v, w]) => <tr key={k.en}><th scope="row">{t(k)}</th><td>{v}</td>{rb && <td>{w ?? '–'}</td>}</tr>)}</tbody>
      </table>
    </section>
  );
}
