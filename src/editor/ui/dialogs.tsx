// Windows of the designer: first steps, keys, sharing, versions, publishing, arrays.
import { signal } from '@preact/signals';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { L, t } from '../../core/i18n';
import type { L10n, Vec3 } from '../../core/types';
import { Button, Dialog, EmptyState, KeyHint, Meter, NumberField, SegmentedControl, Slider, TextField, Toggle, toast } from '../../ui/kit';
import { builtinMaps } from '../../ui/content';
import { bytes, date } from '../../ui/lib/format';
import { formatMap, LINK_GOOD, LINK_MAX, MapFormatError, parseMapText, shareUrl } from '../codec';
import { GROUPS, SHORTCUTS, type Shortcut } from '../shortcuts';
import { download, fileName, slugOf, type MapVersion } from '../storage';
import { linearArray, radialArray } from '../xform';
import { fmt, Glyph, useDesigner, useEditor, type AnyIcon } from './context';
import { keyName } from './root';
import { pickFile } from './start';

export function Dialogs() {
  const ed = useEditor(), d = ed.dialog.value;
  const close = (): void => { ed.dialog.value = null; };
  switch (d) {
    case 'guide': return <Guide onClose={close} />;
    case 'help': return <Help onClose={close} />;
    case 'share': return <Share onClose={close} />;
    case 'import': return <Import onClose={close} />;
    case 'versions': return <Versions onClose={close} />;
    case 'publish': return <Publish onClose={close} />;
    case 'array': return <ArrayDialog onClose={close} />;
    default: return null;
  }
}
type Close = { onClose: () => void };

// ───────────────────────── first steps

const STEPS: { icon: AnyIcon; title: L10n; text: L10n; keys: string[] }[] = [
  { icon: { ed: 'move' }, title: L('Look around', 'Etrafına bak'), text: L('Fly with W A S D, turn with the right mouse button, zoom with the wheel.', 'W A S D ile uç, sağ fare tuşuyla dön, tekerlekle yaklaş.'), keys: ['W A S D', 'Right drag'] },
  { icon: 'gate', title: L('Place gates', 'Kapıları yerleştir'), text: L('Press G and click on the ground, one gate after the other. They turn into the course by themselves. Click gate 1 to close the lap.', 'G’ye bas ve sırayla zemine tıkla. Kapılar parkura göre kendiliğinden döner. Turu kapatmak için 1. kapıya tıkla.'), keys: ['G', 'Click'] },
  { icon: 'fly', title: L('Try it', 'Dene'), text: L('P takes off right here, Shift P starts the race. Leaving the flight brings you back to where you were.', 'P olduğun yerden kalkar, Shift P yarışı başlatır. Uçuştan çıkınca kaldığın yere dönersin.'), keys: ['P', 'Shift P'] },
];
const TOUCH_STEPS: typeof STEPS = [
  { ...STEPS[0], text: L('One finger turns the view, two fingers slide and zoom it. Tap a piece to select it.', 'Tek parmak görüntüyü döndürür, iki parmak kaydırır ve yaklaştırır. Seçmek için parçaya dokun.'), keys: [] },
  { ...STEPS[1], text: L('Tap on the ground, one gate after the other. They turn into the course by themselves. Tap gate 1 to close the lap.', 'Sırayla zemine dokun. Kapılar parkura göre kendiliğinden döner. Turu kapatmak için 1. kapıya dokun.'), keys: [] },
  { ...STEPS[2], text: L('“Fly here” takes off right where you look, “Race” starts the course. Leaving the flight brings you back to where you were.', '“Burada uç” baktığın yerden kalkar, “Yarış” parkuru başlatır. Uçuştan çıkınca kaldığın yere dönersin.'), keys: [] },
];
function Guide({ onClose }: Close) {
  const ed = useEditor(), steps = matchMedia('(pointer: coarse)').matches ? TOUCH_STEPS : STEPS;
  const done = (gates: boolean): void => { ed.patchPrefs({ seenGuide: true }); onClose(); if (gates) { ed.setTab('course'); ed.setTool('gate'); } };
  return (
    <Dialog open size="m" title={t(L('A course in two minutes', 'İki dakikada bir parkur'))} onClose={() => done(false)}
      actions={<><Button variant="primary" icon="gate" onClick={() => done(true)}>{t(L('Place the first gate', 'İlk kapıyı yerleştir'))}</Button><Button variant="ghost" onClick={() => done(false)}>{t(L('Look around first', 'Önce etrafa bakayım'))}</Button></>}>
      <ol class="ed-steps">{steps.map((s) => <li key={s.title.en}><Glyph icon={s.icon} size={2} /><div><h3>{t(s.title)}</h3><p>{t(s.text)}</p>{s.keys.length > 0 && <KeyHint keys={s.keys.map(keyName)} />}</div></li>)}</ol>
    </Dialog>
  );
}

