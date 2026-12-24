// Spoken lap times with the voices of the operating system.
import type { Lang } from '../core/i18n';

function clock(t: number, l: Lang): string {
  const m = Math.floor(t / 60), s = (t - m * 60).toFixed(2);
  if (l === 'tr') return m ? `${m} dakika ${s.replace('.', ',')}` : s.replace('.', ',');
  return m ? `${m} minute${m > 1 ? 's' : ''} ${s}` : s;
}
export const lapText = (lap: number, time: number, best: boolean, l: Lang): string =>
  l === 'tr' ? `Tur ${lap}. ${clock(time, l)}.${best ? ' En iyi tur.' : ''}` : `Lap ${lap}. ${clock(time, l)}.${best ? ' Best lap.' : ''}`;
export const finishText = (time: number, best: boolean, l: Lang): string =>
  l === 'tr' ? `Bitti. ${clock(time, l)}.${best ? ' Yeni rekor.' : ''}` : `Finished. ${clock(time, l)}.${best ? ' New record.' : ''}`;

export function speak(text: string, l: Lang, volume: number): void {
  const synth = typeof speechSynthesis === 'undefined' ? null : speechSynthesis;
  if (!synth || volume <= 0) return;
  // Without a voice of that language the system would read Turkish with an English voice: better say nothing.
  const voices = synth.getVoices();
  const voice = voices.find((v) => v.lang.toLowerCase().startsWith(l) && v.localService) ?? voices.find((v) => v.lang.toLowerCase().startsWith(l));
  if (voices.length && !voice) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = l === 'tr' ? 'tr-TR' : 'en-US';
  if (voice) u.voice = voice;
  u.rate = 1.12;
  u.volume = Math.min(1, volume);
  synth.cancel();
  synth.speak(u);
}
export function hush(): void { if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel(); }
