// Garage and tuning. Loaded on first use by src/ui/lib/modules.tsx, which knows these names.
import { useEffect } from 'preact/hooks';
import { route, setSetting, settings } from '../../core/store';
import { contentReady } from '../content';
import { draft, flush, open } from './state';
import { Builder } from './views/builder';
import { Hangar } from './views/hangar';
import './garage.css';

export { CameraAngle, Tune, TunePanel } from './views/tune';

/** `go('garage')` opens the hangar, `go('garage', 'build')` the workbench with the current drone, any other argument is the id of a drone. */
export function Garage() {
  const ready = contentReady.value, arg = route.value.arg;
  useEffect(() => {
    if (!ready) return;
    if (!arg || arg === 'build') open(settings.peek().drone_id);
    // An asked drone is asked once: coming back here keeps the one that was picked since.
    else { const d = open(arg); if (d) setSetting('drone_id', d.id); route.value = { screen: 'garage' }; }
    return flush;
  }, [ready, arg]);
  // Whatever stands in the garage is the drone that flies.
  const id = draft.value?.id;
  useEffect(() => { if (id && settings.peek().drone_id !== id) setSetting('drone_id', id); }, [id]);
  // Hangar and workbench share one step of the way back.
  return arg === 'build' && draft.value ? <Builder onDone={() => { route.value = { screen: 'garage' }; }} /> : <Hangar onBuild={() => { route.value = { screen: 'garage', arg: 'build' }; }} />;
}
