// Garage and tuning. Loaded on first use by src/ui/lib/modules.tsx, which knows these three names.
import { useEffect, useState } from 'preact/hooks';
import { route, setSetting, settings } from '../../core/store';
import { contentReady } from '../content';
import { draft, flush, open } from './state';
import { Builder } from './views/builder';
import { Hangar } from './views/hangar';
import './garage.css';

export { Tune, TunePanel } from './views/tune';

/** `go('garage')` opens the hangar, `go('garage', 'build')` the workbench with the current drone, any other argument is the id of a drone. */
export function Garage() {
  const ready = contentReady.value, arg = route.value.arg, [build, setBuild] = useState(arg === 'build');
  useEffect(() => { if (ready) open(arg && arg !== 'build' ? arg : settings.peek().drone_id); return flush; }, [ready, arg]);
  // Whatever stands in the garage is the drone that flies.
  const id = draft.value?.id;
  useEffect(() => { if (id && settings.peek().drone_id !== id) setSetting('drone_id', id); }, [id]);
  return build && draft.value ? <Builder onDone={() => setBuild(false)} /> : <Hangar onBuild={() => setBuild(true)} />;
}
