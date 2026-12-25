// Glyph shapes of the on-screen display. Letters exist as 5x7 pixels (scaled up with rounded diagonals) and as strokes for the HD font;
// symbols are drawn once in a 24 x 36 box on even coordinates, which land exactly on the pixels of the 12 x 18 analog cell.

/** 5 bits per row, 7 rows, most significant bit on the left. Letters with an accent have 8: the free line above or below the others. */
export const PIXELS: Record<string, string> = {
  A: '0E11111F111111', B: '1E11111E11111E', C: '0E11101010110E', D: '1E11111111111E', E: '1F10101E10101F', F: '1F10101E101010', G: '0E11101711110F', H: '1111111F111111', I: '0E04040404040E',
  J: '0702020202120C', K: '11121418141211', L: '1010101010101F', M: '111B1515111111', N: '11111915131111', O: '0E11111111110E', P: '1E11111E101010', Q: '0E11111115120D', R: '1E11111E141211',
  S: '0F10100E01011E', T: '1F040404040404', U: '1111111111110E', V: '11111111110A04', W: '11111115151B11', X: '11110A040A1111', Y: '11110A04040404', Z: '1F01020408101F',
  0: '0E11111111110E', 1: '040C040404040E', 2: '0E11010204081F', 3: '0E11010601110E', 4: '02060A121F0202', 5: '1F101E0101110E', 6: '0608101E11110E', 7: '1F010204080808', 8: '0E11110E11110E', 9: '0E11110F01020C',
  '.': '00000000000C0C', ',': '000000000C0408', ':': '000C0C00000C0C', '-': '0000000E000000', '+': '0004041F040400', '/': '00010204081000', '%': '18190204081303', '!': '04040404040004', '?': '0E110102040004',
  '(': '02040808080402', ')': '08040202020408', '<': '02040810080402', '>': '08040201020408', '*': '0004150E150400', '#': '0A0A1F0A1F0A0A', '=': '00001F001F0000', _: '0000000000001F', "'": '0C040800000000', '&': '0C12140815120D', '°': '0C12120C000000',
  Ç: '0E11101010110E04', Ğ: '0E000F101311110F', İ: '04000E040404040E', Ö: '0A000E111111110E', Ş: '0F10100E01011E04', Ü: '0A0011111111110E', Ä: '0A000E11111F1111', É: '02041F101E10101F', Ñ: '0E00111915131111',
};

/** Letters of units, 5 rows. Small ones are 3 wide (one digit per row), those that need it 5 wide (two digits per row). */
export const MICRO: Record<string, string> = {
  K: '55655', M: '111B151111', H: '55755', P: '75744', F: '74644', T: '72222', A: '25755', C: '34443', '/': '11244', D: '65556', B: '65656', '°': '25200', X: '55255', 1: '26227', 0: '75557',
};
/** Units of one letter: 5x5, drawn at twice the size. */
export const MINI: Record<string, string> = { V: '11110A0A04', A: '0E111F1111', W: '1111151B11', G: '0F1013110F', M: '111B151111', '%': '1102040811' };

