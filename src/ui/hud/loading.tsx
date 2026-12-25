import { useEffect, useState } from 'preact/hooks';
import { L, t } from '../../core/i18n';
import { route, settings } from '../../core/store';
import type { L10n } from '../../core/types';
import { lessons, pendingMap } from '../content';
import { hud } from '../hud-state';
import { Button, Icon, Progress } from '../kit';
import { CoursePlan, MapPicture } from '../lib/course';
import { pct } from '../lib/format';

/** Things a pilot can use in the next minutes. */
const TIPS: L10n[] = [
  L('Look at the gate after the next one. Your hands already know the one in front.', 'Bir sonraki değil, ondan sonraki kapıya bak. Öndekini ellerin zaten biliyor.'),
  L('Too fast into a corner? Roll first, then pull. Yaw only follows.', 'Viraja hızlı mı girdin? Önce roll, sonra pitch çek. Yaw sadece eşlik eder.'),
  L('Punch out of a dive early. Falling into your own air makes the drone shake.', 'Dalıştan erken çık. Kendi havana düşersen drone titrer.'),
  L('More camera tilt means more speed. Start near 25°, race with 40° or more.', 'Kamera açısı arttıkça hız artar. 25° civarı başla, yarışta 40° ve üstüne çık.'),
  L('Small throttle moves win races. Try to fly a whole lap without touching zero or full.', 'Yarışı küçük gaz hareketleri kazandırır. Bir turu hiç sıfır ya da tam gaz yapmadan uçmayı dene.'),
  L('Upside down after a crash? Turtle mode flips the drone back.', 'Düşünce ters mi kaldın? Turtle modu drone’u çevirir.'),
  L('Rates too twitchy? Lower the centre sensitivity before the full rate.', 'Rate fazla mı sinirli? Tam rate’ten önce merkez hassasiyetini düşür.'),
  L('T takes you back to the last gate, so you can practise one corner again and again.', 'T seni son kapıya götürür, aynı virajı tekrar tekrar çalışabilirsin.'),
  L('A heavier pack flies longer but answers later. Try both sizes in the garage.', 'Büyük pil uzun uçurur ama geç tepki verir. Garajda ikisini de dene.'),
  L('Let the ghost of your best lap pull you. Pass it, then switch to the author.', 'En iyi turunun hayaleti seni çeksin. Onu geç, sonra yapımcıya geç.'),
];
let tipIndex = Math.floor(Math.random() * TIPS.length);

/** Half a map cannot be taken down safely while its files still arrive. A fresh page is in the menu within seconds. */
function giveUp(): void { location.replace(location.pathname); }

export function Loading() {
  const s = hud.loading.value, info = pendingMap.value, map = s?.map ?? null;
  const [tip] = useState(() => TIPS[(tipIndex = (tipIndex + 1) % TIPS.length)]!);
  const [late, setLate] = useState(false);
  useEffect(() => { const id = setTimeout(() => setLate(true), 20_000); return () => clearTimeout(id); }, []);
  if (!s) return null;
  const course = map?.courses.find((c) => c.id === s.req?.course), lesson = lessons.value.find((l) => l.id === s.req?.lesson);
  const name = map?.name ?? info?.name;
  return (
    <section class="loading" data-hit aria-busy="true" aria-label={t(L('Loading', 'Yükleniyor'))}>
      {(map ?? info) && <MapPicture id={(map ?? info)!.id} />}
      {map && course && <CoursePlan map={map} course={course} />}
      <div class="loading-text">
        <h2 class="t-wide">{lesson ? t(lesson.title) : name ? t(name) : ''}</h2>
        {(course || lesson) && <p class="loading-sub">{lesson ? name && t(name) : course && t(course.name)}</p>}
        {settings.value.interface.tips && <p class="loading-tip"><Icon name="info" />{t(tip)}</p>}
      </div>
      <div class="loading-bar"><Progress value={s.progress} label={t(s.label)} /><p><span>{t(s.label)}</span><span class="t-num">{pct(s.progress)}</span></p>
        {late && <p class="t-small loading-late"><span>{t(L('The first visit takes longer: textures are downloaded once and kept.', 'İlk açılış uzun sürer: dokular bir kez indirilip saklanır.'))}</span>{route.value.mode !== 'editor_test' && <Button size="s" variant="ghost" icon="back" sound="back" onClick={giveUp}>{t(L('Back to the menu', 'Menüye dön'))}</Button>}</p>}</div>
    </section>
  );
}
