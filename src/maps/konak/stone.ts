// Masonry of the square, drawn by the shader from the position inside the prefab: cut stone, marble, the mosque's courses of stone and brick, the
// paving. Joints stay sharp at 20 cm and fade to their mean colour far away. The vertex colour is the colour of the stone.
import * as THREE from 'three';
import type { PrefabContext } from '../../core/types';
import { tiltGlsl } from '../../world/prefabs/indoor/lib/cloth';
import type { Build, Surf } from '../../world/prefabs/urban/lib/build';
import { SMUDGE_PARS, SMUDGE_VERT, SMUDGE_VERT_PARS, smudgeTexture } from '../../world/prefabs/urban/lib/palette';
import { PITS } from './plan';

export type Masonry = 'ashlar' | 'marble' | 'courses' | 'pavers' | 'slabs' | 'plaza' | 'aged' | 'worn' | 'kerb';

/** Coordinates of a wall: along the face and up. */
const WALL = 'vec2 kh = normalize(vObjN.xz + vec2(1e-4, 0.0)), kq = abs(vObjN.y) > 0.8 ? vObjP.xz : vec2(vObjP.z * kh.x - vObjP.x * kh.y, vObjP.y);';
/** Running bond of w x h: id of the stone in kId, distance to its edge in kD, share of the pixel that is joint in kJ. */
const bond = (w: string, h: string, joint: string): string => /* glsl */ `
  vec2 kS = vec2(${w}, ${h}); float kRow = floor(kq.y / kS.y), kOff = kH(vec2(kRow, 3.7)).x; vec2 kp = vec2(kq.x + (0.5 * mod(kRow, 2.0) + 0.22 * kOff) * kS.x, kq.y), kId = floor(kp / kS), kE = kp - kId * kS, kD = min(kE, kS - kE), kPx = fwidth(kq) + 1e-6;
  vec2 kC = clamp((vec2(${joint}) - kD) / kPx + 0.5, 0.0, 1.0) * min(vec2(1.0), vec2(2.0 * ${joint}) / kPx); float kJ = max(kC.x, kC.y), kNear = 1.0 - smoothstep(0.15, 0.7, max(kPx.x / kS.x, kPx.y / kS.y)); vec3 kR = kH(kId + 11.0);`;
// The worn edge of a stone is 6 mm wide: it fades before it gets thinner than a pixel, otherwise it glitters in low sun
const TILT = 'vec2 kSl = -exp(-kD / 0.006) * sign(kE - 0.5 * kS) * 0.5 * clamp(1.6 - max(kPx.x, kPx.y) / 0.005, 0.0, 1.0) + (kR.xy - 0.5) * 0.05 + (vec2(smudge(5.1).r, smudge(4.3).r) - 0.5) * kRough; kSl *= kNear * (1.0 - kJ);';

const COLOR_MARBLE = /* glsl */ `${WALL} vec2 kS = vec2(1.0), kE = vec2(0.5), kD = vec2(0.5), kPx = vec2(0.0); float kJ = 0.0, kNear = 1.0, kRough = 0.12; vec3 kR = vec3(0.5);
    vec3 kv = smudge(0.23), kw = smudge(1.13); float kVein = pow(1.0 - abs(2.0 * fract(1.7 * kv.g + 0.55 * kw.g + dot(vObjP, vec3(0.31, 0.47, 0.23))) - 1.0), 9.0);
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.72, 0.74, 0.77), kVein * 0.7) * (0.92 + 0.12 * kw.g); diffuseColor.rgb *= mix(vec3(1.0), vec3(0.86, 0.79, 0.66), smoothstep(0.55, 0.8, kv.g));`;
/** Grey dust in patches of tens of metres and a few tiles laid again, for every paving of slabs. */
const WEATHER = /* glsl */ `vec2 kr = mat2(0.83, -0.55, 0.55, 0.83) * kq; float kB = texture2D(uSmudge, kr * 0.0067 + 0.31).g * 0.6 + texture2D(uSmudge, kq * 0.017 + 0.71).b * 0.4;
    diffuseColor.rgb *= mix(vec3(1.04, 1.02, 1.0), vec3(0.8, 0.79, 0.77), smoothstep(0.3, 0.78, kB));
    vec3 kN = kH(kId * 1.37 + 41.0); diffuseColor.rgb *= mix(1.0, mix(1.12, 0.84, kN.y), step(0.985, kN.x) * (1.0 - kJ));`;