// ───────────────────────── keys

function Help({ onClose }: Close) {
  const ed = useEditor(), rows = SHORTCUTS.filter((s) => s.keys.length);
  return (
    <Dialog open size="l" icon="keyboard" title={t(L('Keys', 'Tuşlar'))} onClose={onClose} actions={<><Button onClick={() => { ed.dialog.value = 'guide'; }}>{t(L('Show the first steps', 'İlk adımları göster'))}</Button><Toggle label={t(L('Hints at the bottom', 'Alttaki ipuçları'))} value={ed.prefs.value.showHints} onChange={(showHints) => ed.patchPrefs({ showHints })} /></>}>
      <div class="ed-keys">{(Object.keys(GROUPS) as Shortcut['group'][]).map((g) => (
        <section key={g}><h3 class="t-head">{t(GROUPS[g])}</h3><dl>{rows.filter((s) => s.group === g).map((s) => <div key={s.text.en}><dt>{s.keys.map((k) => <kbd key={k}>{keyName(k)}</kbd>)}</dt><dd>{t(s.text)}</dd></div>)}</dl></section>
      ))}</div>
    </Dialog>
  );
}

// ───────────────────────── share and import

function Share({ onClose }: Close) {
  const ed = useEditor(), map = ed.history.map.value;
  const url = useMemo(() => shareUrl(map), [map]), json = useMemo(() => formatMap(map), [map]);
  const usable = url.length <= LINK_MAX, good = url.length <= LINK_GOOD;
  const copy = (): void => { void navigator.clipboard.writeText(url).then(() => toast(L('Link copied. Whoever opens it gets a copy of this map.', 'Bağlantı kopyalandı. Açan herkes haritanın bir kopyasını alır.'), { kind: 'ok' }), () => toast(L('The browser did not allow copying. Mark the link and copy it by hand.', 'Tarayıcı kopyalamaya izin vermedi. Bağlantıyı elle seçip kopyala.'), { kind: 'warn' })); };
  return (
    <Dialog open size="m" icon="link" title={t(L('Share the map', 'Haritayı paylaş'))} onClose={onClose}>
      <section class="ed-share">
        <h3>{t(L('As a link', 'Bağlantı olarak'))}</h3>
        <p>{t(L('The whole map is inside the link. Nothing is uploaded, no account is needed.', 'Haritanın tamamı bağlantının içinde. Hiçbir şey yüklenmez, hesap gerekmez.'))}</p>
        {usable ? <div class="ed-inline"><input class="ed-link-box t-num" readOnly value={url} aria-label={t(L('Link', 'Bağlantı'))} onFocus={(e) => e.currentTarget.select()} /><Button variant="primary" icon="copy" onClick={copy}>{t(L('Copy', 'Kopyala'))}</Button></div>
          : <p class="ed-note ed-bad">{t(L('This map is too big for a link, mostly because of sculpted or painted ground. Send the file instead.', 'Bu harita bağlantıya sığmıyor, en çok yontulmuş ya da boyanmış zemin yer kaplar. Bunun yerine dosyayı gönder.'))}</p>}
        <Meter label={t(L('Length of the link', 'Bağlantı uzunluğu'))} value={url.length} max={LINK_MAX} warn={LINK_GOOD} bad={LINK_MAX} marks={[{ at: LINK_GOOD }]} format={(v) => fmt(v)} />
        {usable && !good && <p class="ed-note">{t(L('Some chat programs cut links of this length. If it does not open on the other side, send the file.', 'Bazı sohbet programları bu uzunluktaki bağlantıları keser. Karşı tarafta açılmazsa dosyayı gönder.'))}</p>}
      </section>
      <section class="ed-share">
        <h3>{t(L('As a file', 'Dosya olarak'))}</h3>
        <p>{t(L(`${fileName(map)}, ${bytes(json.length)}. Also your backup: saved maps live only in this browser.`, `${fileName(map)}, ${bytes(json.length)}. Aynı zamanda yedeğin: kayıtlı haritalar yalnızca bu tarayıcıda durur.`))}</p>
        <div class="ed-inline ed-wrap"><Button icon="data" onClick={() => download(fileName(map), json)}>{t(L('Save the file', 'Dosyayı kaydet'))}</Button><Button variant="ghost" icon="upload" onClick={() => { ed.dialog.value = 'import'; }}>{t(L('Open another map', 'Başka bir harita aç'))}</Button><Button variant="ghost" onClick={() => { ed.dialog.value = 'publish'; }}>{t(L('Put it into the game', 'Oyuna eklet'))}</Button></div>
      </section>
    </Dialog>
  );
}
function Import({ onClose }: Close) {
  const d = useDesigner(), [text, setText] = useState(''), [error, setError] = useState<L10n | null>(null);
  const open = (s: string): void => { try { const map = parseMapText(s); onClose(); void d.receive(map); } catch (e) { setError(e instanceof MapFormatError ? e.text : L('This is not an AIRMODE map.', 'Bu bir AIRMODE haritası değil.')); } };
  return (
    <Dialog open size="m" icon="upload" title={t(L('Open a map', 'Harita aç'))} onClose={onClose} actions={<><Button variant="primary" disabled={!text.trim()} onClick={() => open(text)}>{t(L('Open', 'Aç'))}</Button><Button icon="upload" onClick={() => { void pickFile().then((s) => { if (s !== null) open(s); }); }}>{t(L('Choose a file', 'Dosya seç'))}</Button></>}>
      <TextField label={t(L('Link or text of a map', 'Haritanın bağlantısı ya da metni'))} value={text} placeholder="https://…#map=1." onChange={(v) => { setText(v); setError(null); }} onEnter={() => { if (text.trim()) open(text); }} />
      {error ? <p class="ed-note ed-bad">{t(error)}</p> : <p class="ed-note">{t(L('It opens as a new map. The one you are working on is saved.', 'Yeni bir harita olarak açılır. Üzerinde çalıştığın harita kaydedilir.'))}</p>}
    </Dialog>
  );
}

