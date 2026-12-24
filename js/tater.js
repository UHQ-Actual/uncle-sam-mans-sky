// The little brother's body: the mesh, the skeleton inside it, and how he moves.
// No graphics calls. The mesh is built standing straight, facing +X, and each vertex names the
// bone it follows: part = 40 + bone + blend, where blend slides it towards the next bone. That is
// what keeps knees and elbows smooth instead of one box poking through another.
import { rgb } from './models.js';

export const BONE = { hips: 0, chest: 1, head: 2, eyes: 3, legR: 4, legL: 7, armR: 10, armL: 12, prop: 14 };
export const BONES = 15;
// Joint positions in the straight pose. R is +Z.
export const J = { waist: .45, neck: .78, hipZ: .085, thigh: .15, shin: .15, ankle: .1, hipY: .365, shY: .59, shZ: .15, upper: .125, fore: .15 };
const LEG_TOP = J.ankle + J.shin + J.thigh, HEAD = [0, .872, 0], HR = [.176, .178, .19], BOWL = .9, BR = .285;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, mixn = (a, b, t) => a + (b - a) * t;
export const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const TAU = Math.PI * 2, span = (n, a = 0, b = 1) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);

// How wide the body is at each height, as [height, radius].
const BODY = [[.33, 0], [.335, .07], [.35, .115], [.38, .138], [.43, .15], [.5, .15], [.56, .142], [.6, .134], [.635, .134], [.655, .13], [.66, 0]];
export function bodyR(y) { for (let i = 1; i < BODY.length; i++) if (y <= BODY[i][0]) { const t = (y - BODY[i - 1][0]) / (BODY[i][0] - BODY[i - 1][0]); return mixn(BODY[i - 1][1], BODY[i][1], t); } return 0; }
const bodyP = (y, a, off = 0) => { const r = bodyR(y) + off, belly = .014 * Math.exp(-(((y - .45) / .07) ** 2)); return [r * .9 * Math.cos(a) + belly, y, r * 1.07 * Math.sin(a)]; };

