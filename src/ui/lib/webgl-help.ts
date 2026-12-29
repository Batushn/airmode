// Steps for a pilot whose browser gives the game no graphics context, chosen by system, browser and the message of the browser.
//
// The message tells the cases apart:
// - `GL_VENDOR = Disabled`, `BindToCurrentSequence failed`: the graphics process of Chrome did not start at all, so no page gets WebGL.
//   On Linux this mostly follows a Mesa or driver update, when the old shader cache of the browser no longer fits.
// - `context loss and was blocked`: the driver crashed on this page and the browser keeps it away until the browser starts again.
// Pure, so that tests can ask about any machine.
import { L } from '../../core/i18n';
import type { L10n } from '../../core/types';

export interface HelpStep { text: L10n; /** To paste into a terminal or the address bar */ code?: string }
export type HelpOs = 'windows' | 'mac' | 'linux' | 'chromeos' | 'ios' | 'android' | 'other';
export type HelpBrowser = 'chrome' | 'edge' | 'opera' | 'firefox' | 'safari' | 'other';
export type HelpCause = 'gpu-off' | 'blocked' | 'unknown';

export function osOf(ua: string, touchPoints = 0): HelpOs {
  if (/iPhone|iPad|iPod/.test(ua) || /Macintosh/.test(ua) && touchPoints > 1) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  if (/CrOS/.test(ua)) return 'chromeos';
  if (/Windows/.test(ua)) return 'windows';
  if (/Macintosh|Mac OS X/.test(ua)) return 'mac';
  if (/Linux|X11/.test(ua)) return 'linux';
  return 'other';
}
export function browserOf(ua: string): HelpBrowser {
  if (/Edg(e|A|iOS)?\//.test(ua)) return 'edge';
  if (/OPR\/|Opera/.test(ua)) return 'opera';
  if (/Firefox\/|FxiOS/.test(ua)) return 'firefox';
  if (/Chrome\/|CriOS|Chromium/.test(ua)) return 'chrome';
  if (/Safari\//.test(ua)) return 'safari';
  return 'other';
}
export function causeOf(detail: string): HelpCause {
  if (/GL_VENDOR = Disabled|GL_RENDERER = Disabled|BindToCurrentSequence|GPU process|VENDOR = 0xffff/i.test(detail)) return 'gpu-off';
  if (/context loss and was blocked|was blocked|blocklist/i.test(detail)) return 'blocked';
  return 'unknown';
}

const SCHEME: Partial<Record<HelpBrowser, string>> = { chrome: 'chrome', edge: 'edge', opera: 'opera' };
const ACCEL: Partial<Record<HelpBrowser, L10n>> = {
  chrome: L('Settings, System: "Use graphics acceleration when available" must be on. Start the browser again after a change.', 'Ayarlar, Sistem: "Kullanılabilir olduğunda grafik hızlandırmayı kullan" açık olmalı. Değiştirirsen tarayıcıyı yeniden başlat.'),
  edge: L('Settings, System and performance: "Use graphics acceleration when available" must be on. Start Edge again after a change.', 'Ayarlar, Sistem ve performans: "Kullanılabilir olduğunda grafik hızlandırmayı kullan" açık olmalı. Değiştirirsen Edge\'i yeniden başlat.'),
  opera: L('Settings, Browser, System: "Use graphics acceleration when available" must be on. Start Opera again after a change.', 'Ayarlar, Tarayıcı, Sistem: "Kullanılabilir olduğunda grafik hızlandırmayı kullan" açık olmalı. Değiştirirsen Opera\'yı yeniden başlat.'),
};

/** Where Chromium browsers keep the compiled shaders; deleting them keeps passwords, history and tabs. */
function cacheCommand(os: HelpOs, browser: HelpBrowser): string | null {
  const dirs = 'GrShaderCache ShaderCache GraphiteDawnCache Default/GPUCache';
  if (os === 'linux') {
    const roots = browser === 'edge' ? ['microsoft-edge'] : browser === 'opera' ? ['opera'] : ['google-chrome', 'chromium', 'BraveSoftware/Brave-Browser', 'vivaldi'];
    return `cd ~/.config && rm -rf ${roots.flatMap((r) => dirs.split(' ').map((d) => `"${r}/${d}"`)).join(' ')}`;
  }
  if (os === 'mac') {
    const root = browser === 'edge' ? 'Microsoft Edge' : browser === 'opera' ? 'com.operasoftware.Opera' : 'Google/Chrome';
    return `cd ~/Library/Application\\ Support && rm -rf ${dirs.split(' ').map((d) => `"${root}/${d}"`).join(' ')}`;
  }
  if (os === 'windows') return browser === 'edge' ? '%LOCALAPPDATA%\\Microsoft\\Edge\\User Data' : browser === 'opera' ? '%APPDATA%\\Opera Software\\Opera Stable' : '%LOCALAPPDATA%\\Google\\Chrome\\User Data';
  return null;
}

const restart = L('Close the browser completely, every window and also in the background, and open it again. A browser that blocked the graphics card after a crash only forgets that when it starts anew.', 'Tarayıcıyı tamamen kapat, bütün pencereleri ve arka planda çalışanı da, sonra yeniden aç. Bir çökmeden sonra ekran kartını engelleyen tarayıcı bunu ancak baştan açılınca unutur.');
const driverUpdate: Record<HelpOs, L10n> = {
  windows: L('Update the graphics driver from the site of NVIDIA, AMD or Intel, not only through Windows Update.', 'Ekran kartı sürücüsünü NVIDIA, AMD ya da Intel\'in sitesinden güncelle, yalnızca Windows Update yetmeyebilir.'),
  linux: L('Update the system, Mesa or the NVIDIA driver above all, and restart the computer.', 'Sistemi güncelle, özellikle Mesa\'yı ya da NVIDIA sürücüsünü, sonra bilgisayarı yeniden başlat.'),
  mac: L('Update macOS: the graphics drivers of a Mac come with it.', 'macOS\'u güncelle: Mac\'in ekran kartı sürücüleri onunla gelir.'),
  chromeos: L('Update ChromeOS in Settings, About ChromeOS.', 'ChromeOS\'u Ayarlar, ChromeOS hakkında bölümünden güncelle.'),
  ios: L('Update iOS in Settings, General, Software Update.', 'iOS\'u Ayarlar, Genel, Yazılım Güncelleme\'den güncelle.'),
  android: L('Update the browser and "Android System WebView" in the Play Store.', 'Play Store\'dan tarayıcıyı ve "Android System WebView"ı güncelle.'),
  other: L('Update the graphics driver.', 'Ekran kartı sürücüsünü güncelle.'),
};

export function webglHelp(o: { ua: string; detail: string; touchPoints?: number }): HelpStep[] {
  const os = osOf(o.ua, o.touchPoints), browser = browserOf(o.ua), cause = causeOf(o.detail);
  const steps: HelpStep[] = [{ text: restart }];

  if (os === 'ios') {
    steps.push({ text: L('Close the other Safari tabs, or restart the phone: iOS takes the graphics away from pages when memory runs short.', 'Diğer Safari sekmelerini kapat ya da telefonu yeniden başlat: iOS bellek azalınca sayfalardan grafik erişimini alır.') });
    steps.push({ text: driverUpdate.ios });
    return steps;
  }
  if (browser === 'firefox') {
    steps.push({ text: L('Settings, General, Performance: turn off "Use recommended performance settings", then turn on "Use hardware acceleration when available". Start Firefox again.', 'Ayarlar, Genel, Performans: "Önerilen performans ayarlarını kullan"ı kapat, sonra "Kullanılabilir olduğunda donanım ivmelendirmesini kullan"ı aç. Firefox\'u yeniden başlat.') });
    steps.push({ text: L('Type this in the address bar, accept the warning and check that webgl.disabled is false:', 'Adres çubuğuna bunu yaz, uyarıyı kabul et ve webgl.disabled değerinin false olduğuna bak:'), code: 'about:config' });
    steps.push({ text: L('If it still fails, set webgl.force-enabled to true there and start Firefox again.', 'Hâlâ olmazsa orada webgl.force-enabled değerini true yap ve Firefox\'u yeniden başlat.') });
    steps.push({ text: driverUpdate[os] });
    steps.push({ text: L('Or try Chrome or Edge.', 'Ya da Chrome veya Edge ile dene.') });
    return steps;
  }
  if (browser === 'safari') {
    steps.push({ text: driverUpdate[os] });
    steps.push({ text: L('Or try Chrome or Firefox.', 'Ya da Chrome veya Firefox ile dene.') });
    return steps;
  }

  // Chrome, Edge, Opera, Brave and the other browsers built on Chromium.
  const scheme = SCHEME[browser] ?? 'chrome';
  if (cause === 'blocked') {
    steps.push({ text: L('Then press "Open in safe mode" below: it starts with the lowest graphics.', 'Sonra aşağıdaki "Güvenli modda aç" düğmesine bas: oyun en düşük grafiklerle başlar.') });
    steps.push({ text: L('Close other programs that use the graphics card, games and video editors above all.', 'Ekran kartını kullanan diğer programları kapat, özellikle oyunları ve video düzenleyicileri.') });
    steps.push({ text: driverUpdate[os] });
    return steps;
  }
  steps.push({ text: ACCEL[browser] ?? ACCEL.chrome! });
  const cache = cause === 'gpu-off' || os === 'linux' ? cacheCommand(os, browser) : null;
  if (cache && os === 'windows') steps.push({ text: L('Close the browser, paste this into the address bar of the File Explorer and delete the folders ShaderCache and GrShaderCache there, and GPUCache inside Default. Passwords, history and tabs stay. After a driver update the old shader cache can keep the graphics card off.', 'Tarayıcıyı kapat, bunu Dosya Gezgini\'nin adres çubuğuna yapıştır ve oradaki ShaderCache ile GrShaderCache klasörlerini, Default\'un içindeki GPUCache\'i sil. Şifreler, geçmiş ve sekmeler kalır. Bir sürücü güncellemesinden sonra eski shader önbelleği ekran kartını kapalı tutabilir.'), code: cache });
  else if (cache) steps.push({ text: L('Close the browser and run this in a terminal. It deletes only the shader cache, passwords, history and tabs stay. After a driver update the old cache can keep the graphics card off.', 'Tarayıcıyı kapat ve bunu terminalde çalıştır. Yalnızca shader önbelleğini siler, şifreler, geçmiş ve sekmeler kalır. Bir sürücü güncellemesinden sonra eski önbellek ekran kartını kapalı tutabilir.'), code: cache });
  steps.push({ text: L('Open this page in the address bar. If WebGL is not "Hardware accelerated" there, the next step helps:', 'Adres çubuğunda bu sayfayı aç. Orada WebGL "Hardware accelerated" değilse sonraki adım yardımcı olur:'), code: `${scheme}://gpu` });
  steps.push({ text: L('Open this page, set "Override software rendering list" to Enabled and start the browser again:', 'Bu sayfayı aç, "Override software rendering list" ayarını Enabled yap ve tarayıcıyı yeniden başlat:'), code: `${scheme}://flags/#ignore-gpu-blocklist` });
  if (os === 'linux') steps.push({ text: L('Still nothing: on the same page set "Preferred Ozone platform" to X11, or to Wayland if it was X11, and start again.', 'Hâlâ olmuyorsa: aynı sayfada "Preferred Ozone platform" ayarını X11 yap, X11 ise Wayland yap, ve yeniden başlat.'), code: `${scheme}://flags/#ozone-platform-hint` });
  steps.push({ text: driverUpdate[os] });
  steps.push({ text: os === 'linux' ? L('Or try Firefox, which on Linux often gets the graphics card when Chrome does not.', 'Ya da Firefox ile dene: Linux\'ta Chrome ekran kartına erişemediğinde Firefox çoğu zaman erişir.') : L('Or try another browser, Firefox for example.', 'Ya da başka bir tarayıcıyla dene, örneğin Firefox.') });
  return steps;
}