/** The palms in rings of stone on the square, for the damp around them. */
const PIT_LIST = PITS.map(([x, z]) => `vec2(${x.toFixed(1)}, ${z.toFixed(1)})`).join(', ');
/**
 * The square as a hundred thousand feet and twenty winters leave it. On the slabs of pink and beige stone and the grey bands: broad grey dust in patches, single
 * tiles laid again or a patch after works, now and then a hole filled with cement; lighter, cleaner, a little polished stone where people walk (round the tower,
 * through the gaps of the lawns, to the doors of mansion, bazaar, mosque, park and quay); damp around the drains on the crossings of the bands, along the lawns,
 * the jets and the palm pits, with soil washed out of the beds; dark joints.
 */
const PLAZA = /* glsl */ `
    vec2 kg = abs(mod(kq + 5.2, 10.4) - 5.2), kgp = clamp((0.42 - kg) / kPx + 0.5, 0.0, 1.0); float kBand = max(kgp.x, kgp.y);
    vec3 kc = mix(vec3(1.02, 0.95, 0.87), vec3(0.95, 0.83, 0.76), kR.x); kc = mix(kc, vec3(0.86, 0.84, 0.8), step(0.8, kR.y)); kc = mix(kc, vec3(0.56, 0.59, 0.63), kBand * 0.85);
    vec3 kN = kH(kId * 1.37 + 41.0); float kNew = max(step(0.978, kN.x), step(0.972, kH(floor(kq / 2.6) + 71.0).x) * step(0.3, kN.z)) * (1.0 - kBand);
    kc = mix(kc, mix(vec3(1.1, 0.99, 0.9), vec3(0.9, 0.88, 0.85), step(0.55, kN.y)), kNew);
    kc = mix(kc, vec3(0.6, 0.6, 0.59), step(0.9975, kN.z) * (1.0 - kBand));
    float kWorn = smudge(0.031).g * 0.6 + smudge(0.12).g * 0.4;
    diffuseColor.rgb *= kc * (0.9 + 0.17 * kR.z) * mix(0.78 + 0.42 * kWorn, 1.02, kNew * 0.7) * (0.93 + 0.14 * smudge(1.9).r);
    vec2 kr = mat2(0.83, -0.55, 0.55, 0.83) * kq; float kB = texture2D(uSmudge, kr * 0.0067 + 0.31).g * 0.6 + texture2D(uSmudge, kq * 0.017 + 0.71).b * 0.4, kGrime = smoothstep(0.26, 0.74, kB);
    float kR0 = length(kq), kEdge = 0.75 + 0.5 * smudge(0.13).r;
    float kWalk = smoothstep(5.6, 6.6, kR0) * (1.0 - smoothstep(8.6, 10.2, kR0)) + (1.0 - smoothstep(1.6, 3.2, min(abs(kq.x), abs(kq.y)))) * (1.0 - smoothstep(14.0, 19.0, kR0)) * step(6.0, kR0);
    kWalk = max(kWalk, 1.0 - smoothstep(1.2, 3.0 * kEdge, kSeg(kq, vec2(16.0, 1.0), vec2(73.0, 5.0))));
    kWalk = max(kWalk, 1.0 - smoothstep(1.0, 2.6 * kEdge, kSeg(kq, vec2(12.0, 9.0), vec2(80.0, 33.5))));
    kWalk = max(kWalk, 1.0 - smoothstep(0.9, 2.4 * kEdge, kSeg(kq, vec2(10.0, -9.0), vec2(44.0, -24.0))));
    kWalk = max(kWalk, 1.0 - smoothstep(1.0, 2.6 * kEdge, kSeg(kq, vec2(-12.0, 11.0), vec2(-46.0, 30.0))));
    kWalk = max(kWalk, 1.0 - smoothstep(1.0, 2.6 * kEdge, kSeg(kq, vec2(-12.0, -11.0), vec2(-46.0, -30.0))));
    kWalk = max(kWalk, 1.0 - smoothstep(0.9, 2.4 * kEdge, kSeg(kq, vec2(-5.0, 15.0), vec2(-18.0, 58.0))));
    kWalk = max(kWalk, 1.0 - smoothstep(0.9, 2.4 * kEdge, kSeg(kq, vec2(2.0, -16.0), vec2(6.0, -56.0))));
    kWalk = max(kWalk, 1.0 - smoothstep(1.2, 3.0 * kEdge, kSeg(kq, vec2(30.0, 47.0), vec2(79.0, 36.0))));
    kWalk = clamp(kWalk, 0.0, 1.0) * (0.55 + 0.45 * smoothstep(0.25, 0.6, smudge(0.07).g));
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.7, 0.69, 0.67), kGrime * (1.0 - 0.75 * kWalk));
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.333))), 0.3) * 1.13, kWalk * 0.8); kPol = kWalk * 0.7;
    vec2 kDc = floor(kq / 10.4 + 0.5), kDp = kq - kDc * 10.4; float kHas = step(0.5, kH(kDc + 13.0).x) * step(12.0, length(kDc * 10.4)), kDa = max(abs(kDp.x), abs(kDp.y));
    float kWet = kHas * (1.0 - smoothstep(0.3, 1.5 + 1.1 * smudge(0.45).g, length(kDp)));
    float kBed = step(3.5, min(abs(kq.x), abs(kq.y))) * max(1.0 - smoothstep(0.0, 1.1, abs(kR0 - 15.45)), 1.0 - smoothstep(0.0, 0.9, abs(kR0 - 9.35)));
    kWet = max(kWet, kBed * smoothstep(0.35, 0.7, smudge(0.33).g + 0.15));
    kWet = max(kWet, (1.0 - smoothstep(1.0, 2.8, abs(kq.x + 44.6))) * step(abs(kq.y), 23.8) * (0.6 + 0.4 * smudge(0.5).g));
    for (int i = 0; i < ${PITS.length}; i++) kWet = max(kWet, (1.0 - smoothstep(1.0, 2.2, length(kq - kPit[i]))) * 0.8);
    vec2 kPa = abs(kq - vec2(60.0, -9.3)) - vec2(4.16, 6.86), kPb = abs(kq - vec2(60.0, 19.3)) - vec2(4.16, 6.86); float kPd = min(max(kPa.x, kPa.y), max(kPb.x, kPb.y));
    kWet = max(kWet, (1.0 - smoothstep(0.0, 1.0, kPd)) * smoothstep(0.3, 0.6, smudge(0.4).g + 0.1)); kWet *= 1.0 - kBand * 0.3;
    float kSoil = max(kBed, 1.0 - smoothstep(0.0, 0.6, kPd)) * smoothstep(0.45, 0.75, smudge(0.8).g);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.78, 0.68, 0.55), kSoil * 0.6);
    diffuseColor.rgb *= 1.0 - 0.3 * kWet; kDamp = kWet;
    diffuseColor.rgb *= 1.0 - 0.13 * smoothstep(0.5, 0.85, smudge(0.21).g);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * (0.42 - 0.1 * kGrime - 0.08 * kWet), kJ);
    float kGrate = kHas * (1.0 - step(0.3, kDa)), kSlot = mix(0.45, step(0.42, fract(kDp.x * 12.0)), clamp(1.0 - fwidth(kDp.x) * 24.0, 0.0, 1.0)) * (1.0 - step(0.25, kDa));
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.2, 0.19, 0.17), vec3(0.035, 0.033, 0.03), kSlot), kGrate); kJ = max(kJ, kGrate * 0.6);`;
/**
 * The clock tower after a century of sea air: soot and dust under every ledge with streaks running down, dark soffits, splashes at the foot of the walls, lime crust
 * and wet green stone under the spouts of the four fountains (on the diagonals, see BASE in tower.ts).
 */