export function buildTater(M, sam) {
  // sam: same skeleton and build, but in a pressure suit with a closed helmet.
  const SKIN = '#f6bb92', BLUSH = '#ef8c78', HAIR = '#a34a26', DENIM = sam ? '#0f8a88' : '#6b4fc4', DENIM2 = sam ? '#ff8c2b' : '#8266dc', CREAM = '#fff1d8', ORANGE = '#ff8c2b', GOLD = '#ffc638', TEAL = sam ? '#ff8c2b' : '#22b8ac', LIME = sam ? '#ff8c2b' : '#8fd23c', ROSE = sam ? '#ff8c2b' : '#e8416a', INK = '#2a1f38', STEEL = '#d5d8e6', SUIT = '#1aa9a1';
  const m = new M(), lerp3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const surf = (f, ...a) => f.surf(...a), lump = (f, ...a) => f.lump(...a);
  // Tube down -Y at (x, z) through [height, radius, colour] rings.
  const limb = (x, z, rings, part, n = 14, seg = 3) => { const ys = [], cs = []; for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < seg; k++) { const t = k / seg; ys.push([mixn(rings[i][0], rings[i + 1][0], t), mixn(rings[i][1], rings[i + 1][1], t)]); cs.push(rings[i][2]); } ys.push(rings.at(-1)); const L = ys.length - 1; surf(m, span(n), span(L), (u, v) => { const q = clamp(v * L, 0, L), i = Math.min(L - 1, q | 0), t = q - i, y = mixn(ys[i][0], ys[i + 1][0], t), r = mixn(ys[i][1], ys[i + 1][1], t); return [x + r * Math.cos(u * TAU), y, z + r * Math.sin(u * TAU)]; }, (u, v) => cs[Math.min(L - 1, v * L | 0)], part, { c: [x, (rings[0][0] + rings.at(-1)[0]) / 2, z], crisp: true }); };

  // ---- Body: overalls over a striped shirt, one skin from hips to collar
  const spine = p => 40 + Math.min(.999, sm(.38, .54, p[1])) + (p[1] >= .54 ? .001 : 0), spineK = p => p[1] >= .54 ? 41 : 40 + sm(.38, .54, p[1]) * .999;
  const rows = [.33, .335, .342, .35, .365, .38, .405, .43, .455, .475, .5, .525, .55, .575, .6, .62, .637, .655, .66], y0 = rows[0], y1 = rows.at(-1);
  surf(m, span(26), rows.map(y => (y - y0) / (y1 - y0)), (u, v) => bodyP(y0 + v * (y1 - y0), u * TAU), (u, v) => { const y = y0 + v * (y1 - y0); return y < .475 ? DENIM : sam ? SUIT : [CREAM, ORANGE][(rows.findIndex(r => r > y) & 1)]; }, spineK, { c: [0, .48, 0], crisp: true });
  // Pads that sit on the body and bend with it.
  const pad = (a0, a1, b0, b1, off, col) => surf(m, [0, .02, .08, .25, .5, .75, .92, .98, 1], [0, .03, .12, .35, .65, .88, .97, 1], (u, v) => { const e = Math.min(u, 1 - u) * 11, g = Math.min(v, 1 - v) * 8, k = Math.min(1, e, g); return bodyP(mixn(b0, b1, v), mixn(a0, a1, u), mixn(-.006, off, Math.sqrt(k))); }, col, spineK, { c: [0, .52, 0] });
  pad(-.74, .74, .466, .578, .009, DENIM); pad(-.36, .36, .488, .548, .016, DENIM2);
  for (const s of [1, -1]) { pad(s * .56, s * .8, .55, .645, .012, DENIM); pad(Math.PI - s * .46, Math.PI - s * .72, .46, .645, .009, DENIM); lump(m, bodyP(.562, s * .68, .017), [.009, .013, .013], GOLD, 41, 1, 8); }
  { const p = bodyP(.518, 0, .016); lump(m, p, [.007, .017, .017], GOLD, spineK(p), 1, 10); surf(m, span(16), span(6), (u, v) => { const a = u * TAU, b = v * TAU; return [p[0] + .004 + .0035 * Math.sin(b), p[1] + (.026 + .0035 * Math.cos(b)) * Math.sin(a) * .42 + Math.cos(a) * .008, p[2] + (.026 + .0035 * Math.cos(b)) * Math.cos(a)]; }, CREAM, spineK(p), { c: p }); }
  // Helmet ring, neck, and a pack on his back that clears the bowl
  surf(m, span(28), span(10), (u, v) => { const a = u * TAU, b = v * TAU; return [(.152 + .021 * Math.cos(b)) * Math.cos(a), .656 + .021 * Math.sin(b), (.152 + .021 * Math.cos(b)) * Math.sin(a)]; }, (u, v) => (u * 28 | 0) % 7 === 0 ? ORANGE : STEEL, 41, { c: [0, .656, 0], crisp: true });
  m.turn({ y: .655, pts: [[0, 0], [.14, .001], [.066, .004], [.062, .12]], seg: 14, color: p => p < 2 ? INK : SKIN, part: 41 });
  lump(m, [-.178, .505, 0], [.058, .105, .098], TEAL, 41, .5, 18); lump(m, [-.232, .515, 0], [.012, .05, .05], CREAM, 41, .6, 12);
  for (const s of [1, -1]) m.turn({ x: -.185, y: .355, z: s * .048, pts: [[0, .012], [.024, .012], [.034, 0], [.026, .035], [.026, .06]], seg: 10, color: p => p === 0 ? ORANGE : STEEL, part: 41 });

  if (sam) { // helmet, visor, and a lamp on each side
    const at = (a, e, o) => [(.235 + o) * Math.cos(e) * Math.cos(a) * 1.02, .872 + (.235 + o) * Math.sin(e), (.235 + o) * Math.cos(e) * Math.sin(a)];
    surf(m, span(28), span(18), (u, v) => at(u * TAU, (v - .5) * Math.PI, 0), CREAM, 42, { c: HEAD });
    const lens = (k, o) => (u, v) => { const q = u * TAU, c = Math.cos(q), n = Math.sin(q), w = k * v * (Math.abs(c) ** 4 + Math.abs(n) ** 4) ** -.25; return at(w * c * .95, .02 + w * n * .62, o * Math.min(1, (1 - v) * 14 + .1)); };
    surf(m, span(28), [0, .4, .8, .95, 1], lens(1, .02), ORANGE, 42, { c: HEAD }); surf(m, span(28), [0, .15, .3, .45, .6, .75, .87, .95, 1], lens(.86, .032), (u, v) => { const q = u * TAU, x = Math.cos(q) * v, z = Math.sin(q) * v; return lerp3(rgb('#e6feff'), lerp3(rgb('#123a6e'), rgb('#39b7dc'), clamp(z * .5 + .5, 0, 1)), sm(.12, .34, Math.hypot(x + .4, z - .45))); }, 42, { c: HEAD, glow: .12 });
    for (const s of [1, -1]) { lump(m, [0, .872, s * .235], [.06, .06, .035], ORANGE, 42, 1, 12); lump(m, [.045, .905, s * .245], [.035, .022, .022], '#fff3b0', 42, 1, 8, { glow: 1 }); } lump(m, [-.06, 1.1, 0], [.09, .022, .03], ORANGE, 42, 1, 10);
  } else {
  // ---- Head. Every feature is laid on the skull, so nothing cuts through anything else.
  const onHead = (az, el, off = 0) => { const d = [Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)], n = norm(d.map((v, i) => v / HR[i])); return d.map((v, i) => HEAD[i] + v * HR[i] + n[i] * off); };
  const skin = rgb(SKIN), blush = rgb(BLUSH);
  surf(m, span(30), span(20), (u, v) => onHead(u * TAU, (v - .5) * Math.PI), (u, v, p) => { let k = 0; for (const s of [1, -1]) { const c = onHead(s * .62, -.3), d = Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]); k += Math.exp(-((d / .045) ** 2)) * .75; } return lerp3(skin, blush, Math.min(1, k)); }, 42, { c: HEAD });
  lump(m, onHead(0, -.2, .006), [.022, .021, .024], lerp3(skin, blush, .35), 42, 1, 10);
  for (const s of [1, -1]) {
    lump(m, [-.004, .859, s * .192], [.03, .04, .017], SKIN, 42, 1, 10); lump(m, [.004, .858, s * .205], [.016, .024, .008], lerp3(skin, blush, .7), 42, 1, 8);
    const R = [0, .22, .43, .431, .58, .581, .8, .94, 1], eye = (off, w, h, da, de) => (u, v) => { const r = v, a = u * TAU, sh = 1 - r; return onHead(s * (.415 - .05 * sh) + r * w * Math.cos(a) + da, -.02 + r * h * Math.sin(a) + de, off + .013 * Math.sqrt(Math.max(0, 1 - r * r)) - .003 * r); };
    surf(m, span(22), R, eye(0, .27, .36, 0, 0), (u, v) => v < .431 ? INK : v < .581 ? '#5d3a22' : '#ffffff', 43, { c: HEAD, crisp: true, glow: .1 });
    surf(m, span(10), span(3), (u, v) => onHead(s * .37 + .06 + v * .045 * Math.cos(u * TAU), .06 + v * .055 * Math.sin(u * TAU), .0145 - v * .002), '#ffffff', 43, { c: HEAD, glow: .7 });
    surf(m, span(9), [0, .1, .5, .9, 1], (u, v) => onHead(s * (.24 + .36 * u), .5 + .07 * Math.sin(u * 2.6) + (v - .5) * .085 * Math.sin(Math.PI * clamp(.12 + u * .8, 0, 1)), v < .05 || v > .95 ? -.002 : .007), HAIR, 42, { c: HEAD });
    for (const [a, e] of [[.2, -.2], [.29, -.16], [.27, -.25]]) lump(m, onHead(s * a, e, 0), [.0035, .0045, .0045], '#d08a5e', 42, 1, 6);
  }
  // Hair: one shell with a scalloped edge that tucks back into the skull
  const edge = az => { const a = Math.abs(Math.atan2(Math.sin(az), Math.cos(az))), f = a / Math.PI; return mixn(.62, -.5, sm(.16, .62, f)) + .055 * Math.sin(az * 11) * (1 - f * .4); };
  surf(m, span(66), [0, .02, .06, .14, .3, .5, .7, .85, .95, 1], (u, v) => { const az = u * TAU, el = mixn(edge(az), Math.PI / 2, v), pf = .02 + .006 * Math.sin(az * 11); return onHead(az, el, v < .01 ? -.006 : Math.min(pf, .003 + v * .16)); }, (u, v) => lerp3(rgb(HAIR), rgb('#d06a34'), .5 * sm(.0, .4, v) + .15 * Math.sin(u * TAU * 11)), 42, { c: HEAD });
  // Beanie, sitting outside the hair, with a rolled band
  const brim = az => .86 - .34 * (1 - Math.cos(az)) * .5, PAN = [ORANGE, TEAL, GOLD, ROSE];
  surf(m, span(32), [0, .1, .25, .45, .65, .85, 1], (u, v) => { const az = u * TAU + .785; return onHead(az, mixn(brim(az), Math.PI / 2, v), .031 + .01 * Math.sin(v * Math.PI / 2)); }, (u, v) => PAN[(u * 4 | 0) & 3], 42, { c: HEAD, crisp: true });
  surf(m, span(40), span(10), (u, v) => { const az = u * TAU, b = v * TAU; return onHead(az, brim(az) + .085 * Math.sin(b), .036 + .014 * Math.cos(b)); }, CREAM, 42, { c: HEAD });
  lump(m, [0, HEAD[1] + HR[1] + .047, 0], [.017, .012, .017], CREAM, 42, 1, 10);
  // On top of the glass: a cap, a mast and a propeller
  surf(m, span(18), [0, .1, .4, .7, 1], (u, v) => { const a = u * TAU, b = v * .2, r = BR + (v > .95 ? -.004 : .008); return [r * Math.sin(b) * Math.cos(a), BOWL + r * Math.cos(b), r * Math.sin(b) * Math.sin(a)]; }, ORANGE, 41, { c: [0, BOWL, 0] });
  m.turn({ y: BOWL + BR, pts: [[.013, 0], [.01, .02], [.01, .075]], seg: 8, color: STEEL, part: 41 });
  lump(m, [0, BOWL + BR + .08, 0], [.02, .017, .02], GOLD, 54, 1, 10);
  for (const s of [1, -1]) surf(m, span(10), [0, .06, .5, .94, 1], (u, v) => { const x = s * mixn(.012, .165, u), w = .03 * Math.sin(Math.PI * clamp(.16 + u * .74, 0, 1)) ** .7, z = (v - .5) * 2 * w; return [x, BOWL + BR + .08 + z * s * .4 + (v > .01 && v < .99 ? .004 : 0), z]; }, s > 0 ? ROSE : TEAL, 54, { c: [s * .09, BOWL + BR + .04, 0] });
  for (const s of [1, -1]) surf(m, span(10), [0, .5, 1], (u, v) => { const x = s * mixn(.012, .165, u), w = .03 * Math.sin(Math.PI * clamp(.16 + u * .74, 0, 1)) ** .7, z = (v - .5) * 2 * w; return [x, BOWL + BR + .08 + z * s * .4, z]; }, s > 0 ? ROSE : TEAL, 54, { c: [s * .09, BOWL + BR + .2, 0] });

  }
  // ---- Legs, boots (they do not match), arms, gloves
  for (const [s, bl, ba] of [[1, BONE.legR, BONE.armR], [-1, BONE.legL, BONE.armL]]) {
    const z = s * J.hipZ, knee = J.ankle + J.shin, BOOT = s > 0 ? LIME : ROSE, dark = sam ? '#c9601a' : s > 0 ? '#5c9a24' : '#a82549';
    limb(0, z, [[LEG_TOP + .035, .03, DENIM], [LEG_TOP + .015, .064, DENIM], [LEG_TOP - .03, .07, DENIM], [knee, .062, DENIM], [.15, .059, DENIM], [.142, .069, DENIM2], [.112, .069, DENIM2], [.108, .05, DENIM2]], p => 40 + bl + .999 * (1 - sm(knee - .045, knee + .045, p[1])), 16);
    const F = 40 + bl + 2; limb(0, z, [[.128, .05, BOOT], [.09, .053, BOOT], [.05, .056, BOOT]], F, 14, 1);
    lump(m, [.034, .058, z], [.1, .05, .06], BOOT, F, .72, 18); lump(m, [.036, .017, z], [.108, .017, .066], CREAM, F, .55, 18); lump(m, [.098, .046, z], [.042, .032, .05], dark, F, .8, 14);
    for (const [x, y] of [[.042, .103], [.066, .094]]) lump(m, [x, y, z], [.007, .006, .03], CREAM, F, .8, 8); if (s < 0) { lump(m, [.045, .062, z - .062], [.006, .036, .005], CREAM, F, 1, 7); lump(m, [.062, .056, z - .062], [.006, .03, .005], CREAM, F, 1, 7); }
    const az = s * J.shZ, el = J.shY - J.upper, wr = el - .1, st = []; for (let i = 0; i <= 8; i++) { const y = mixn(J.shY + .03, wr + .022, i / 8); st.push([y, i === 0 ? .034 : mixn(.053, .043, i / 8), sam ? (i === 3 ? ORANGE : SUIT) : i & 1 ? ORANGE : CREAM]); }
    lump(m, [0, J.shY + .012, az], [.05, .05, .05], sam ? SUIT : CREAM, 40 + ba, 1, 12);
    limb(0, az, [...st, [wr + .02, .05, TEAL], [wr - .004, .05, TEAL], [wr - .008, .03, TEAL]], p => 40 + ba + .999 * (1 - sm(el - .038, el + .038, p[1])), 14, 2);
    const G = 41 + ba, h = J.shY - J.upper - J.fore; lump(m, [.004, h, az], [.047, .05, .036], GOLD, G, .8, 14); lump(m, [.04, h + .018, az - s * .012], [.018, .027, .016], GOLD, G, 1, 9);
  }

  const mouth = shape => { const f = new M(), at = (z, y, o) => { const x = 1 - (z / HR[2]) ** 2 - ((y - HEAD[1]) / HR[1]) ** 2; return [HR[0] * Math.sqrt(Math.max(0, x)) + o, y, z]; }, fan = (z0, y0, w, h, col, o, up = 0) => surf(f, span(14), [0, .5, 1], (u, v) => { const a = u * Math.PI; return at(z0 - Math.cos(a) * w * v, y0 - Math.sin(a) * h * v + up * v * Math.sin(a), o); }, col, 42, { c: HEAD, glow: .05 });
    const [w, h, y] = shape; fan(0, y, w, h, '#6d2030', .0025); fan(0, y - h * .5, w * .55, h * .46, '#f0808a', .004); for (const [a, b] of [[-.62, -.1], [.2, .64]]) surf(f, span(3), span(2), (u, v) => at(mixn(a, b, u) * w, y - .001 - v * h * .3, .0052), '#fffaf0', 42, { c: HEAD, glow: .1 }); return f.done(); };
  const flat = () => { const f = new M(); surf(f, span(8), [0, .5, 1], (u, v) => { const z = (u - .5) * .07, y = .787 + (v - .5) * .009, x = 1 - (z / HR[2]) ** 2 - ((y - HEAD[1]) / HR[1]) ** 2; return [HR[0] * Math.sqrt(x) + .003, y, z]; }, '#6d2030', 42, { c: HEAD }); return f.done(); };
  const bowl = new M(); surf(bowl, span(30), span(18), (u, v) => { const a = u * TAU, b = mixn(-1.013, Math.PI / 2, v); return [BR * Math.cos(b) * Math.cos(a), BOWL + BR * Math.sin(b), BR * Math.cos(b) * Math.sin(a)]; }, '#ffffff', 41, { c: [0, BOWL, 0], glow: -1 });
  return { bro: m.done(), broSmile: mouth([.058, .034, .802]), broTalk: mouth([.05, .062, .811]), broFlat: flat(), broBowl: bowl.done() };
}

