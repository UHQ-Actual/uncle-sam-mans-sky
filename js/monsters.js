// The two big ones: what Tater turns into in Duty Mode, and what comes out of the dark. Meshes and the
// alien's skeleton. Built like tater.js: part = 40 + bone + blend.
import { rgb, span } from './models.js';
import { BONE, BONES, Rig, bend, hang, chain, T, S, yaw, pitch, roll, mul, norm, add } from './tater.js';

const TAU = Math.PI * 2, mixn = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, l3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// ---- The beast: same frame as Tater, stretched. Short legs, enormous arms.
const BJ = { waist: .52, neck: .92, eye: 1.05, hipZ: .15, thigh: .19, shin: .19, ankle: .11, hipY: .45, shY: .84, shZ: .35, upper: .26, fore: .3, stride: .19, foot: 1.5 };
const BREST = [.1, .36, .46], BARMS = {
  rest: { r: BREST }, guard: { r: [.34, .66, .3] }, punchR: { r: [.5, .78, .1], l: [.2, .72, .34] }, punchL: { r: [.2, .72, .34], l: [.5, .78, .1] }, up: { r: [.16, 1.32, .3] }, slam: { r: [.42, .36, .12] }, roar: { r: [.06, 1.02, .82] }, salute: { r: [.2, 1.08, .24], l: BREST }, sulk: { r: BREST },
};
const BB = [[.36, 0], [.37, .1], [.41, .18], [.47, .22], [.55, .23], [.66, .265], [.77, .3], [.86, .285], [.94, .2], [1.0, .1], [1.02, 0]];
const bR = y => { for (let i = 1; i < BB.length; i++) if (y <= BB[i][0]) { const t = (y - BB[i - 1][0]) / (BB[i][0] - BB[i - 1][0]); return mixn(BB[i - 1][1], BB[i][1], t * t * (3 - 2 * t)); } return 0; };
const bP = (y, a, off = 0) => { const r = bR(y) + off, f = .05 * sm(.55, .95, y); return [r * .84 * Math.cos(a) + f, y, r * 1.16 * Math.sin(a)]; };
export const beastRig = () => new Rig(BJ, BARMS);