const FOUNT = /* glsl */ `vec2 kF = vec2(vObjP.x + vObjP.z, vObjP.z - vObjP.x) * 0.70710678; float kAl = max(abs(kF.x), abs(kF.y)), kAc = min(abs(kF.x), abs(kF.y));`;
const AGED = /* glsl */ `
    float kY = vObjP.y, kV = 1.0 - abs(vObjN.y), kU = 0.0;
    kU = max(kU, smoothstep(4.25, 5.29, kY) * step(kY, 5.31)); kU = max(kU, smoothstep(5.8, 6.52, kY) * step(kY, 6.54)); kU = max(kU, smoothstep(8.3, 9.19, kY) * step(kY, 9.21));
    kU = max(kU, smoothstep(16.4, 17.59, kY) * step(kY, 17.61)); kU = max(kU, smoothstep(19.6, 20.54, kY) * step(kY, 20.56)); kU = max(kU, smoothstep(22.2, 23.04, kY) * step(kY, 23.06));
    float kSt = texture2D(uSmudge, vec2(kq.x * 1.1 + 0.3, kY * 0.045)).g, kRun = smoothstep(0.58, 0.86, texture2D(uSmudge, vec2(kq.x * 1.9 + 3.7, kY * 0.028)).b);
    diffuseColor.rgb *= 1.0 - kV * (kU * (0.16 + 0.42 * kSt) + 0.16 * kRun);
    diffuseColor.rgb *= 1.0 - 0.42 * clamp(-vObjN.y, 0.0, 1.0);
    diffuseColor.rgb *= mix(vec3(0.7, 0.67, 0.6), vec3(1.0), smoothstep(0.6, 1.8, kY));
    ${FOUNT} float kLow = step(0.55, kY) * (1.0 - smoothstep(1.45, 1.58, kY)), kTrail = 0.12 + 0.1 * (1.56 - kY);
    float kWetS = kLow * max((1.0 - smoothstep(0.05, kTrail, kAc)) * step(5.45, kAl), (1.0 - smoothstep(0.05, kTrail, abs(kAl - 4.85))) * step(0.9, kAc) * step(kAc, 1.3));
    float kLime = step(3.6, kAl) * step(kAc, 1.35) * step(0.55, kY) * (1.0 - smoothstep(1.7, 2.4, kY)) * smoothstep(0.42, 0.72, smudge(1.7).g * 0.7 + smudge(4.9).r * 0.3);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84, 0.84, 0.8) * (0.85 + 0.2 * smudge(6.1).g), kLime * 0.55);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.42, 0.48, 0.4), kWetS * 0.85); kDamp = max(kDamp, kWetS);`;