// ───────────────────────── versions

const WHY: Record<MapVersion['why'], L10n> = { auto: L('While you were working', 'Çalışırken'), save: L('Saved by you', 'Senin kaydettiğin'), test: L('Before a test flight', 'Deneme uçuşundan önce'), restore: L('Before going back', 'Geri dönmeden önce') };
function Versions({ onClose }: Close) {
  const d = useDesigner(), list = d.versions.value;
  // Autosave adds versions on its own while the window is closed
  useEffect(() => { void d.refreshVersions(); }, []);
  return (
    <Dialog open size="m" icon="replay" title={t(L('Older versions', 'Eski sürümler'))} onClose={onClose}>
      {!list.length ? <EmptyState icon="replay" title={t(L('No versions yet', 'Henüz sürüm yok'))} text={t(L('One is kept every few minutes, with Ctrl S and before every test flight. The last 20 stay.', 'Birkaç dakikada bir, Ctrl S ile ve her deneme uçuşundan önce bir sürüm saklanır. Son 20 sürüm kalır.'))} />
        : <ul class="ed-versions">{list.map((v) => <li key={v.at}><div><b>{date(v.at)}</b><span>{t(WHY[v.why])}</span></div><span class="t-num">{t(L(`${v.objects} pieces, ${v.gates} gates`, `${v.objects} parça, ${v.gates} kapı`))}</span><Button size="s" onClick={() => { void d.restore(v).then(onClose); }}>{t(L('Go back to this', 'Buna dön'))}</Button></li>)}</ul>}
      {list.length > 0 && <p class="ed-note">{t(L('Going back can be undone like everything else.', 'Eski sürüme dönmek de her şey gibi geri alınabilir.'))}</p>}
    </Dialog>
  );
}

