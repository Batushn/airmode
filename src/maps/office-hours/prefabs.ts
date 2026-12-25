// Pieces that only exist on the office floor: its structure, the desks, what stands in every zone, and the city outside.
import { registerPrefabs } from '../../world/prefabs/registry';
import { def, pNum, pSeed, pSel } from '../../world/prefabs/urban/lib/def';
import { num, str } from '../../world/prefabs/urban/lib/build';
import { cluster, ZONES, type ZoneId } from './rooms';
import { city, structure, terrace } from './shell';

const T = ['indoor', 'whoop', 'office'];
registerPrefabs([
  def('office_structure', ['Office floor', 'Ofis katı'], 'structure', [pSeed()], (b) => { structure(b); terrace(b); }, T),
  def('office_city', ['Office tower and city', 'Ofis kulesi ve şehir'], 'structure', [pSeed()], city, T),
  def('office_desks', ['Four desks with partitions', 'Bölmeli dört masa'], 'indoor', [pNum('variant', ['Variant', 'Çeşit'], 1, 1, 9)], (b, p) => cluster(b, Math.round(num(p, 'variant', 1))), T),
  def('office_zone', ['Things of an office zone', 'Ofis bölümü eşyası'], 'indoor', [pSel('zone', ['Zone', 'Bölüm'], 'lounge', { lobby: ['Lift lobby', 'Asansör holü'], print: ['Print room', 'Fotokopi odası'], corridor: ['Corridor', 'Koridor'], box: ['Glass box', 'Cam kutu'], server: ['Server room', 'Sunucu odası'], lounge: ['Lounge', 'Dinlenme alanı'], desks: ['Hot desks', 'Ortak masa'], workshop: ['Workshop table', 'Atölye masası'], terrace: ['Terrace', 'Teras'] }), pSeed()], (b, p) => {
    const z = ZONES[str(p, 'zone', 'lounge') as ZoneId] ?? ZONES.lounge; b.at([-z.at[0], -z.at[1], -z.at[2]], () => b.lod(0, z.far, () => z.build(b)));
  }, T),
]);
