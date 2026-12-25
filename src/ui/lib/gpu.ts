// First guess of the graphics preset from what the browser tells about the machine. The engine lowers the resolution by itself when it was too optimistic.
import type { QualityLevel } from '../../core/types';

export interface GpuGuess { quality: QualityLevel; /** Readable name of the graphics chip, if the browser gives it away */ name: string | null; webgl2: boolean; software: boolean }

const clean = (s: string) => {
  const m = /ANGLE \((?:[^,]+), (.+?)(?:,|\)$)/.exec(s);
  return (m?.[1] ?? s).replace(/\(R\)|\(TM\)|Direct3D.*|OpenGL.*|Vulkan [\d.]+|\((0x)?[0-9A-F]{4,}\)|vs_\d.*|\/PCIe\/SSE2/gi, '').replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(\w+) \1\b/i, '$1');
};
export function rateGpu(name: string, cores: number, mobile: boolean): QualityLevel {
  const n = name.toLowerCase();
  const num = (re: RegExp) => Number(re.exec(n)?.[1] ?? 0);
  if (/swiftshader|llvmpipe|software|basic render/.test(n)) return 'low';
  if (mobile) { const adreno = num(/adreno\D*(\d{3})/); return adreno >= 730 || /apple gpu|immortalis|xclipse 9[2-9]/.test(n) ? 'medium' : 'low'; }
  const rtx = num(/rtx\s*(?:a|pro )?(\d{4})/), gtx = num(/gtx\s*(\d{3,4})/), rx = num(/\brx\s*(\d{3,4})/), arc = /\barc\b/.test(n);
  if (rtx) return rtx % 100 >= 70 || rtx >= 4060 ? 'ultra' : 'high';
  if (gtx) return gtx >= 1070 ? 'high' : gtx >= 950 ? 'medium' : 'low';
  if (rx) return rx >= 6000 && rx % 1000 >= 700 || rx >= 9000 ? 'ultra' : rx >= 5600 ? 'high' : 'medium';
  if (arc) return 'high';
  if (/apple m\d+ (pro|max|ultra)|apple m[3-9]/.test(n)) return 'high';
  if (/apple/.test(n)) return 'medium';
  if (/radeon (6[8-9]0m|7[4-9]0m|8[0-9]0m)|iris|780m|890m|xe/.test(n)) return 'medium';
  if (/intel|uhd|hd graphics|vega|radeon\s*(tm)?\s*graphics|mali|adreno|powervr/.test(n)) return 'low';
  return cores >= 8 ? 'high' : 'medium';
}
export function guessGpu(): GpuGuess {
  const c = document.createElement('canvas'), gl = c.getContext('webgl2');
  if (!gl) return { quality: 'low', name: null, webgl2: false, software: true };
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const raw = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  const mobile = matchMedia('(pointer: coarse) and (hover: none)').matches;
  const name = clean(raw), known = !!info && !/^(webkit webgl|mozilla)$/i.test(raw);
  return { quality: rateGpu(name, navigator.hardwareConcurrency || 4, mobile), name: known ? name : null, webgl2: true, software: /swiftshader|llvmpipe|basic render/i.test(raw) };
}