// ───────────────────────── publish

function Publish({ onClose }: Close) {
  const ed = useEditor(), d = useDesigner(), map = ed.history.map.value, slug = slugOf(map), own = builtinMaps.value;
  const errors = ed.problems.value.filter((p) => p.level === 'error').length, times = map.courses.every((c) => c.medals.author > 0) && (map.courses.length > 0 || map.category !== 'race');
  const checks: [boolean, L10n][] = [
    [!errors, L('No errors in the check', 'Denetimde hata yok')],
    [!!map.name.en.trim() && !!map.name.tr.trim(), L('A name in both languages', 'İki dilde ad')],
    [!own.some((m) => m.id === slug), L('A name that no map of the game has', 'Oyundaki haritalarda olmayan bir ad')],
    [!!map.blurb.en.trim() && !!map.blurb.tr.trim(), L('One sentence about it in both languages', 'İki dilde birer cümle tanıtım')],
    [times, L('Medal times that were really flown', 'Gerçekten uçulmuş madalya süreleri')],
    [!!map.thumb, L('A view for the picture', 'Fotoğraf için bir görüntü')],
  ];
  return (
    <Dialog open size="m" icon="upload" title={t(L('Put your map into the game', 'Haritanı oyuna eklet'))} onClose={onClose} actions={<><Button variant="primary" icon="data" onClick={() => download(`${slug}.json`, formatMap({ ...map, id: slug }))}>{t(L('Save the map file', 'Harita dosyasını kaydet'))}</Button><Button icon="camera" onClick={() => { void d.exportPictures(slug); }}>{t(L('Save the pictures', 'Fotoğrafları kaydet'))}</Button></>}>
      <p>{t(L('AIRMODE is open source. Maps from pilots become part of the game through a pull request.', 'AIRMODE açık kaynaklıdır. Pilotların haritaları pull request ile oyunun parçası olur.'))}</p>
      <ul class="ed-checks">{checks.map(([ok, text]) => <li key={text.en} class={ok ? 'ed-good' : 'ed-bad'}><Glyph icon={ok ? 'check' : 'close'} size={1} />{t(text)}</li>)}</ul>
      <ol class="ed-how">
        <li>{t(L('Fork the project on GitHub and put the map file here. The name of the file is the id of the map.', 'Projeyi GitHub’da forkla ve harita dosyasını buraya koy. Dosyanın adı haritanın kimliği olur.'))} <code>src/maps/community/{slug}.json</code></li>
        <li>{t(L('Put the two pictures here. They show the view you chose for the picture.', 'İki fotoğrafı buraya koy. Fotoğraf için seçtiğin görüntüyü gösterirler.'))} <code>public/assets/maps/</code></li>
        <li>{t(L('Run this once. It enters every file of that folder into the list of maps, there is nothing to write by hand.', 'Şunu bir kez çalıştır. Klasördeki her dosyayı harita listesine yazar, elle bir şey eklemene gerek yok.'))} <code>npm run gen</code></li>
        <li>{t(L('Open a pull request and write your best time into it. Others will fly the map and tell you what they think.', 'Pull request aç ve en iyi süreni yaz. Diğer pilotlar haritayı uçar ve görüşlerini yazar.'))}</li>
      </ol>
      <p class="ed-note">{t(L('With the pull request you publish the map under the license of the game, GPL-3.0-or-later. Use invented names, no real brands.', 'Pull request ile haritayı oyunun lisansı GPL-3.0-or-later altında yayımlarsın. Uydurma isimler kullan, gerçek marka olmasın.'))}</p>
    </Dialog>
  );
}

// ───────────────────────── arrays

