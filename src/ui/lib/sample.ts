// The picture behind the previews in the settings: what the camera sees right now, or a map when nothing flies.
import { useEffect, useState } from 'preact/hooks';
import { app } from '../../core/app';
import { route } from '../../core/store';
import { allMaps, lastSession, pictures } from '../content';

const load = (src: string) => new Promise<string>((ok, no) => { const i = new Image(); i.onload = () => ok(src); i.onerror = () => no(new Error('no picture')); i.src = src; });

/** Address of an image, null while it loads. */
export function useSamplePicture(): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let on = true, own: string | undefined;
    const shoot = async () => { own = URL.createObjectURL(await app.screenshot(960, 540)); return own; };
    const id = lastSession.peek()?.map ?? allMaps.peek()[0]?.id;
    const first = route.peek().screen === 'game' || !id ? shoot() : load(pictures.url(id, false)).catch(shoot);
    first.then((u) => { if (on) setUrl(u); else if (own) URL.revokeObjectURL(own); }, (e) => console.warn('no preview picture', e));
    return () => { on = false; if (own) URL.revokeObjectURL(own); };
  }, []);
  return url;
}