// ---- Skeleton ------------------------------------------------------------------------------------
// 4 x 4 matrices, column by column, the way WebGL wants them.
export const mul = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
export const T = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
export const S = (x, y, z) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1];
export const yaw = a => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1]; };
export const pitch = a => { const c = Math.cos(a), s = Math.sin(a); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; };
export const roll = a => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]; };
export const chain = (...l) => l.reduce(mul), at = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]], turnv = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2], m[1] * p[0] + m[5] * p[1] + m[9] * p[2], m[2] * p[0] + m[6] * p[1] + m[10] * p[2]];
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
// Two bones from s to t, bending towards pole. Returns the middle joint and the hinge axis.
export function bend(s, t, a, b, pole) {
  let d = sub(t, s), l = Math.hypot(...d); const L = clamp(l, Math.abs(a - b) + .02, (a + b) * .992); d = norm(d); const h = norm(cross(d, pole)), p = cross(h, d), x = (L * L + a * a - b * b) / (2 * L), y = Math.sqrt(Math.max(0, a * a - x * x));
  return { mid: add(add(s, d, x), p, y), end: add(s, d, L), h };
}
// Matrix for a bone that hangs straight down from `bind` in the mesh and now points from j along d.
export const hang = (j, d, h, bind) => { const y = d.map(v => -v), x = cross(y, h); return mul([...x, 0, ...y, 0, ...h, 0, ...j, 1], T(-bind[0], -bind[1], -bind[2])); };