export function buildMonsters(M) {
  const o = {}, FUR = '#c05a28', FUR2 = '#8e3a1c', BELLY = '#f5b377', DENIM = '#6b4fc4', CREAM = '#fff1d8', ORANGE = '#ff8c2b', INK = '#2a1f38', SKIN = '#f6bb92', GOLD = '#ffc638';
  let m = new M(); const fur = rgb(FUR), fur2 = rgb(FUR2), spine = p => { const w = sm(.44, .62, p[1]); return w >= .999 ? 41 : 40 + w * .999; };
  const limb = (x, z, rings, part, n = 14, seg = 3) => { const ys = []; for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < seg; k++) { const t = k / seg; ys.push([mixn(rings[i][0], rings[i + 1][0], t), mixn(rings[i][1], rings[i + 1][1], t), rings[i][2]]); } ys.push(rings.at(-1)); const L = ys.length - 1; m.surf(span(n), span(L), (u, v) => { const q = clamp(v * L, 0, L), i = Math.min(L - 1, q | 0), t = q - i; return [x + mixn(ys[i][1], ys[i + 1][1], t) * Math.cos(u * TAU), mixn(ys[i][0], ys[i + 1][0], t), z + mixn(ys[i][1], ys[i + 1][1], t) * Math.sin(u * TAU)]; }, (u, v) => rgb(ys[Math.min(L - 1, v * L | 0)][2]), part, { c: [x, (rings[0][0] + rings.at(-1)[0]) / 2, z], crisp: true }); };
  // Tufts of fur: little curved spikes lying mostly down the body
  const spike = (p, n, len, part, k = 0, down = .75) => { const d = norm([n[0], n[1] - down, n[2]]), s = norm([-n[2] || .01, 0, n[0]]), w = len * .3, c = l3(fur2, fur, .4 + k), t = p.map((v, i) => v + n[i] * len * .38 + d[i] * len), a = p.map((v, i) => v + s[i] * w - n[i] * .012), b = p.map((v, i) => v - s[i] * w - n[i] * .012); for (const [q, r0] of [[[a, b, t], 1], [[b, a, t], 1]]) for (const x of q) m.vert(x, n, x === t ? c.map(v => v * 1.45) : c, typeof part === 'function' ? part(p) : part, 0); };
  let sd = 5; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  // Torso, with what is left of his overalls
  const rows = span(26); m.surf(span(32), rows, (u, v) => bP(mixn(.36, 1.02, v), u * TAU), (u, v) => { const y = mixn(.36, 1.02, v), a = Math.cos(u * TAU), tear = .555 + .03 * Math.sin(u * 60) + (a > .55 ? .06 : 0); return y < tear ? rgb(DENIM) : a > .5 && y < .9 ? rgb(BELLY) : l3(fur2, fur, sm(.5, .9, y)); }, spine, { c: [0, .7, 0], crisp: true });
  { const pad = (a0, a1, b0, b1, off, col) => m.surf([0, .03, .12, .5, .88, .97, 1], [0, .02, .08, .3, .6, .92, 1], (u, v) => { const e = Math.min(1, Math.min(u, 1 - u) * 10, Math.min(v, 1 - v) * 14); return bP(mixn(b0, b1, v), mixn(a0, a1, u), mixn(-.008, off, Math.sqrt(e))); }, col, spine, { c: [0, .7, 0] }); pad(.42, .66, .58, .95, .014, DENIM); pad(-.3, .3, .5, .6, .02, '#8266dc'); m.lump(bP(.62, .54, .02), [.012, .02, .02], GOLD, 41, 1, 8); }
  for (let i = 0; i < 150; i++) { const y = .6 + rnd() * .36, a = .62 + rnd() * (TAU - 1.24), p = bP(y, a), q = bP(y, a, .1); spike(p, norm(q.map((v, k) => v - p[k])), .07 + rnd() * .05, spine, rnd() * .5); }
  // Head: heavy brow, underbite, the same gap in his teeth, and the beanie, which survived
  const HC = [.13, 1.05, 0], H = (a, e, off = 0) => { const d = [Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)], n = norm([d[0] / .17, d[1] / .15, d[2] / .175]); return [HC[0] + d[0] * .17 + n[0] * off, HC[1] + d[1] * .15 + n[1] * off, HC[2] + d[2] * .175 + n[2] * off]; };
  m.surf(span(24), span(16), (u, v) => H(u * TAU, (v - .5) * Math.PI), (u, v) => { const a = Math.cos(u * TAU); return a > .45 && v > .22 && v < .66 ? rgb(SKIN) : l3(fur2, fur, v); }, 42, { c: HC, crisp: true });
  m.lump([.215, .965, 0], [.125, .062, .145], FUR, 42, .85, 18).lump([.235, .985, 0], [.108, .036, .125], '#4a1626', 42, .85, 16);
  for (const [z, h] of [[-.105, .075], [-.06, .038], [.055, .038], [.105, .075]]) m.turn({ x: .315 - Math.abs(z) * .5, y: .985, z, pts: [[.019, 0], [.016, h * .5], [0, h]], seg: 9, color: CREAM, part: 42 });
  m.lump([.305, 1.03, 0], [.034, .028, .042], '#d9805a', 42, 1, 10);
  for (const s of [1, -1]) {
    m.lump(H(s * .36, .22, .004), [.016, .03, .042], '#ffe45a', 43, 1, 12, { glow: 1.1 }).lump(H(s * .33, .2, .02), [.008, .02, .011], INK, 43, 1, 8);
    m.pipe([H(s * .06, .3, .012), H(s * .34, .47, .02), H(s * .7, .62, .008)], [.02, .03, .014], FUR2, 42, 8); m.lump([.09, 1.06, s * .19], [.03, .05, .028], SKIN, 42, 1, 9);
    for (let i = 0; i < 9; i++) { const a = s * (.95 + i * .13), e = -.3 + (i % 3) * .3; spike(H(a, e), norm(H(a, e, .1).map((v, k) => v - H(a, e)[k])), .09, 42, rnd() * .4, .5); }
  }
  for (let i = 0; i < 22; i++) { const a = 1.6 + rnd() * 3.1, e = -.5 + rnd() * 1.1; spike(H(a, e), norm(H(a, e, .1).map((v, k) => v - H(a, e)[k])), .1, 42, rnd() * .4, .6); }
  m.surf(span(24), [0, .1, .3, .55, .8, 1], (u, v) => H(u * TAU + .785, mixn(.95, Math.PI / 2, v), .012 + .02 * v), (u, v) => rgb([ORANGE, '#22b8ac', GOLD, '#e8416a'][(u * 4 | 0) & 3]), 42, { c: HC, crisp: true }); m.surf(span(28), span(8), (u, v) => H(u * TAU, .95 + .08 * Math.sin(v * TAU), .012 + .012 * Math.cos(v * TAU)), CREAM, 42, { c: HC });
  m.turn({ x: HC[0], y: HC[1] + .175, pts: [[.012, 0], [.009, .06]], seg: 8, color: '#d5d8e6', part: 42 }).lump([HC[0], HC[1] + .245, 0], [.018, .015, .018], GOLD, 42, 1, 8);
  for (const s of [1, -1]) for (const f of [1, -1]) m.surf(span(8), [0, .5, 1], (u, v) => { const x = s * mixn(.01, .14, u), w = .026 * Math.sin(Math.PI * clamp(.16 + u * .74, 0, 1)), z = (v - .5) * 2 * w; return [HC[0] + x, HC[1] + .245 + z * s * .4, z]; }, s > 0 ? '#e8416a' : '#22b8ac', 42, { c: [HC[0] + s * .08, HC[1] + .245 - f * .04, 0] });
  for (const [s, bl, ba, BOOT] of [[1, BONE.legR, BONE.armR, '#8fd23c'], [-1, BONE.legL, BONE.armL, '#e8416a']]) {
    const z = s * BJ.hipZ, top = BJ.ankle + BJ.shin + BJ.thigh, knee = BJ.ankle + BJ.shin, F = 42 + bl;
    limb(0, z, [[top + .05, .05, DENIM], [top + .02, .115, DENIM], [top - .06, .125, DENIM], [knee + .02, .112, DENIM], [knee + .01, .1, FUR], [.2, .095, FUR], [.13, .09, FUR2], [.12, .06, FUR2]], p => 40 + bl + .999 * (1 - sm(knee - .06, knee + .06, p[1])), 18);
    m.lump([.06, .068, z], [.165, .066, .1], BOOT, F, .7, 18).lump([.063, .02, z], [.175, .02, .108], CREAM, F, .55, 18); limb(0, z, [[.15, .085, BOOT], [.07, .09, BOOT]], F, 14, 1);
    const az = s * BJ.shZ, el = BJ.shY - BJ.upper, wr = el - .22;
    m.lump([0, BJ.shY + .02, az], [.135, .13, .125], ORANGE, 40 + ba, 1, 16);
    limb(0, az, [[BJ.shY + .06, .1, CREAM], [BJ.shY + .01, .135, CREAM], [BJ.shY - .04, .13, ORANGE], [BJ.shY - .08, .125, CREAM], [BJ.shY - .12, .118, ORANGE], [BJ.shY - .15, .1, FUR], [el, .1, FUR], [el - .09, .135, FUR], [wr + .03, .118, FUR2], [wr, .1, FUR2], [wr - .01, .05, FUR2]], p => 40 + ba + .999 * (1 - sm(el - .06, el + .06, p[1])), 16, 2);
    const G = 41 + ba, h = BJ.shY - BJ.upper - BJ.fore; m.lump([.01, h + .01, az], [.105, .11, .095], SKIN, G, .8, 18); for (let i = 0; i < 4; i++) m.lump([.085, h + .055 - i * .043, az - s * .01], [.05, .026, .055], '#eda679', G, .9, 10); m.lump([.06, h + .07, az - s * .075], [.055, .035, .035], SKIN, G, 1, 10);
    for (let i = 0; i < 34; i++) { const a = rnd() * TAU, y = el - .16 + rnd() * .3, n = [Math.cos(a), 0, Math.sin(a)], r = y < el - .04 ? .122 : .095; spike([n[0] * r, y, az + n[2] * r], n, .07 + rnd() * .05, 40 + ba + .999 * (1 - sm(el - .06, el + .06, y)), rnd() * .5, 1.1); }
  }
  o.beast = m.done();

  // ---- The alien. Four legs, two claws, three eyes and no manners.
  m = new M(); const VIO = '#5b2fa6', DEEP = '#2f1a66', GLOW = '#5dffe0', MAG = '#d23fa8', TOOTH = '#fff3d0', BC = [0, .82, 0];
  const body = (a, e, off = 0) => { const k = 1 + .05 * Math.sin(a * 4 + e * 3), c = Math.cos(e), y = Math.sin(e); return [BC[0] + (.44 * k + off) * c * Math.cos(a), BC[1] + (.42 + off) * y + .05 * c * Math.cos(a), BC[2] + (.46 * k + off) * c * Math.sin(a)]; };
  m.surf(span(34), span(24), (u, v) => body(u * TAU, (v - .5) * Math.PI), (u, v) => { const f = Math.max(0, Math.cos(u * TAU)); return l3(l3(rgb(MAG), rgb(VIO), sm(.1, .5, v)), rgb(DEEP), sm(.55, 1, v) * (1 - f * .3)); }, 40, { c: BC });
  for (let i = 0; i < 26; i++) { const a = i * 2.4 + .9, e = -.1 + (i * 7 % 10) * .11; if (Math.cos(a) > .55 && e < .6) continue; const p = body(a, e, -.006), r = .022 + (i % 4) * .012; m.lump(p, [r, r, r], GLOW, 40, 1, 8, { glow: .85 }); }
  for (let i = 0; i < 7; i++) { const e = 1.35 - i * .3, p = body(Math.PI, e, -.01), q = body(Math.PI, e, .16 - i * .012); m.pipe([p, l3(p, q, .55), [q[0] - .05, q[1] + .03, q[2]]], [.06 - i * .004, .04, .004], MAG, 40, 7); }
  // Mouth: a dark gap in the front with teeth along both edges; the jaw is its own bone
  m.surf(span(20), [0, .3, .6, .85, 1], (u, v) => { const q = u * TAU; return body(.78 * v * Math.cos(q), -.12 + .26 * v * Math.sin(q), .008 + .03 * (1 - v * v) * -1 + .012); }, (u, v) => l3(rgb('#2a0a2c'), rgb('#7a1f4a'), v ** 3), 40, { c: BC });
  for (let i = 0; i < 9; i++) { const a = (i - 4) * .165, p = body(a, .1 - Math.abs(i - 4) * .025, .012), h = .1 - Math.abs(i - 4) * .008; m.pipe([p, [p[0] + .02, p[1] - h * .6, p[2]], [p[0] + .005, p[1] - h, p[2]]], [.026, .018, .003], TOOTH, 40, 7); }
  { const JC = [.12, .6, 0]; m.surf(span(24), span(14), (u, v) => { const a = u * TAU, b = (v - .5) * Math.PI; return [JC[0] + .37 * Math.cos(b) * Math.cos(a), JC[1] + .11 * Math.sin(b), JC[2] + .39 * Math.cos(b) * Math.sin(a)]; }, (u, v) => l3(rgb(MAG), rgb(VIO), v * .7), 41, { c: JC }); for (let i = 0; i < 8; i++) { const a = (i - 3.5) * .21, x = JC[0] + .35 * Math.cos(a), z = .37 * Math.sin(a); m.pipe([[x, .65, z], [x + .02, .71, z], [x + .01, .76, z]], [.026, .018, .003], TOOTH, 41, 7); } }
  for (const [z, x, y, r] of [[0, .16, 1.56, .12], [.24, .04, 1.42, .085], [-.24, .04, 1.42, .085]]) { m.pipe([[x * .3, 1.12, z * .6], [x * .2 - .04, 1.12 + (y - 1.12) * .5, z * .95], [x, y - r * .6, z]], [.06, .042, .036], VIO, 42, 9).lump([x, y, z], [r, r, r], '#fffbe0', 42, 1, 14, { glow: .12 }).lump([x + r * .62, y, z * .96], [r * .5, r * .62, r * .55], MAG, 42, 1, 12, { glow: .4 }).lump([x + r * .92, y, z * .95], [r * .22, r * .46, r * .18], INK, 42, 1, 10).lump([x - r * .1, y + r * .35, z], [r * 1.02, r * .82, r * 1.04], VIO, 42, 1, 14); }
  for (const [s, b] of [[1, 43], [-1, 45]]) { // arms and pincers
    const z = s * .46, y0 = .86, el = y0 - .36, wr = el - .34; limb(0, z, [[y0 + .05, .05, VIO], [y0, .095, VIO], [y0 - .14, .075, MAG], [y0 - .17, .078, VIO], [el, .07, VIO], [el - .14, .085, MAG], [el - .17, .088, VIO], [wr, .1, DEEP], [wr - .02, .06, DEEP]], p => b + .999 * (1 - sm(el - .06, el + .06, p[1])), 14, 2);
    for (const [q, l] of [[1, 1], [-1, .82]]) m.pipe([[q * .02, wr + .02, z], [q * .15 * l, wr - .1, z], [q * .16 * l, wr - .25 * l, z], [q * .02, wr - .36 * l, z]], [.075, .085, .06, .006], v => l3(rgb(MAG), rgb(TOOTH), sm(.3, 1, v)), b + 1, 10); }
  for (let i = 0; i < 4; i++) { const a = LEG[i], x = Math.cos(a) * .27, z = Math.sin(a) * .3, y0 = .6, kn = y0 - .36, ft = kn - .42; limb(x, z, [[y0 + .06, .06, VIO], [y0, .12, VIO], [kn + .1, .09, MAG], [kn + .06, .092, VIO], [kn - .1, .075, VIO], [kn - .16, .076, MAG], [kn - .2, .068, DEEP], [ft + .05, .06, DEEP], [ft + .02, .1, DEEP], [ft - .02, .11, GLOW], [ft - .04, .02, GLOW]], p => 47 + i * 2 + .999 * (1 - sm(kn - .07, kn + .07, p[1])), 12, 2); }
  o.alien = m.done();

  // What it leaves on your machines
  m = new M(); const goo = rgb('#5fe8a8'); m.surf(span(26), [0, .2, .45, .7, .88, 1], (u, v) => { const a = u * TAU, dr = .5 + .5 * Math.sin(a * 5 + 1) * Math.sin(a * 3), r = [0, .22, .42, .52, .555, .545][Math.round(v * 5)] ?? .5 * v; const R = .56 * Math.sin(Math.min(1, v * 1.15) * 1.57), sq = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) ** .7; return [R * Math.cos(a) * sq, 1.08 - .1 * v * v - Math.max(0, v - .68) * (1 + 2.1 * dr), R * Math.sin(a) * sq]; }, (u, v) => goo.map(x => x * (1.15 - v * .45)), 0, { c: [0, .6, 0], glow: .22 });
  for (const [x, z, r] of [[.2, .1, .1], [-.18, .22, .075], [-.05, -.24, .12], [.3, -.26, .06]]) m.lump([x, 1.06, z], [r, r * .8, r], goo.map(v => v * 1.1), 0, 1, 9, { glow: .3 }); o.goo = m.done();
  return o;
}

