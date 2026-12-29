import { describe, expect, it } from 'vitest';
import { browserOf, causeOf, osOf, webglHelp } from '../src/ui/lib/webgl-help';

const UA = {
  linuxChrome: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36',
  winEdge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0',
  winFirefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0',
  macSafari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1',
};
const OFF = 'Could not create a WebGL context, VENDOR = 0xffff, DEVICE = 0xffff, GL_VENDOR = Disabled, GL_RENDERER = Disabled, Sandboxed = yes, Optimus = no, AMD switchable = no, Reset notification strategy = 0x0000, ErrorMessage = BindToCurrentSequence failed: .';
const BLOCKED = 'Web page caused context loss and was blocked';
const en = (s: ReturnType<typeof webglHelp>) => s.map((x) => x.text.en).join('\n');

describe('help when the browser gives no WebGL', () => {
  it('tells systems, browsers and causes apart', () => {
    expect([osOf(UA.linuxChrome), browserOf(UA.linuxChrome)]).toEqual(['linux', 'chrome']);
    expect([osOf(UA.winEdge), browserOf(UA.winEdge)]).toEqual(['windows', 'edge']);
    expect([osOf(UA.winFirefox), browserOf(UA.winFirefox)]).toEqual(['windows', 'firefox']);
    expect([osOf(UA.macSafari), browserOf(UA.macSafari)]).toEqual(['mac', 'safari']);
    expect(osOf(UA.macSafari, 5)).toBe('ios');
    expect(osOf(UA.iphone)).toBe('ios');
    expect(causeOf(OFF)).toBe('gpu-off');
    expect(causeOf(BLOCKED)).toBe('blocked');
    expect(causeOf('')).toBe('unknown');
  });
  it('Chrome on Linux with the graphics process off: cache command, flags, Ozone, Firefox', () => {
    const s = webglHelp({ ua: UA.linuxChrome, detail: OFF });
    const codes = s.map((x) => x.code).filter(Boolean);
    expect(codes[0]).toMatch(/^cd ~\/\.config && rm -rf .*"google-chrome\/GrShaderCache".*"chromium\/Default\/GPUCache"/);
    expect(codes).toContain('chrome://gpu');
    expect(codes).toContain('chrome://flags/#ignore-gpu-blocklist');
    expect(codes).toContain('chrome://flags/#ozone-platform-hint');
    expect(en(s)).toMatch(/Mesa/);
    expect(en(s)).toMatch(/Firefox/);
    // Only the cache folders, never a whole profile.
    expect(codes[0]).not.toMatch(/rm -rf "?[^" ]*google-chrome"?( |$)/);
  });
  it('Edge on Windows after a crash: restart, safe mode, driver; no cache steps', () => {
    const s = webglHelp({ ua: UA.winEdge, detail: BLOCKED });
    expect(en(s)).toMatch(/safe mode/);
    expect(en(s)).toMatch(/NVIDIA, AMD or Intel/);
    expect(s.some((x) => x.code)).toBe(false);
  });
  it('Edge on Windows with the graphics process off: Explorer folder and edge:// pages', () => {
    const codes = webglHelp({ ua: UA.winEdge, detail: OFF }).map((x) => x.code).filter(Boolean);
    expect(codes[0]).toBe('%LOCALAPPDATA%\\Microsoft\\Edge\\User Data');
    expect(codes).toContain('edge://gpu');
  });
  it('Firefox, Safari and iPhone get their own steps', () => {
    expect(webglHelp({ ua: UA.winFirefox, detail: '' }).map((x) => x.code)).toContain('about:config');
    expect(en(webglHelp({ ua: UA.macSafari, detail: '' }))).toMatch(/macOS/);
    expect(en(webglHelp({ ua: UA.iphone, detail: '' }))).toMatch(/iOS/);
  });
  it('every step has both languages', () => {
    for (const ua of Object.values(UA)) for (const d of [OFF, BLOCKED, '']) for (const s of webglHelp({ ua, detail: d })) { expect(s.text.en.length).toBeGreaterThan(10); expect(s.text.tr.length).toBeGreaterThan(10); }
  });
});