const REST = [.035, .345, .245];
export const ARMS = { // where each hand goes, right side; left mirrors unless given
  rest: { r: REST }, beg: { r: [.238, .53, .092] }, wave: { r: [.03, .74, .37], l: REST }, hold: { r: [.215, .45, .17], l: REST }, carry: { r: [.24, .475, .098] }, offer: { r: [.262, .605, .1] },
  dig: { r: [.25, .43, .15] }, bird: { r: [0, .62, .41] }, sulk: { r: [.03, .34, .235] }, cheer: { r: [.05, .79, .33] },
};

export class Rig {
  // Pass other proportions and arm poses to build something bigger on the same frame.
  constructor(j = J, arms = ARMS) { this.J = { stride: .125, foot: 1, eye: HEAD[1], ...j }; this.arms = arms; this.m = new Float32Array(BONES * 16); this.y = 0; this.base = null; this.reset(); }
  reset() { Object.assign(this, { base: null, off: 0, ph: 0, v: 0, run: 0, hr: [...this.arms.rest.r], hl: this.arms.rest.r.map((v, i) => i === 2 ? -v : v), pel: this.J.hipY, fr: 0, fl: 0, pr: 0, pl: 0, hy: 0, hp: 0, lean: 0, crouch: 0, spin: 0, blinkT: 2, blink: 1, swing: 1, tilt: 0, la: null, hop: 0, t: 0 }); }

