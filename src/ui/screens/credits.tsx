import { useEffect, useState } from 'preact/hooks';
import { app } from '../../core/app';
import type { Manifest } from '../../core/assets';
import { L, t } from '../../core/i18n';
import type { L10n } from '../../core/types';
import { currentDrone } from '../content';
import { Button, Icon, Tabs } from '../kit';
import { Screen } from '../shell';

const SOURCE = 'https://github.com/Batushn/airmode';
const LICENSE = 'https://www.gnu.org/licenses/gpl-3.0.html';
const SOFTWARE: [name: string, licence: string, url: string, use: L10n][] = [
  ['three.js', 'MIT', 'https://threejs.org', L('Rendering', 'Görüntüleme')],
  ['Basis Universal', 'Apache-2.0', 'https://github.com/BinomialLLC/basis_universal', L('Texture compression', 'Doku sıkıştırma')],
  ['AMD FidelityFX FSR 1', 'MIT', 'https://github.com/GPUOpen-Effects/FidelityFX-FSR', L('Enlarging the picture', 'Görüntüyü büyütme')],
  ['meshoptimizer', 'MIT', 'https://github.com/zeux/meshoptimizer', L('Model compression', 'Model sıkıştırma')],
  ['Preact and signals', 'MIT', 'https://preactjs.com', L('Interface', 'Arayüz')],
  ['fflate', 'MIT', 'https://github.com/101arrowz/fflate', L('Compression', 'Sıkıştırma')],
  ['noble-secp256k1', 'MIT', 'https://github.com/paulmillr/noble-secp256k1', L('Signatures for finding other pilots', 'Diğer pilotları bulurken imzalar')],
  ['Archivo', 'OFL 1.1', 'https://github.com/Omnibus-Type/Archivo', L('Typeface, Omnibus-Type', 'Yazı tipi, Omnibus-Type')],
  ['Betaflight', 'GPL-3.0', 'https://betaflight.com', L('Origin of the flight controller algorithms', 'Uçuş kontrolcüsü algoritmalarının kaynağı')],
];

export function Credits() {
  const [credits, setCredits] = useState<Manifest['credits'] | null>(null);
  const [tab, setTab] = useState<'about' | 'assets' | 'software'>('about');
  useEffect(() => { app.showroom(currentDrone.peek() ?? null, 'home'); fetch(`${import.meta.env.BASE_URL}assets/manifest.json`).then((r) => r.json()).then((m: Manifest) => setCredits(m.credits ?? []), () => setCredits([])); }, []);
  const people = [...(credits ?? []).reduce((m, c) => m.set(c.author, [...(m.get(c.author) ?? []), c]), new Map<string, Manifest['credits']>())].sort((a, b) => b[1].length - a[1].length);
  return (
    <Screen title={L('Credits and licences', 'Emeği geçenler ve lisanslar')} scrim="soft" class="credits">
      <div class="credits-page" data-hit>
        <Tabs label={t(L('Credits', 'Emeği geçenler'))} value={tab} onChange={setTab} shoulder tabs={[{ id: 'about', label: 'AIRMODE' }, { id: 'assets', label: t(L('Textures and models', 'Doku ve modeller')), badge: credits?.length }, { id: 'software', label: t(L('Software', 'Yazılım')), badge: SOFTWARE.length }]} />
        {tab === 'about' && <div class="prose">
          <p>{t(L('AIRMODE is free software. You may use, study, share and change it under the GNU General Public License, version 3 or later. If you pass on a changed version, pass on its source code too.', 'AIRMODE özgür yazılımdır. GNU Genel Kamu Lisansı sürüm 3 veya sonrası altında kullanabilir, inceleyebilir, paylaşabilir ve değiştirebilirsin. Değiştirdiğin sürümü dağıtırsan kaynak kodunu da ver.'))}</p>
          <p>{t(L('It comes without any warranty. A simulator is no substitute for the rules at your field: check them before you fly outside.', 'Hiçbir garanti verilmez. Simülatör sahadaki kuralların yerini tutmaz, dışarıda uçmadan önce kurallara bak.'))}</p>
          <p>{t(L('All brands and product names inside the simulator are made up.', 'Simülatördeki bütün marka ve ürün adları uydurmadır.'))}</p>
          <div class="row"><Button variant="plate" icon="link" onClick={() => window.open(SOURCE, '_blank', 'noopener')}>{t(L('Source code', 'Kaynak kod'))}</Button><Button icon="link" onClick={() => window.open(LICENSE, '_blank', 'noopener')}>{t(L('Read the licence', 'Lisansı oku'))}</Button></div>
        </div>}
        {tab === 'assets' && <div class="prose">
          <p>{t(L('Textures, skies and models are in the public domain (CC0). These people made them and gave them away:', 'Dokular, gökyüzleri ve modeller kamu malı (CC0). Bunları yapıp herkese veren insanlar:'))}</p>
          <ul class="people">{people.map(([who, list]) => <li key={who}><b>{who}</b><span>{list.map((c, i) => <>{i > 0 && ', '}<a href={c.source} target="_blank" rel="noopener">{c.asset}</a></>)}</span></li>)}</ul>
        </div>}
        {tab === 'software' && <ul class="soft">{SOFTWARE.map(([n, l, u, use]) => <li key={n}><a href={u} target="_blank" rel="noopener"><b>{n}</b><Icon name="link" size={.9} /></a><span>{t(use)}</span><span class="t-muted">{l}</span></li>)}</ul>}
      </div>
    </Screen>
  );
}