/** Strokes on a 4 x 6 grid: polylines, `r` rounds their corners. */
export interface Stroke { r: 0 | 1; p: number[] }
const S = (...p: number[]): Stroke => ({ r: 0, p });
const R = (...p: number[]): Stroke => ({ r: 1, p });
export const STROKES: Record<string, Stroke[]> = {
  A: [R(0, 6, 0, 0, 4, 0, 4, 6), S(0, 3.5, 4, 3.5)], B: [R(0, 0, 3.7, 0, 3.7, 2.9, 0, 2.9), R(0, 2.9, 4, 2.9, 4, 6, 0, 6), S(0, 0, 0, 6)], C: [R(4, 1.5, 4, 0, 0, 0, 0, 6, 4, 6, 4, 4.5)],
  D: [R(0, 0, 4, 0, 4, 6, 0, 6), S(0, 0, 0, 6)], E: [S(4, 0, 0, 0, 0, 6, 4, 6), S(0, 3, 3.3, 3)], F: [S(4, 0, 0, 0, 0, 6), S(0, 3, 3.3, 3)], G: [R(4, 1.4, 4, 0, 0, 0, 0, 6, 4, 6, 4, 3.2, 2.3, 3.2)],
  H: [S(0, 0, 0, 6), S(4, 0, 4, 6), S(0, 3, 4, 3)], I: [S(2, 0, 2, 6), S(0.8, 0, 3.2, 0), S(0.8, 6, 3.2, 6)], J: [R(4, 0, 4, 6, 0, 6, 0, 4.4)], K: [S(0, 0, 0, 6), S(4, 0, 0.2, 3.4), S(1.5, 2.4, 4, 6)],
  L: [S(0, 0, 0, 6, 4, 6)], M: [S(0, 6, 0, 0, 2, 2.8, 4, 0, 4, 6)], N: [S(0, 6, 0, 0, 4, 6, 4, 0)], O: [R(2, 0, 4, 0, 4, 6, 0, 6, 0, 0, 2, 0)], P: [R(0, 0, 4, 0, 4, 3.4, 0, 3.4), S(0, 0, 0, 6)],
  Q: [R(2, 0, 4, 0, 4, 6, 0, 6, 0, 0, 2, 0), S(2.5, 4.3, 4.3, 6.5)], R: [R(0, 0, 4, 0, 4, 3.3, 0, 3.3), S(0, 0, 0, 6), S(2, 3.3, 4, 6)], S: [R(4, 1.2, 4, 0, 0, 0, 0, 3, 4, 3, 4, 6, 0, 6, 0, 4.8)],
  T: [S(0, 0, 4, 0), S(2, 0, 2, 6)], U: [R(0, 0, 0, 6, 4, 6, 4, 0)], V: [S(0, 0, 2, 6, 4, 0)], W: [S(0, 0, 0.9, 6, 2, 2, 3.1, 6, 4, 0)], X: [S(0, 0, 4, 6), S(4, 0, 0, 6)], Y: [S(0, 0, 2, 3, 4, 0), S(2, 3, 2, 6)], Z: [S(0, 0, 4, 0, 0, 6, 4, 6)],
  0: [R(2, 0, 4, 0, 4, 6, 0, 6, 0, 0, 2, 0)], 1: [S(0.7, 1.3, 2.3, 0, 2.3, 6)], 2: [R(0, 1.3, 0, 0, 4, 0, 4, 3, 0, 3, 0, 6), S(0, 6, 4, 6)], 3: [R(0, 0, 4, 0, 4, 6, 0, 6), S(1, 3, 4, 3)], 4: [S(0.6, 0, 0, 3.8, 4, 3.8), S(3.1, 2, 3.1, 6)],
  5: [S(3.8, 0, 0.2, 0, 0.2, 2.6), R(0.2, 2.6, 4, 2.6, 4, 6, 0, 6, 0, 4.9)], 6: [R(3.8, 0, 0, 0, 0, 6, 4, 6, 4, 2.7, 0, 2.7)], 7: [S(0, 0, 4, 0, 1.6, 6)], 8: [R(2, 0, 3.7, 0, 3.7, 2.8, 0.3, 2.8, 0.3, 0, 2, 0), R(2, 2.8, 4, 2.8, 4, 6, 0, 6, 0, 2.8, 2, 2.8)], 9: [R(4, 3.3, 0, 3.3, 0, 0, 4, 0, 4, 6, 0.2, 6)],
  '.': [S(2, 5.8, 2, 6)], ',': [S(2.1, 5.6, 1.5, 6.9)], ':': [S(2, 1.7, 2, 1.9), S(2, 4.5, 2, 4.7)], '-': [S(0.7, 3, 3.3, 3)], '+': [S(0.3, 3, 3.7, 3), S(2, 1.3, 2, 4.7)], '/': [S(3.7, 0, 0.3, 6)], '%': [S(4, 0, 0, 6), S(0.5, 0.5, 0.5, 0.9), S(3.5, 5.1, 3.5, 5.5)],
  '!': [S(2, 0, 2, 3.9), S(2, 5.8, 2, 6)], '?': [R(0, 1.3, 0, 0, 4, 0, 4, 3, 2, 3, 2, 4.2), S(2, 5.8, 2, 6)], '(': [R(2.8, 0, 1.5, 0, 1.5, 6, 2.8, 6)], ')': [R(1.2, 0, 2.5, 0, 2.5, 6, 1.2, 6)], '<': [S(3.4, 0.8, 0.8, 3, 3.4, 5.2)], '>': [S(0.6, 0.8, 3.2, 3, 0.6, 5.2)],
  '*': [S(0.4, 3, 3.6, 3), S(1.2, 1.6, 2.8, 4.4), S(2.8, 1.6, 1.2, 4.4)], '#': [S(1.2, 0.8, 1.2, 5.2), S(2.8, 0.8, 2.8, 5.2), S(0, 2.1, 4, 2.1), S(0, 3.9, 4, 3.9)], '=': [S(0.5, 2.1, 3.5, 2.1), S(0.5, 3.9, 3.5, 3.9)], _: [S(0, 6, 4, 6)], "'": [S(2, 0, 2, 1.2)],
  '&': [R(4, 6, 0.6, 1.8, 0.6, 0, 2.8, 0, 2.8, 1.8, 0, 3.4, 0, 6, 2.6, 6, 4, 3.8)], '°': [R(2, 0, 3, 0, 3, 1.8, 1, 1.8, 1, 0, 2, 0)],
};
// Letters with an accent keep the full height: the cell has free space above and below.
const TWO_DOTS = [S(0.9, -1.6, 0.9, -1.5), S(3.1, -1.6, 3.1, -1.5)], CEDILLA = S(2, 6.4, 2, 7.5);
Object.assign(STROKES, {
  Ç: [...STROKES.C, CEDILLA], Ş: [...STROKES.S, CEDILLA], İ: [...STROKES.I, S(2, -1.6, 2, -1.5)], Ğ: [...STROKES.G, R(0.9, -1.9, 0.9, -1.2, 3.1, -1.2, 3.1, -1.9)],
  Ö: [...STROKES.O, ...TWO_DOTS], Ü: [...STROKES.U, ...TWO_DOTS], Ä: [...STROKES.A, ...TWO_DOTS], É: [...STROKES.E, S(1.6, -1.1, 2.8, -1.9)], Ñ: [...STROKES.N, S(0.9, -1.5, 3.1, -1.5)],
});