const LEG = [.75, -.75, 2.4, -2.4];
export class AlienRig {
  constructor() { this.m = new Float32Array(BONES * 16); this.reset(); }
  reset() { Object.assign(this, { ph: 0, t: 0, v: 0, y: null, jaw: .1, hr: [.34, .7, .44], hl: [.34, .7, -.44], tilt: 0, foot: LEG.map(() => 0) }); }
  // o: x, y, z, a, v, floor(x, y, z), pose: walk, chew, swat, hurt, flung. Sizes are in model units.
  update(dt, o) {
    this.t += dt; const e = r => 1 - Math.exp(-dt * r), t = this.t, put = (b, m) => this.m.set(m, b * 16); this.v += (o.v - this.v) * e(8); const go = sm(.05, .5, this.v), fl = o.pose === 'flung'; this.ph = (this.ph + dt * (.5 + this.v * 1.5)) % 1; this.y = o.y;
    const J0 = { chew: .2 + .2 * Math.abs(Math.sin(t * 9)), swat: .34, hurt: .36, flung: .42, roar: .42 }[o.pose] ?? .08 + .05 * Math.sin(t * 2); this.jaw += (J0 - this.jaw) * e(18);
    const tl = { hurt: .35, swat: -.22, chew: -.16 }[o.pose] ?? 0; this.tilt += (tl - this.tilt) * e(12);
    const body = chain(T(0, Math.sin(this.ph * TAU * 2) * .03 * go + Math.sin(t * 2.2) * .015 + (o.pose === 'chew' ? -.08 + Math.sin(t * 9) * .02 : 0), 0), T(0, .6, 0), pitch(this.tilt), roll(Math.sin(this.ph * TAU) * .05 * go), T(0, -.6, 0)); put(0, body);
    put(1, chain(body, T(-.1, .68, 0), pitch(-this.jaw), T(.1, -.68, 0))); put(2, chain(body, T(0, 1.12, 0), pitch(Math.sin(t * 1.7) * .08), roll(Math.sin(t * 2.3) * .1), T(0, -1.12, 0)));
    const at = (m, p) => [0, 1, 2].map(i => m[i] * p[0] + m[4 + i] * p[1] + m[8 + i] * p[2] + m[12 + i]);
    const A = { chew: [.62, .55 + .1 * Math.sin(t * 9), .2], swat: [.68, .75, .1], hurt: [-.1, 1.25, .8], flung: [-.2, 1.3 + .2 * Math.sin(t * 20), .85], roar: [.1, 1.4, .8] }[o.pose] || [.45, .72 + .06 * Math.sin(t * 2.4), .42];
    [this.hr, this.hl].forEach((h, i) => { const s = i ? -1 : 1, q = o.pose === 'swat' && i ? [.3, .7, .5] : A; for (let k = 0; k < 3; k++) h[k] += (q[k] * (k === 2 ? s : 1) - h[k]) * e(o.pose === 'swat' ? 20 : 9); const top = at(body, [0, .86, s * .46]), r = bend(top, at(body, h), .36, .34, norm([-.3, .4, s])), d1 = norm(r.mid.map((v, k) => v - top[k])), d2 = norm(r.end.map((v, k) => v - r.mid[k])), hi = r.h.map(v => v); put(3 + i * 2, hang(top, d1, hi, [0, .86, s * .46])); put(4 + i * 2, hang(r.mid, d2, hi, [0, .5, s * .46])); });
    const c = Math.cos(o.a), sn = Math.sin(o.a);
    LEG.forEach((a, i) => { const p = (this.ph + (i === 0 || i === 3 ? 0 : .5)) % 1, sw = p > .5, q = sw ? (p - .5) * 2 : p * 2, st = .2 * Math.min(1, this.v), x = Math.cos(a) * .55 + (sw ? mixn(-st, st, q) : mixn(st, -st, q)) * go, z = Math.sin(a) * .56; let g = 0; if (!fl && o.floor) { const h = o.floor(o.x + x * c - z * sn, o.y + .1, o.z + x * sn + z * c); g = h === null ? 0 : clamp(h - o.y, -.35, .4); } this.foot[i] += (g - this.foot[i]) * e(20);
      const top = at(body, [Math.cos(a) * .27, .6, Math.sin(a) * .3]), to = fl ? [Math.cos(a + t * 9) * .6, .2 + .25 * Math.sin(t * 17 + i), Math.sin(a + t * 9) * .6] : [x, .05 + this.foot[i] + (sw ? Math.sin(q * Math.PI) * .2 * go : 0), z], r = bend(top, to, .36, .42, norm([Math.cos(a), 1.2, Math.sin(a)])), d1 = norm(r.mid.map((v, k) => v - top[k])), d2 = norm(r.end.map((v, k) => v - r.mid[k])); put(7 + i * 2, hang(top, d1, r.h, [Math.cos(a) * .27, .6, Math.sin(a) * .3])); put(8 + i * 2, hang(r.mid, d2, r.h, [Math.cos(a) * .27, .24, Math.sin(a) * .3])); });
    return this;
  }
}