  // o: x, y, z where the game says he is; a facing; v speed; ground on his feet?; floor(x, y, z) height of the
  // drawn ground; pose; look [dx, dy, dz] towards whatever he is looking at; talk.
  update(dt, o) {
    if (!(dt > 0)) dt = 0; const J = this.J, ARMS = this.arms, LEG_TOP = J.ankle + J.shin + J.thigh, REACH = (J.upper + J.fore) * .953; this.t += dt; const e = r => 1 - Math.exp(-dt * r), first = this.base === null;
    // ---- Height. He follows the ground as drawn. Any sudden change becomes an offset that fades away.
    let g = o.ground ? o.floor(o.x, first || !this.gnd ? o.y + .1 : this.base, o.z) : null; if (g !== null && Math.abs(g - o.y) > 1.6) g = o.floor(o.x, o.y + .1, o.z);
    const base = g ?? o.y; if (first) { this.off = 0; this.y = base; }
    else if (this.gnd !== (g !== null)) this.off = this.y - base;
    else { const d = base - this.base, lim = g !== null ? .02 + o.v * dt * 2.2 : .6; if (Math.abs(d) > lim) this.off -= d - Math.sign(d) * lim; }
    this.gnd = g !== null; this.base = base; this.off = clamp(this.off * Math.exp(-dt * (this.off < 0 ? 22 : 13)), -1.4, 1.4); this.y = base + this.off;

    // ---- Stride. Steps are timed by distance covered, so feet stay put while they are on the ground.
    let turn = this.la === null ? 0 : o.a - this.la; this.la = o.a; turn -= TAU * Math.round(turn / TAU); const tr = dt > 0 ? Math.min(6, Math.abs(turn) / dt) * .1 : 0;
    this.v += (Math.max(o.v, tr) - this.v) * e(14); const v = this.v, go = sm(.15, .8, v); this.run += (sm(2.2, 5, v) - this.run) * e(8);
    const f = Math.min(3.7, 1.45 + .42 * v), A = Math.min(J.stride, .58 * v / (2 * f)), D = clamp(2 * A * f / Math.max(v, .2), .2, .6), air = !o.ground; this.ph = (this.ph + dt * (air ? 1.1 : f * go)) % 1; const ph = this.ph;
    const bob = go * (air ? 0 : -Math.cos(4 * Math.PI * (ph - D / 2))) * (.007 + .02 * this.run), sway = go * Math.cos(TAU * (ph - D / 2)) * .012 * (1 - this.run * .6), breathe = Math.sin(this.t * 2.6) * .004;
    const foot = p => { p = (p + 1) % 1; if (p < D) { const q = p / D; return [mixn(A, -A, q), 0, mixn(.18, -.12, q) * (.4 + this.run)]; } const q = (p - D) / (1 - D), s = q * q * (3 - 2 * q); return [mixn(-A, A, s) - Math.sin(Math.PI * q) * .05 * this.run, Math.sin(Math.PI * q ** .85) * (.045 + .075 * this.run), mixn(-.75, .3, s) * (.4 + .6 * this.run)]; };

    // ---- Pose
    const P = ARMS[o.pose] || ARMS.rest, busyArms = P === ARMS.rest || P === ARMS.sulk ? 0 : 1, k = e(first ? 1e4 : o.snap || 11), wig = this.t;
    const tr3 = (cur, to) => { for (let i = 0; i < 3; i++) cur[i] += (to[i] - cur[i]) * k; }, L0 = P.l || P.r; tr3(this.hr, P.r); tr3(this.hl, [L0[0], L0[1], -L0[2]]);
    this.swing += ((busyArms ? 0 : 1) - this.swing) * k; this.lsw = (this.lsw ?? 1) + ((P.l ? 1 : busyArms ? 0 : 1) - (this.lsw ?? 1)) * k;
    this.crouch += ((o.pose === 'dig' ? .1 : 0) - this.crouch) * e(8); const lean = (o.pose === 'dig' ? .5 : o.pose === 'sulk' ? .12 : 0) + .05 * go + .17 * this.run * (busyArms ? .6 : 1) + (o.pose === 'bird' ? .3 : 0); this.lean += (lean - this.lean) * e(8);
    this.tilt += ((o.tilt || 0) - this.tilt) * e(6);

    // ---- Feet on the real ground
    const c = Math.cos(o.a), s = Math.sin(o.a), W = (x, z) => [o.x + x * c - z * s, o.z + x * s + z * c], F = [foot(ph), foot(ph + .5)], gh = (x, z) => { if (!this.gnd) return 0; const w = W(x, z), h = o.floor(w[0], this.y + .05, w[1]); return h === null ? 0 : clamp(h - this.y, -.24, .26); };
    const H = [], PT = []; F.forEach((q, i) => { const z = (i ? -1 : 1) * J.hipZ, x = q[0] * go, a = gh(x - .045 * J.foot, z), b = gh(x + .11 * J.foot, z); H[i] = (a * .7 + b * .3); PT[i] = clamp(Math.atan2(b - a, .155 * J.foot), -.6, .6); });
    const ke = e(first ? 1e4 : 70); this.fr += (H[0] - this.fr) * ke; this.fl += (H[1] - this.fl) * ke; this.pr += (PT[0] - this.pr) * ke; this.pl += (PT[1] - this.pl) * ke;
    const fh = [this.fr, this.fl], ankle = F.map((q, i) => { const lift = air ? .03 + .03 * Math.sin(TAU * (ph + i * .5)) : q[1] * go; return [air ? .02 + .05 * Math.sin(TAU * (ph + i * .5)) : q[0] * go, J.ankle + fh[i] + lift, (i ? -1 : 1) * J.hipZ]; });
    // Rolling the foot swings the toe or heel down. Lift the ankle by however much would go into the ground.
    const FP = F.map((q, i) => air ? -.35 : (i ? this.pl : this.pr) + q[2] * go);
    if (!air) ankle.forEach((q, i) => { const c = Math.cos(FP[i]), n = Math.sin(FP[i]); let need = 0; for (const x of [-.072 * J.foot, .035, .142 * J.foot]) { const px = q[0] + x * c + J.ankle * n, py = q[1] + x * n - J.ankle * c; need = Math.max(need, gh(px, q[2]) - py); } q[1] += need; });
    let hip = J.hipY - this.crouch + (this.fr + this.fl) * .35; const reach = (J.thigh + J.shin) * .985; ankle.forEach((q, i) => { hip = Math.min(hip, q[1] + Math.sqrt(Math.max(.01, reach * reach - q[0] * q[0]))); }); this.pel += (hip - this.pel) * e(first ? 1e4 : 18);

    // ---- Trunk and head
    const tw = go * Math.sin(TAU * (ph - D / 2 + .25)) * (.1 + .12 * this.run), hips = chain(T(0, this.pel + bob, sway), yaw(-tw), pitch(-this.lean * .35), T(0, -J.hipY, 0)), chest = chain(hips, T(0, J.waist, 0), yaw(tw * 1.9), roll(-sway * 1.5), pitch(-this.lean * .65 + breathe), T(0, -J.waist, 0));
    if (o.look) { let hy = Math.atan2(o.look[2], o.look[0]) - o.a; hy -= TAU * Math.round(hy / TAU); const hp = Math.atan2(o.look[1], Math.hypot(o.look[0], o.look[2])); this.hy += (clamp(hy, -1.1, 1.1) - this.hy) * e(8); this.hp += (clamp(hp, -.35, .45) - this.hp) * e(8); } else { this.hy += (Math.sin(this.t * .7) * .3 - this.hy) * e(4); this.hp *= 1 - e(4); }
    const nod = o.pose === 'sulk' ? -.3 : 0, head = chain(chest, T(0, J.neck, 0), yaw(this.hy - tw * .9), pitch(clamp(this.hp + nod + this.lean * .8, -.35, .4) + (o.talk ? Math.sin(this.t * 13) * .035 : 0)), roll(this.tilt + (o.talk ? Math.sin(this.t * 7) * .03 : 0)), T(0, -J.neck, 0));
    if ((this.blinkT -= dt) < 0) this.blinkT = 1.6 + Math.random() * 3; this.blink = this.blinkT < .13 ? .1 : 1; const eyes = chain(head, T(0, J.eye, 0), S(1, this.blink, 1), T(0, -J.eye, 0));
    this.spin += dt * (2.5 + 13 * Math.max(go, air ? 1.4 : 0)); const prop = chain(chest, yaw(this.spin));

    // ---- Limbs
    const put = (b, m) => this.m.set(m, b * 16); put(0, hips); put(1, chest); put(2, head); put(3, eyes); put(14, prop); this.chest = chest;
    ankle.forEach((q, i) => {
      const sd = i ? -1 : 1, b = i ? BONE.legL : BONE.legR, bz = sd * J.hipZ, top = at(hips, [0, J.hipY, bz]), pole = [1, 0, sd * .12], r = bend(top, q, J.thigh, J.shin, pole), d1 = norm(sub(r.mid, top)), d2 = norm(sub(r.end, r.mid));
      put(b, hang(top, d1, r.h, [0, LEG_TOP, bz])); put(b + 1, hang(r.mid, d2, r.h, [0, J.ankle + J.shin, bz])); put(b + 2, chain(T(...r.end), yaw(sd * .1), pitch(FP[i]), T(0, -J.ankle, -bz)));
    });
    const amp = go * (.09 + .07 * this.run); this.hand = [];
    [this.hr, this.hl].forEach((h, i) => {
      const sd = i ? -1 : 1, b = i ? BONE.armL : BONE.armR, w = i ? this.lsw : this.swing, sw = -Math.cos(TAU * (ph - D / 2 + i * .5)), q = [...h];
      q[0] += w * (sw * amp + .05 * this.run); q[1] += w * (Math.abs(sw) * .025 * go + .075 * this.run + (sw > 0 ? sw * .05 * this.run : 0)); q[2] += w * sd * (.004 * Math.sin(this.t * 2.6 + i) - .008 * Math.max(0, sw) * go);
      if (o.pose === 'beg') { q[1] += Math.sin(wig * 11) * .012; } if (o.pose === 'wave' && !i) { const a = .6 + Math.sin(wig * 11) * .28; q[0] = .03; q[1] = J.shY + Math.sin(a) * REACH; q[2] = J.shZ + Math.cos(a) * REACH; }
      if (o.pose === 'cheer') { const a = .72 + Math.sin(wig * 13 + i) * .16; q[1] = J.shY + Math.sin(a) * REACH; q[2] = sd * (J.shZ + Math.cos(a) * REACH); } if (o.pose === 'bird') q[1] += Math.sin(wig * 9) * .05; if (o.pose === 'dig') { const a = Math.sin(wig * 12 + i * Math.PI); q[0] += a * .03; q[1] += a * .035; }
      const top = at(chest, [0, J.shY, sd * J.shZ]), to = at(chest, q), fwd = clamp(q[0] / .2, 0, 1), pole = turnv(chest, norm([-.75 + fwd * .55, -.35 - fwd * .35, sd * (.75 + fwd * .6)])), r = bend(top, to, J.upper, J.fore, pole), d1 = norm(sub(r.mid, top)), d2 = norm(sub(r.end, r.mid)), hi = r.h.map(v => -v);
      put(b, hang(top, d1, hi, [0, J.shY, sd * J.shZ])); put(b + 1, hang(r.mid, d2, hi, [0, J.shY - J.upper, sd * J.shZ])); this.hand[i] = r.end;
    });
    return this;
  }
  // A point given in his own space, out in the world.
  world(o, p) { const c = Math.cos(o.a), s = Math.sin(o.a); return [o.x + p[0] * c - p[2] * s, this.y + p[1], o.z + p[0] * s + p[2] * c]; }
  // Where a vertex of the mesh ends up. Only used for checks.
  skin(p, part) { const f = part - 40, b = Math.floor(f + .001), w = clamp(f - b, 0, 1), a = at(this.m.subarray(b * 16, b * 16 + 16), p); if (w < .004) return a; const q = at(this.m.subarray(b * 16 + 16, b * 16 + 32), p); return a.map((v, i) => v + (q[i] - v) * w); }
}