/** Steps grey and worn (lighter where people climb to the doors and to the troughs, dirt at the foot of every riser), lime and a water line at the fountains. */
const WORN = /* glsl */ `
    float kY = vObjP.y, kV = 1.0 - abs(vObjN.y), kStep = 1.0 - smoothstep(0.6, 0.64, kY), kAx = min(abs(vObjP.x), abs(vObjP.z)), kTop = smoothstep(0.7, 0.95, vObjN.y) * kStep; ${FOUNT}
    float kFoot = kTop * max(1.0 - smoothstep(1.2, 2.6, kAx), (1.0 - smoothstep(0.9, 1.8, kAc)) * step(5.0, kAl));
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.8, 0.79, 0.76) * (0.9 + 0.18 * smudge(0.6).g), kStep);
    diffuseColor.rgb *= 1.0 - kStep * kV * 0.32 * (1.0 - smoothstep(0.0, 0.8, fract(kY / 0.15)));
    diffuseColor.rgb *= 1.0 - kTop * (1.0 - kFoot) * 0.18 * smoothstep(0.4, 0.8, smudge(1.4).g);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.333))) * 1.12, kFoot * 0.5); kPol = kFoot;
    float kZone = step(3.5, kAl) * step(kAc, 1.6), kLime = kZone * step(0.55, kY) * (1.0 - smoothstep(2.6, 2.9, kY)) * smoothstep(0.4, 0.7, smudge(2.1).g * 0.7 + smudge(5.3).r * 0.3);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.8, 0.76) * (0.82 + 0.25 * smudge(7.0).g), kLime * 0.6);
    float kWater = kZone * (1.0 - smoothstep(0.0, 0.08, abs(kY - 1.06))); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.24, 0.18), kWater * 0.7); kDamp = max(kDamp, kWater);`;
