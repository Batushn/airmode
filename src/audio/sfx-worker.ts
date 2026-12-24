// Renders all one-shot sounds once, away from the main thread.
import { allSounds, renderSound } from './sfx';

addEventListener('message', (e: MessageEvent<number>) => {
  for (const name of allSounds()) {
    const r = renderSound(name, e.data);
    if (r) postMessage({ name, left: r.left, right: r.right }, { transfer: r.right ? [r.left.buffer, r.right.buffer] : [r.left.buffer] });
  }
  postMessage({ done: true });
});
