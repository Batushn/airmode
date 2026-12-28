// First guess of the graphics preset from what the browser tells about the machine. The engine lowers the resolution by itself when it was too optimistic.
import { device } from '../../core/device';
import type { QualityLevel } from '../../core/types';

export interface GpuGuess { quality: QualityLevel; /** Readable name of the graphics chip, if the browser gives it away */ name: string | null; webgl2: boolean; software: boolean }

const clean = (s: string) => {
  const m = /ANGLE \((?:[^,]+), (.+?)(?:,|\)$)/.exec(s);
  return (m?.[1] ?? s).replace(/\(R\)|\(TM\)|Direct3D.*|OpenGL.*|Vulkan [\d.]+|\((0x)?[0-9A-F]{4,}\)|vs_\d.*|\/PCIe\/SSE2/gi, '').replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(\w+) \1\b/i, '$1');
};
/** Readable name of the chip behind a context, null when the browser hides it. */
export function gpuOf(gl: WebGLRenderingContext | WebGL2RenderingContext): string | null {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const raw = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
  return info && !/^(webkit webgl|mozilla)$/i.test(raw) ? clean(raw).slice(0, 60) : null;
}
/** The browser draws on the processor: no driver, graphics acceleration switched off or blocked. "Generic Renderer" is a real chip behind a hidden name. */
export const isSoftwareGpu = (name: string | null): boolean => !!name && /SwiftShader|llvmpipe|Basic Render|Software/i.test(name);
export function rateGpu(name: string, cores: number, mobile: boolean): QualityLevel {
  const n = name.toLowerCase();
  const num = (re: RegExp) => Number(re.exec(n)?.[1] ?? 0);
  if (/swiftshader|llvmpipe|software|basic render/.test(n)) return 'low';
  if (mobile) { const adreno = num(/adreno\D*(\d{3})/); return adreno >= 730 || /apple gpu|immortalis|xclipse 9[2-9]/.test(n) ? 'medium' : 'low'; }
  const rtx = num(/rtx\s*(?:a|pro )?(\d{4})/), gtx = num(/gtx\s*(\d{3,4})/), rx = num(/\brx\s*(\d{3,4})/), arc = num(/\barc\b.*?\b[ab](\d{3})/);
  // The names of laptop chips promise more than their power limit allows.
  const strong = !/laptop|mobile|max-q/.test(n);
  if (rtx) return strong && (rtx >= 4070 && rtx % 100 >= 70 || rtx >= 3080 && rtx % 100 >= 80) ? 'ultra' : strong || rtx % 100 >= 60 ? 'high' : 'medium';
  if (gtx) return gtx >= 1070 && gtx !== 1630 && gtx !== 1650 ? 'high' : gtx >= 950 ? 'medium' : 'low';
  if (rx) return strong && (rx >= 6000 && rx % 1000 >= 800 || rx >= 9000 && rx % 100 >= 70) ? 'ultra' : rx >= 9000 || rx >= 5600 && rx % 1000 >= 600 ? 'high' : 'medium';
  if (/rx vega/.test(n)) return 'high';
  if (/\barc\b/.test(n)) return arc >= 570 ? 'high' : 'medium';
  if (/apple m\d+ (pro|max|ultra)|apple m[3-9]/.test(n)) return 'high';
  if (/apple/.test(n)) return 'medium';
  if (/radeon (6[8-9]0m|7[4-9]0m|8[0-9]0m)|iris|780m|890m|xe/.test(n)) return 'medium';
  if (/intel|uhd|\bmx\s*\d|geforce gt \d|hd graphics|vega|radeon\s*(tm)?\s*graphics|mali|adreno|powervr/.test(n)) return 'low';
  // A name nobody knows is more often a small chip or a hidden name than a big card, and a first flight that stutters is worse than one that could look better.
  return cores >= 6 ? 'medium' : 'low';
}
export function guessGpu(): GpuGuess {
  const c = document.createElement('canvas'), gl = c.getContext('webgl2');
  if (!gl) return { quality: 'low', name: null, webgl2: false, software: true };
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const raw = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  const mobile = device.mobile;
  const name = clean(raw), known = !!info && !/^(webkit webgl|mozilla)$/i.test(raw);
  return { quality: rateGpu(name, navigator.hardwareConcurrency || 4, mobile), name: known ? name : null, webgl2: true, software: /swiftshader|llvmpipe|basic render/i.test(raw) };
}
