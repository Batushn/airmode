// First page: go on with a map of your own, or begin from a template or a map of the game.
import { useEffect, useState } from 'preact/hooks';
import { L, t } from '../../core/i18n';
import { deleteMap, userMaps } from '../../core/store';
import type { MapDef } from '../../core/types';
import { builtinMaps } from '../../ui/content';
import { Button, clickSound, confirm, hoverSound, IconButton, toast } from '../../ui/kit';
import { MapPicture } from '../../ui/lib/course';
import { size } from '../../ui/lib/format';
import { MapFormatError, parseMapText } from '../codec';
import { download, fileName, forgetMap, loadThumb } from '../storage';
import { formatMap } from '../codec';
import { duplicateMap, TEMPLATES } from '../templates';
import { TemplateArt } from './art';
import { useDesigner } from './context';

export function StartPage() {
  const d = useDesigner(), own = [...userMaps.value].reverse(), built = builtinMaps.value;
  const file = (): void => { void pickFile().then((text) => { if (text !== null) openText(text); }); };
  const openText = (text: string): void => { try { void d.receive(parseMapText(text)); } catch (e) { toast(e instanceof MapFormatError ? e.text : L('This is not an AIRMODE map.', 'Bu bir AIRMODE haritası değil.'), { kind: 'error' }); } };
  const paste = (): void => { void navigator.clipboard.readText().then(openText, () => toast(L('The browser does not allow reading the clipboard. Open the link itself instead.', 'Tarayıcı panoyu okumaya izin vermiyor. Bunun yerine bağlantıyı doğrudan aç.'), { kind: 'warn' })); };
  // A file may be dropped anywhere on the page
  const drop = (e: DragEvent): void => { e.preventDefault(); const f = e.dataTransfer?.files[0]; if (f) void f.text().then(openText); };
  return (
    <main class="ed-start" data-hit onDragOver={(e) => e.preventDefault()} onDrop={drop}>
      <header>
        <IconButton icon="back" label={t(L('Back to the menu', 'Menüye dön'))} sound="back" onClick={() => { void d.leave(true); }} />
        <h1 class="t-wide">{t(L('Map designer', 'Harita tasarımı'))}</h1>
        <div class="ed-inline"><Button icon="upload" onClick={file}>{t(L('Open a file', 'Dosya aç'))}</Button><Button icon="link" onClick={paste}>{t(L('Paste a link', 'Bağlantı yapıştır'))}</Button></div>
      </header>
      <section aria-labelledby="ed-new"><h2 id="ed-new" class="t-head">{t(L('Start something new', 'Yeni bir harita başlat'))}</h2>
        <ul class="ed-templates">{TEMPLATES.map((x) => (
          <li key={x.id}><button type="button" onPointerEnter={hoverSound} onClick={() => { clickSound(); void d.create(x.id); }}><TemplateArt id={x.id} /><b>{t(x.name)}</b><span>{t(x.text)}</span></button></li>
        ))}</ul>
      </section>
      {own.length > 0 && <section aria-labelledby="ed-own"><h2 id="ed-own" class="t-head">{t(L('Your maps', 'Haritaların'))}</h2><ul class="ed-maps">{own.map((m) => <OwnMap key={m.id} map={m} />)}</ul></section>}
      {built.length > 0 && <section aria-labelledby="ed-built"><h2 id="ed-built" class="t-head">{t(L('Make your own version of a game map', 'Oyundaki bir haritanın kendi sürümünü yap'))}</h2>
        <ul class="ed-maps">{built.map((m) => (
          <li key={m.id}><button type="button" onPointerEnter={hoverSound} onClick={() => { clickSound(); void m.load().then((def) => d.open(def), () => toast(L('This map could not be opened.', 'Bu harita açılamadı.'), { kind: 'error' })); }}><MapPicture id={m.id} small lazy /><b>{t(m.name)}</b><span>{m.size_m ? size(m.size_m) : ''}</span></button></li>
        ))}</ul>
      </section>}
    </main>
  );
}

function OwnMap({ map }: { map: MapDef }) {
  const d = useDesigner(), [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let mine: string | null = null, live = true;
    void loadThumb(map.id).then((b) => { if (b && live) { mine = URL.createObjectURL(b); setUrl(mine); } });
    return () => { live = false; if (mine) URL.revokeObjectURL(mine); };
  }, [map]);
  const drop = async (): Promise<void> => {
    if (!(await confirm({ title: L(`Delete “${map.name.en}”?`, `“${map.name.tr}” silinsin mi?`), text: L('The map and its older versions are gone for good. Export it first if you might want it back.', 'Harita ve eski sürümleri kalıcı olarak silinir. Geri isteyebilirsen önce dışa aktar.'), yes: L('Delete map', 'Haritayı sil'), danger: true }))) return;
    await Promise.all([deleteMap(map.id), forgetMap(map.id)]);
  };
  const gates = map.courses.reduce((n, c) => n + c.gates.length, 0);
  return (
    <li>
      <button type="button" onPointerEnter={hoverSound} onClick={() => { clickSound(); void d.open(map); }}>
        {url ? <img class="pic" src={url} alt="" /> : <span class="pic pic-none" aria-hidden="true" />}<b>{t(map.name)}</b><span>{t(L(`${map.objects.length} pieces, ${gates} gates`, `${map.objects.length} parça, ${gates} kapı`))}</span>
      </button>
      <div class="ed-map-tools">
        <IconButton size="s" icon="copy" label={t(L('Duplicate', 'Çoğalt'))} onClick={() => { void d.receive(duplicateMap(map, map.author)); }} />
        <IconButton size="s" icon="data" label={t(L('Save as a file', 'Dosya olarak kaydet'))} onClick={() => download(fileName(map), formatMap(map))} />
        <IconButton size="s" icon="trash" label={t(L('Delete', 'Sil'))} onClick={() => { void drop(); }} />
      </div>
    </li>
  );
}

/** Text of a file the user chooses, null when the choice was cancelled. */
export function pickFile(): Promise<string | null> {
  return new Promise((resolve) => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = '.json,application/json';
    i.onchange = () => { const f = i.files?.[0]; if (f) void f.text().then(resolve); else resolve(null); };
    i.oncancel = () => resolve(null);
    i.click();
  });
}
