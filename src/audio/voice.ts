// Spoken lap times with the voices of the operating system.
import { decimalComma, localeOf, type Lang } from '../core/i18n';

interface Words { lap: string; finished: string; best: string; record: string; minute: (m: number) => string }
const WORDS: Record<Lang, Words> = {
  en: { lap: 'Lap', finished: 'Finished', best: 'Best lap', record: 'New record', minute: (m) => `${m} minute${m > 1 ? 's' : ''}` },
  tr: { lap: 'Tur', finished: 'Bitti', best: 'En iyi tur', record: 'Yeni rekor', minute: (m) => `${m} dakika` },
  de: { lap: 'Runde', finished: 'Ziel', best: 'Beste Runde', record: 'Neuer Rekord', minute: (m) => `${m} ${m > 1 ? 'Minuten' : 'Minute'}` },
  fr: { lap: 'Tour', finished: 'Terminé', best: 'Meilleur tour', record: 'Nouveau record', minute: (m) => `${m} minute${m > 1 ? 's' : ''}` },
  es: { lap: 'Vuelta', finished: 'Terminado', best: 'Mejor vuelta', record: 'Nuevo récord', minute: (m) => `${m} ${m > 1 ? 'minutos' : 'minuto'}` },
  it: { lap: 'Giro', finished: 'Finito', best: 'Giro migliore', record: 'Nuovo record', minute: (m) => `${m} ${m > 1 ? 'minuti' : 'minuto'}` },
  pt: { lap: 'Volta', finished: 'Fim', best: 'Melhor volta', record: 'Novo recorde', minute: (m) => `${m} ${m > 1 ? 'minutos' : 'minuto'}` },
  pl: { lap: 'Okrążenie', finished: 'Koniec', best: 'Najlepsze okrążenie', record: 'Nowy rekord', minute: (m) => `${m} ${m === 1 ? 'minuta' : m % 10 >= 2 && m % 10 <= 4 && (m % 100 < 12 || m % 100 > 14) ? 'minuty' : 'minut'}` },
  ru: { lap: 'Круг', finished: 'Финиш', best: 'Лучший круг', record: 'Новый рекорд', minute: (m) => `${m} ${m % 10 === 1 && m % 100 !== 11 ? 'минута' : m % 10 >= 2 && m % 10 <= 4 && (m % 100 < 12 || m % 100 > 14) ? 'минуты' : 'минут'}` },
  ja: { lap: 'ラップ', finished: 'フィニッシュ', best: 'ベストラップ', record: '新記録', minute: (m) => `${m}分` },
  ko: { lap: '랩', finished: '완주', best: '베스트 랩', record: '신기록', minute: (m) => `${m}분` },
  zh: { lap: '第', finished: '完成', best: '最快圈', record: '新纪录', minute: (m) => `${m}分` },
};

function clock(t: number, l: Lang): string {
  const m = Math.floor(t / 60), s0 = (t - m * 60).toFixed(2), s = decimalComma(l) ? s0.replace('.', ',') : s0;
  return m ? `${WORDS[l].minute(m)} ${s}` : s;
}
const lapName = (lap: number, l: Lang): string => (l === 'zh' ? `第${lap}圈` : `${WORDS[l].lap} ${lap}`);
export const lapText = (lap: number, time: number, best: boolean, l: Lang): string => `${lapName(lap, l)}. ${clock(time, l)}.${best ? ` ${WORDS[l].best}.` : ''}`;
export const finishText = (time: number, best: boolean, l: Lang): string => `${WORDS[l].finished}. ${clock(time, l)}.${best ? ` ${WORDS[l].record}.` : ''}`;

export function speak(text: string, l: Lang, volume: number): void {
  const synth = typeof speechSynthesis === 'undefined' ? null : speechSynthesis;
  if (!synth || volume <= 0) return;
  // Without a voice of that language the system would read Turkish with an English voice: better say nothing.
  const voices = synth.getVoices();
  const voice = voices.find((v) => v.lang.toLowerCase().startsWith(l) && v.localService) ?? voices.find((v) => v.lang.toLowerCase().startsWith(l));
  if (voices.length && !voice) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = l === 'en' ? 'en-US' : localeOf(l);
  if (voice) u.voice = voice;
  u.rate = 1.12;
  u.volume = Math.min(1, volume);
  synth.cancel();
  synth.speak(u);
}
export function hush(): void { if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel(); }