const COLOR: Record<Masonry, string> = {
  // Honey coloured patina, darker where rain never washes, blocks of two quarries
  ashlar: /* glsl */ `${WALL}${bond('0.86', '0.41', '0.0032')} float kRough = 0.35;
    float kPat = smoothstep(0.42, 0.78, 0.5 * smudge(0.17).g + 0.3 * smudge(0.61).g + 0.28 * kR.z);
    diffuseColor.rgb *= mix(vec3(1.05, 1.03, 1.0), vec3(0.86, 0.75, 0.58), kPat * 0.85) * (0.92 + 0.13 * kR.x);
    diffuseColor.rgb *= 1.0 - 0.3 * smoothstep(0.55, 0.85, smudge(0.37).b) * (1.0 - 0.5 * kPat); diffuseColor.rgb *= 0.9 + 0.2 * smudge(3.7).r;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.56, 0.48), kJ);`,
  marble: COLOR_MARBLE,
  // One course of cut stone, three of thin brick
  courses: /* glsl */ `${WALL} float kM = 0.45, kStone = 0.29, kC0 = floor(kq.y / kM), kf = kq.y - kC0 * kM; bool kBrick = kf > kStone; vec2 kS = kBrick ? vec2(0.27, (kM - kStone) / 3.0) : vec2(0.34 + 0.3 * kH(vec2(kC0, 1.0)).x, kStone);
    vec2 kp = vec2(kq.x + kH(vec2(kC0, floor((kf - kStone) / kS.y) + 9.0)).x * 0.7, kBrick ? kf - kStone : kf), kId = floor(kp / kS) + vec2(0.0, kC0 * 7.0), kE = mod(kp, kS), kD = min(kE, kS - kE), kPx = fwidth(kq) + 1e-6;
    float kw = kBrick ? 0.009 : 0.008; vec2 kC = clamp((vec2(kw) - kD) / kPx + 0.5, 0.0, 1.0) * min(vec2(1.0), vec2(2.0 * kw) / kPx); float kJ = max(kC.x, kC.y), kNear = 1.0 - smoothstep(0.1, 0.6, kPx.y / kS.y), kRough = 0.8; vec3 kR = kH(kId + 5.0);
    vec3 kSt = mix(vec3(1.0, 0.96, 0.89), vec3(0.72, 0.65, 0.56), kR.x * kR.x); if (kR.y > 0.94) kSt = vec3(0.4, 0.36, 0.34);
    vec3 kBr = mix(vec3(0.7, 0.42, 0.32), vec3(0.54, 0.31, 0.24), kR.x); diffuseColor.rgb *= mix(kSt, kBrick ? kBr : kSt, kBrick ? 1.0 : 0.0) * (0.84 + 0.3 * smudge(2.1).g); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.58, 0.51, 0.42), kJ * 0.8);`,
  // The square: slabs of pink and beige stone, grey bands in a grid, dirt of a hundred thousand feet
  pavers: /* glsl */ `vec2 kq = vObjP.xz;${bond('0.62', '0.31', '0.0045')} float kRough = 0.3;
    vec2 kg = abs(mod(kq + 5.2, 10.4) - 5.2), kgp = clamp((0.42 - kg) / kPx + 0.5, 0.0, 1.0); float kBand = max(kgp.x, kgp.y);
    vec3 kc = mix(vec3(1.02, 0.95, 0.87), vec3(0.95, 0.83, 0.76), kR.x); kc = mix(kc, vec3(0.86, 0.84, 0.8), step(0.8, kR.y)); kc = mix(kc, vec3(0.56, 0.59, 0.63), kBand * 0.85);
    float kWorn = smudge(0.031).g * 0.6 + smudge(0.12).g * 0.4; diffuseColor.rgb *= kc * (0.9 + 0.17 * kR.z) * (0.78 + 0.42 * kWorn) * (0.93 + 0.14 * smudge(1.9).r);
    diffuseColor.rgb *= 1.0 - 0.14 * smoothstep(0.5, 0.85, smudge(0.21).g); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.5, kJ);`,
  // Large slabs of the promenade and the lanes
  slabs: /* glsl */ `vec2 kq = vObjP.zx;${bond('0.9', '0.45', '0.005')} float kRough = 0.5;
    diffuseColor.rgb *= mix(vec3(1.0, 0.98, 0.94), vec3(0.78, 0.77, 0.75), kR.x) * (0.8 + 0.35 * (smudge(0.05).g * 0.6 + smudge(0.21).g * 0.4)) * (0.92 + 0.16 * smudge(2.3).r); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.45, kJ);
    ${WEATHER}`,
  // The square itself, with what years of use leave on it: see PLAZA
  plaza: /* glsl */ `vec2 kq = vObjP.xz;${bond('0.62', '0.31', '0.0045')} float kRough = 0.3;${PLAZA}`,
  // Cut stone of the clock tower: the ashlar, plus soot under every ledge, splashes at the foot, lime and wet stone at the fountains
  aged: /* glsl */ `${WALL}${bond('0.86', '0.41', '0.0032')} float kRough = 0.35;
    float kPat = smoothstep(0.42, 0.78, 0.5 * smudge(0.17).g + 0.3 * smudge(0.61).g + 0.28 * kR.z);
    diffuseColor.rgb *= mix(vec3(1.05, 1.03, 1.0), vec3(0.86, 0.75, 0.58), kPat * 0.85) * (0.92 + 0.13 * kR.x);
    diffuseColor.rgb *= 1.0 - 0.3 * smoothstep(0.55, 0.85, smudge(0.37).b) * (1.0 - 0.5 * kPat); diffuseColor.rgb *= 0.9 + 0.2 * smudge(3.7).r;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.5, 0.45, 0.38), kJ);${AGED}`,
  // Marble of the tower: grey and worn on the steps, lime and algae at the fountains
  worn: /* glsl */ `${COLOR_MARBLE}${WORN}`,
  // Kerbs around the lawns: soil splashed on, darker at the foot
  kerb: /* glsl */ `${COLOR_MARBLE}
    float kY = vObjP.y; diffuseColor.rgb *= vec3(0.86, 0.85, 0.82) * mix(vec3(0.62, 0.57, 0.5), vec3(1.0), smoothstep(-0.02, 0.4, kY));
    diffuseColor.rgb *= 1.0 - 0.22 * smoothstep(0.5, 0.8, texture2D(uSmudge, vec2(dot(vObjP.xz, vec2(0.7)) * 1.3, kY * 0.2)).g) * (1.0 - abs(vObjN.y));
    diffuseColor.rgb *= 1.0 - 0.25 * smoothstep(0.55, 0.85, smudge(0.9).b);`,
};
const ROUGH: Record<Masonry, [stone: number, joint: number]> = { ashlar: [0.82, 0.95], marble: [0.42, 0.42], courses: [0.88, 0.97], pavers: [0.6, 0.92], slabs: [0.7, 0.92], plaza: [0.62, 0.94], aged: [0.84, 0.96], worn: [0.5, 0.5], kerb: [0.62, 0.62] };

