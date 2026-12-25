// What kind of machine runs the game: phones and tablets get their own graphics presets, a smaller picture and a slower menu.
//
// `?device=mobile` or `?device=desktop` in the address overrides the guess, for testing on the other kind.

export interface DeviceInfo {
  /** Phone or tablet: touch first, a small graphics chip, a battery and a tab that the system closes when it takes too much memory. */
  mobile: boolean;
  /** iPhone or iPad. Safari has no full screen for pages there; an icon on the home screen gives one. */
  ios: boolean;
  android: boolean;
  /** Started from an icon on the home screen. */
  installed: boolean;
  /** Memory in GB as the browser reports it (Chrome only, at most 8), 0 when unknown. */
  memory: number;
}

type Nav = Navigator & { userAgentData?: { mobile?: boolean }; deviceMemory?: number; standalone?: boolean };

/** The parts are passed in, so that tests can ask about any machine. */
export function detectDevice(o: { ua: string; platform?: string; touchPoints?: number; uaMobile?: boolean; coarse?: boolean; memory?: number; installed?: boolean; force?: string | null }): DeviceInfo {
  // iPadOS asks for desktop pages and calls itself a Mac. Macs have no touch screen.
  const ipad = /iPad/.test(o.ua) || (/Macintosh|MacIntel/.test(o.ua + (o.platform ?? '')) && (o.touchPoints ?? 0) > 1);
  const ios = ipad || /iPhone|iPod/.test(o.ua);
  const android = /Android/i.test(o.ua);
  const guess = o.uaMobile ?? (ios || android || /Mobile|Silk|Kindle|Opera Mini/i.test(o.ua) || !!o.coarse);
  const mobile = o.force === 'mobile' ? true : o.force === 'desktop' ? false : guess || ios || android;
  return { mobile, ios, android, installed: !!o.installed, memory: o.memory ?? 0 };
}

function here(): DeviceInfo {
  if (typeof navigator === 'undefined') return { mobile: false, ios: false, android: false, installed: false, memory: 0 };
  const n = navigator as Nav;
  let force: string | null = null;
  try { force = new URLSearchParams(location.search).get('device'); } catch { /* no address in workers and tests */ }
  const media = (q: string) => typeof matchMedia === 'function' && matchMedia(q).matches;
  return detectDevice({
    ua: n.userAgent, platform: n.platform, touchPoints: n.maxTouchPoints, uaMobile: n.userAgentData?.mobile || undefined,
    coarse: media('(pointer: coarse) and (hover: none)'), memory: n.deviceMemory, installed: n.standalone === true || media('(display-mode: fullscreen), (display-mode: standalone)'), force,
  });
}

export const device: DeviceInfo = here();