/** Units: one or two rows of small letters. */
export const UNITS: Record<string, string[]> = { u_v: ['V'], u_a: ['A'], u_w: ['W'], u_g: ['G'], u_m: ['M'], u_pct: ['%'], u_mah: ['MA', 'H'], u_kmh: ['KM', '/H'], u_mph: ['MP', 'H'], u_ft: ['FT'], u_c: ['°C'], u_f: ['°F'], u_dbm: ['DB', 'M'], u_x100: ['X1', '00'] };

type G = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
/** Symbols in a 24 x 36 box. Everything white: fill or stroke with the current colour, line width 4 is two analog pixels. */
export const SYMBOLS: Record<string, (g: G) => void> = {
  s_rssi: (g) => { g.fillRect(10, 8, 4, 24); line(g, 3.6, [3, 7, 12, 19, 21, 7]); },
  s_lq: (g) => { g.fillRect(2, 24, 4, 8); g.fillRect(10, 16, 4, 16); g.fillRect(18, 8, 4, 24); },
  s_thr: (g) => { g.lineWidth = 4; g.beginPath(); g.arc(12, 23, 9.6, Math.PI * 0.9, Math.PI * 2.1); g.stroke(); line(g, 3.6, [12, 25, 16, 16]); },
  s_clock: (g) => { g.lineWidth = 3.4; g.beginPath(); g.arc(12, 20, 9.3, 0, Math.PI * 2); g.stroke(); line(g, 3.4, [12, 14, 12, 21, 16, 21]); g.fillRect(10, 5, 4, 4); },
  s_alt: (g) => { line(g, 4, [12, 10, 12, 25]); line(g, 4, [5, 16, 12, 9, 19, 16]); g.fillRect(3, 28, 18, 4); },
  s_temp: (g) => { g.fillRect(10, 6, 4, 18); g.beginPath(); g.arc(12, 27, 5, 0, Math.PI * 2); g.fill(); g.fillRect(17, 8, 4, 2); g.fillRect(17, 13, 4, 2); g.fillRect(17, 18, 4, 2); },
  s_home: (g) => { poly(g, [12, 7, 23, 18, 1, 18]); g.fillRect(4, 18, 16, 13); g.globalCompositeOperation = 'destination-out'; g.fillRect(10, 22, 4, 9); g.globalCompositeOperation = 'source-over'; },
  s_warn: (g) => { line(g, 3.6, [12, 7, 22, 29, 2, 29, 12, 7]); g.fillRect(10, 14, 4, 8); g.fillRect(10, 24, 4, 3); },
  s_x0: (g) => { g.fillRect(2, 16, 18, 4); g.fillRect(16, 17, 4, 7); },
  s_x1: (g) => { g.beginPath(); g.arc(12, 18, 4.1, 0, Math.PI * 2); g.fill(); },
  s_x2: (g) => { g.fillRect(4, 16, 18, 4); g.fillRect(4, 17, 4, 7); },
};
for (let i = 0; i <= 6; i++) SYMBOLS[`s_bat${i}`] = (g) => { g.lineWidth = 4; g.strokeRect(6, 10, 12, 20); g.fillRect(9, 4, 6, 4); const h = Math.round((i / 6) * 8) * 2; if (h) g.fillRect(7, 28 - h, 10, h + 1); };
for (let i = 0; i < 16; i++) SYMBOLS[`s_arrow${i}`] = (g) => { g.save(); g.translate(12, 18); g.rotate((i / 16) * Math.PI * 2); poly(g, [0, -12, 9.5, 10, 0, 4.5, -9.5, 10]); g.restore(); };

function line(g: G, w: number, p: number[]): void { g.lineWidth = w; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); }
function poly(g: G, p: number[]): void { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); }