const cache = new WeakMap<PrefabContext, Map<Masonry, THREE.MeshStandardMaterial>>();
function material(ctx: PrefabContext, kind: Masonry): THREE.MeshStandardMaterial {
  let set = cache.get(ctx); if (!set) cache.set(ctx, (set = new Map()));
  let m = set.get(kind); if (m) return m;
  m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: ROUGH[kind][0], vertexColors: true }); m.name = `konak-${kind}`;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSmudge = { value: smudgeTexture() };
    sh.vertexShader = SMUDGE_VERT_PARS + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + SMUDGE_VERT);
    sh.fragmentShader = SMUDGE_PARS + 'vec3 kH(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }\n'
      + 'float kSeg(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)); }\n'
      + (kind === 'plaza' ? `const vec2 kPit[${PITS.length}] = vec2[${PITS.length}](${PIT_LIST});\n` : '') + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>\nfloat kDamp = 0.0, kPol = 0.0;\n${COLOR[kind]}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = mix(clamp(roughnessFactor + 0.3 * (smudge(0.8).g - 0.5) + 0.12 * (kR.y - 0.5), 0.12, 1.0), ${ROUGH[kind][1].toFixed(2)}, kJ);\nroughnessFactor = clamp(roughnessFactor * (1.0 - 0.55 * kDamp - 0.3 * kPol), 0.08, 1.0);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n{ ${TILT} ${tiltGlsl('kq', '-kSl')} }`);
  };
  m.customProgramCacheKey = () => `airmode-konak-${kind}`;
  if (ctx.patch) m = ctx.patch(m, { triplanar: false });
  set.set(kind, m); return m;
}
export function masonry(b: Build, kind: Masonry, color: string): Surf {
  const c = new THREE.Color(color);
  return { ...b.custom(`konak-${kind}`, b.dry ? new THREE.MeshStandardMaterial() : material(b.ctx, kind), 'none'), vc: true, tone: [c.r, c.g, c.b] };
}