const arr = signal<{ kind: 'line' | 'circle' | 'curve' | 'race'; count: number; step: Vec3; radius: number; sweep: number; turn: boolean }>({ kind: 'line', count: 4, step: [0, 0, 0], radius: 10, sweep: 360, turn: true });
function ArrayDialog({ onClose }: Close) {
  const ed = useEditor(), a = arr.value, set = (p: Partial<typeof a>): void => { arr.value = { ...arr.peek(), ...p }; };
  const line = ed.line.value, kind = a.kind === 'race' && !line ? 'curve' : a.kind;
  const [box] = useState(() => ed.selectionBox());
  // Starts with the size of the selection, so that the copies stand side by side
  useEffect(() => { if (box) set({ step: [Math.max(0.5, Math.round((box.max.x - box.min.x) * 20) / 20), 0, 0], radius: Math.max(2, Math.round((box.max.x - box.min.x) * 3)) }); }, []);
  const run = (): void => {
    if (kind === 'curve' || kind === 'race') { onClose(); ed.arrayAlong(a.count, kind === 'race' ? 'line' : 'curve'); return; }
    const c = ed.selectionCenter();
    // The circle lies in front of the selection, which is its first piece
    const center: Vec3 = [c[0], c[1], c[2] - a.radius];
    ed.array((xs) => (kind === 'line' ? linearArray(xs, a.count, a.step) : radialArray(xs, a.count, center, a.sweep, a.turn)));
    onClose();
  };
  return (
    <Dialog open title={t(L('Array', 'Dizi'))} onClose={onClose} actions={<><Button variant="primary" onClick={run}>{t(kind === 'curve' ? L('Draw the curve', 'Eğriyi çiz') : L(`Make ${a.count}`, `${a.count} tane yap`))}</Button><Button variant="ghost" onClick={onClose}>{t(L('Cancel', 'Vazgeç'))}</Button></>}>
      <div class="ed-params">
        <SegmentedControl hideLabel label={t(L('Form', 'Biçim'))} value={kind} options={[{ value: 'line' as const, label: t(L('In a row', 'Sıra')) }, { value: 'circle' as const, label: t(L('In a circle', 'Daire')) }, { value: 'curve' as const, label: t(L('Along a curve', 'Eğri boyunca')) }, ...(line ? [{ value: 'race' as const, label: t(L('Along the course', 'Parkur boyunca')) }] : [])]} onChange={(k) => set({ kind: k })} />
        <Slider label={t(L('Pieces, with the first one', 'Parça sayısı, ilki dahil'))} min={2} max={kind === 'curve' || kind === 'race' ? 120 : 40} value={a.count} onChange={(count) => set({ count })} />
        {kind === 'curve' || kind === 'race' ? <p class="ed-note">{t(kind === 'curve' ? L('Click the points of the curve in the scene, Enter makes the row. It starts at the selected piece, the copies turn with the curve.', 'Eğrinin noktalarına sahnede tıkla, Enter sırayı oluşturur. Seçili parçadan başlar, kopyalar eğriyle birlikte döner.') : L('The copies follow the racing line of the whole lap. They keep the distance and the angle that the selected piece has to it, so put the first one beside the track.', 'Kopyalar tur boyunca yarış çizgisini izler. Seçili parçanın çizgiye uzaklığını ve açısını korurlar, bu yüzden ilkini pistin kenarına koy.'))}</p>
          : kind === 'line' ? <div class="ed-vec"><span class="ed-vec-name">{t(L('Step', 'Adım'))}</span>{(['x', 'y', 'z'] as const).map((k, i) => <span key={k} class={`ed-axis ed-axis-${k}`}><i>{k.toUpperCase()}</i><NumberField size="s" label={k.toUpperCase()} value={a.step[i]} step={0.05} unit="m" onChange={(v) => { const step: Vec3 = [...a.step]; step[i] = v; set({ step }); }} /></span>)}</div>
          : <>
            <Slider label={t(L('Radius', 'Yarıçap'))} unit="m" min={0.5} max={200} step={0.5} value={a.radius} onChange={(radius) => set({ radius })} />
            <Slider label={t(L('Part of the circle', 'Dairenin ne kadarı'))} unit="°" min={-360} max={360} step={5} value={a.sweep} onChange={(sweep) => set({ sweep })} />
            <Toggle label={t(L('Turn the pieces with the circle', 'Parçalar daireyle dönsün'))} value={a.turn} onChange={(turn) => set({ turn })} />
          </>}
      </div>
    </Dialog>
  );
}
