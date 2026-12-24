// Every model in the game, built in code. One block is one unit; models face +X and sit with
// their base at y = 0, centred on x = 0, z = 0.
// Vertex: position 3, normal 3, colour 3, part, glow. "part" picks a motion in the vertex shader:
//  1 spin on Y and bob   2 turbine blades   3 press up and down   4 belt surface   5 slow float
//  6 flame   7, 8 legs   9 glow only while working   10, 11 belt surface in a corner
//  12 sways in the wind and shrinks away with distance (grass)   13 plant: glows at night, dissolves
//  under the drone   14, 15 wings   16 flag cloth   17, 18 small arms   19 glass   20, 21 arms
//  22, 23 small legs   24 propeller

const lin = c => { c /= 255; return c <= .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); };
export const rgb = h => [1, 3, 5].map(i => lin(parseInt(h.slice(i, i + 2), 16)));
const asRgb = c => typeof c === 'string' ? rgb(c) : c;
const TAU = Math.PI * 2;
const unit = n => { const l = Math.hypot(n[0], n[1], n[2]) || 1; return [n[0] / l, n[1] / l, n[2] / l]; };
const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

class M {
  constructor() { this.v = []; }
  vert(p, n, c, part, glow) { this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], part, glow); }
  tri(a, b, c, col, part = 0, glow = 0) {
    const u = b.map((q, i) => q - a[i]), w = c.map((q, i) => q - a[i]);
    const n = unit([u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]);
    for (const p of [a, b, c]) this.vert(p, n, col, part, glow);
  }
  quad(a, b, c, d, ...r) { this.tri(a, b, c, ...r); this.tri(a, c, d, ...r); return this; }
  // Box with cut edges so every corner catches light. (x, z) is the centre, y the base.
  box(x, y, z, sx, sy, sz, color, part = 0, glow = 0, cut = .035) {
    const col = asRgb(color), hx = sx / 2, hy = sy / 2, hz = sz / 2, k = Math.min(cut, hx * .5, hy * .5, hz * .5), ext = [hx, hy, hz], o = [x, y + hy, z];
    const P = (a, s, u, su, v, sv) => { const p = [0, 0, 0]; p[a] = s * ext[a]; p[u] = su * (ext[u] - k); p[v] = sv * (ext[v] - k); return p.map((q, i) => q + o[i]); };
    for (let a = 0; a < 3; a++) {
      const u = (a + 1) % 3, v = (a + 2) % 3;
      for (const s of [1, -1]) {
        const q = [P(a, s, u, -1, v, -1), P(a, s, u, 1, v, -1), P(a, s, u, 1, v, 1), P(a, s, u, -1, v, 1)];
        s > 0 ? this.quad(...q, col, part, glow) : this.quad(q[3], q[2], q[1], q[0], col, part, glow);
        for (const t of [1, -1]) {
          const e = [P(a, s, u, t, v, -1), P(u, t, v, -1, a, s), P(u, t, v, 1, a, s), P(a, s, u, t, v, 1)];
          s * t > 0 ? this.quad(...e, col, part, glow) : this.quad(e[3], e[2], e[1], e[0], col, part, glow);
        }
      }
    }
    for (const s of [1, -1]) for (const t of [1, -1]) for (const r of [1, -1]) {
      const a = P(0, s, 1, t, 2, r), b = P(1, t, 2, r, 0, s), c = P(2, r, 0, s, 1, t);
      s * t * r > 0 ? this.tri(a, b, c, col, part, glow) : this.tri(c, b, a, col, part, glow);
    }
    return this;
  }
  // Plain box, for small parts that appear in large numbers.
  slab(x, y, z, sx, sy, sz, color, part = 0, glow = 0) {
    const c = asRgb(color), a = [x - sx / 2, y, z - sz / 2], b = [x + sx / 2, y + sy, z + sz / 2], P = (i, j, k) => [i ? b[0] : a[0], j ? b[1] : a[1], k ? b[2] : a[2]];
    for (const q of [[[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]], [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]]]) this.quad(...q.map(p => P(...p)), c, part, glow);
    return this;
  }
  // Spin a profile of [radius, height] points around an axis. Smooth unless told otherwise.
  // color: hex, or a function (ring, segment, segments) => hex. bend: height => sideways offset.
  turn(o) {
    const { x = 0, y = 0, z = 0, pts, seg = 16, color, part = 0, glow = 0, axis = 'y', smooth = true, bend, start = 0, sx = 1, sz = 1 } = o;
    const pos = ([r, h], i) => { const a = start + i / seg * TAU, c = Math.cos(a), s = Math.sin(a), b = bend ? bend(h) : [0, 0]; return axis === 'x' ? [x + h, y + c * r, z + s * r] : [x + c * r * sx + b[0], y + h, z - s * r * sz + b[1]]; };
    const nrm = (p, i) => { const a = start + i / seg * TAU, q = pts[Math.max(0, p - 1)], w = pts[Math.min(pts.length - 1, p + 1)], nr = w[1] - q[1], nh = q[0] - w[0], c = Math.cos(a), s = Math.sin(a); return unit(axis === 'x' ? [nh, c * nr, s * nr] : [c * nr / sx, nh, -s * nr / sz]); };
    for (let p = 0; p < pts.length - 1; p++) for (let i = 0; i < seg; i++) {
      const A = pos(pts[p], i), Bb = pos(pts[p], i + 1), C = pos(pts[p + 1], i + 1), D = pos(pts[p + 1], i), col = asRgb(typeof color === 'function' ? color(p, i, seg) : color);
      if (smooth) {
        const a = nrm(p, i), b = nrm(p, i + 1), c = nrm(p + 1, i + 1), d = nrm(p + 1, i);
        if (pts[p][0] > .001) { this.vert(A, a, col, part, glow); this.vert(Bb, b, col, part, glow); this.vert(C, c, col, part, glow); }
        if (pts[p + 1][0] > .001) { this.vert(A, a, col, part, glow); this.vert(C, c, col, part, glow); this.vert(D, d, col, part, glow); }
      } else { if (pts[p][0] > .001) this.tri(A, Bb, C, col, part, glow); if (pts[p + 1][0] > .001) this.tri(A, C, D, col, part, glow); }
    }
    return this;
  }
  tube(x, y, z, r, h, color, part = 0, glow = 0, axis = 'y', seg = 10) { return this.turn({ x, y, z, pts: [[0, 0], [r, 0], [r, .0001], [r, h], [r, h + .0001], [0, h + .0002]], seg, color, part, glow, axis, smooth: false }); }
  blob(x, y, z, r, sy, color, part = 0, glow = 0, seg = 10, rings = 5, top) {
    const pts = []; for (let i = 0; i <= rings; i++) { const a = -Math.PI / 2 + i / rings * Math.PI; pts.push([Math.max(0, Math.cos(a) * r), Math.sin(a) * r * sy]); }
    pts[0][0] = pts[rings][0] = 0; const c = asRgb(color), t = top && asRgb(top);
    return this.turn({ x, y, z, pts, seg, color: t ? p => lerp(c, t, p / (rings - 1)) : () => c, part, glow });
  }
  // Five-pointed star lying in the plane given by centre, outward normal and up.
  star(c, n, up, r, color, part = 0, glow = 0) {
    const col = asRgb(color), s = unit([up[1] * n[2] - up[2] * n[1], up[2] * n[0] - up[0] * n[2], up[0] * n[1] - up[1] * n[0]]), P = i => { const a = i / 10 * TAU, k = i % 2 ? r * .4 : r; return c.map((v, q) => v + s[q] * Math.sin(a) * k + up[q] * Math.cos(a) * k); };
    for (let i = 0; i < 10; i++) { const a = P(i), b = P(i + 1); for (const p of [c, b, a]) this.vert(p, n, col, part, glow); }
    return this;
  }
  done() { return new Float32Array(this.v); }
}

const SHELL = '#ece6d8', BASE = '#3b3947', DARK = '#26242f', STEEL = '#8d93a5', LIGHT = '#c5cbd8';
const RED = '#e0322f', GOLD = '#ffb01f', BLUE = '#3a63e8', GREEN = '#35c280', PINK = '#ff5fa2', GLASS = '#7fd8ff';
const FLAG_RED = '#c8283a', FLAG_BLUE = '#243f8f', WHITE = '#f6f3ea';

function belt(turn) {
  const m = new M(), part = turn < 0 ? 10 : turn > 0 ? 11 : 4;
  m.slab(0, .03, 0, 1, .12, .84, BASE);
  const c = rgb('#54515f');
  m.quad([-.5, .175, .4], [.5, .175, .4], [.5, .175, -.4], [-.5, .175, -.4], c, part, 0);
  if (!turn) for (const s of [1, -1]) { m.box(0, .06, s * .44, 1, .2, .1, SHELL, 0, 0, .025); for (const x of [-.25, .25]) m.slab(x, 0, s * .44, .1, .08, .13, DARK).slab(x, .12, s * .492, .06, .06, .02, GOLD); }
  else {
    const s = turn < 0 ? -1 : 1;
    m.box(0, .06, -s * .44, 1, .2, .1, SHELL, 0, 0, .025).box(-.45, .06, 0, .1, .2, .94, SHELL, 0, 0, .025).box(.44, .06, s * .44, .12, .22, .12, SHELL, 0, 0, .025);
    m.slab(0, 0, -s * .44, .1, .08, .13, DARK).slab(-.45, 0, 0, .13, .08, .1, DARK);
  }
  return m.done();
}

// The hat. y is where the brim sits, r the crown radius.
function hat(m, x, y, z, r, h) {
  m.turn({ x, y, z, pts: [[r * .8, -.02 * r], [r * 1.55, .02 * r], [r * 1.86, .2 * r], [r * 1.8, .25 * r], [r * 1.5, .12 * r], [r * .98, .1 * r]], seg: 28, color: WHITE });
  m.turn({ x, y, z, pts: [[r, .08 * r], [r * 1.005, .08 * r + h * .3]], seg: 28, color: FLAG_BLUE });
  m.turn({ x, y, z, pts: [[r * 1.005, .08 * r + h * .3], [r * 1.03, .08 * r + h * .65], [r * 1.1, .08 * r + h]], seg: 28, color: (p, i) => (i >> 1) % 2 ? WHITE : FLAG_RED });
  m.turn({ x, y, z, pts: [[r * 1.1, .08 * r + h], [r * 1.05, .08 * r + h + .05 * r], [0, .08 * r + h + .07 * r]], seg: 28, color: WHITE });
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + .2, n = [Math.cos(a), 0, Math.sin(a)]; m.star([x + n[0] * r * 1.02, y + .08 * r + h * .15, z + n[2] * r * 1.02], n, [0, 1, 0], h * .115, WHITE, 0, .15); }
}

export function buildModels() {
  const o = {};
  o.belt = belt(0); o.beltL = belt(-1); o.beltR = belt(1);

  let m = new M();
  for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { m.box(a * .38, 0, b * .38, .13, .95, .13, BASE).box(a * .39, 0, b * .39, .22, .07, .22, STEEL, 0, 0, .02); m.tube(a * .38, .3, b * .38, .09, .3, LIGHT); }
  m.box(0, .72, 0, .96, .2, .96, RED).box(0, .9, 0, .6, .34, .6, SHELL).tube(0, 1.24, 0, .17, .12, BASE, 0, 0, 'y', 14).tube(0, 1.34, 0, .06, .08, GOLD, 9, 1);
  for (const s of [1, -1]) { for (let i = 0; i < 4; i++) m.slab(-.17 + i * .115, .98, s * .305, .06, .18, .02, DARK); for (let i = -2; i < 3; i++) m.slab(i * .19, .77, s * .485, .09, .09, .02, i % 2 ? WHITE : GOLD); }
  m.tube(-.34, .92, .34, .05, .36, STEEL).tube(-.34, .92, -.34, .05, .28, STEEL).tube(-.34, 1.2, -.05, .035, .3, LIGHT, 0, 0, 'x', 8);
  m.turn({ y: .02, pts: [[0, -.12], [.08, .06], [.24, .2], [.17, .25], [.28, .4], [.2, .45], [.3, .6], [.22, .66], [.28, .74]], seg: 12, color: p => p % 2 ? '#c3c8d6' : STEEL, part: 1, smooth: false });
  m.box(.4, .1, 0, .26, .3, .42, SHELL).box(.5, .2, 0, .08, .12, .26, GOLD, 9, .7).slab(.4, .41, 0, .18, .03, .3, BASE);
  o.drill = m.done();

  m = new M();
  m.box(0, 0, 0, .98, .28, .98, BASE).box(-.03, .27, 0, .82, .62, .84, SHELL).box(-.03, .86, 0, .7, .12, .7, GOLD).box(-.03, .5, 0, .86, .07, .88, STEEL, 0, 0, .02);
  m.turn({ x: .37, y: .53, z: 0, pts: [[.25, 0], [.27, .05], [.25, .1], [.19, .1]], seg: 16, color: STEEL, axis: 'x' }).tube(.39, .53, 0, .19, .05, '#ff7a1c', 9, 1.1, 'x', 16);
  for (let i = -1; i < 2; i++) m.slab(.46, .44 + i * .0, i * .11, .02, .2, .025, DARK); m.box(.44, .16, 0, .12, .12, .56, DARK);
  m.turn({ x: -.22, y: .94, z: -.18, pts: [[.17, 0], [.13, .06], [.13, .5], [.17, .52], [.17, .62], [.09, .62], [.09, .5]], seg: 14, color: p => p < 2 ? STEEL : p < 4 ? RED : BASE });
  m.tube(-.22, .96, .2, .1, .24, LIGHT).turn({ x: -.22, y: 1.2, z: .2, pts: [[.1, 0], [.07, .06], [0, .08]], seg: 10, color: LIGHT });
  for (const s of [1, -1]) { m.tube(-.3, .36, s * .44, .045, .5, STEEL, 0, 0, 'x', 8); for (const x of [-.36, .28]) for (const y of [.36, .76]) m.slab(x, y, s * .425, .05, .05, .03, DARK); m.slab(-.03, .64, s * .425, .24, .14, .02, DARK).slab(-.03, .67, s * .436, .06, .05, .02, GREEN, 9, 1); }
  m.box(-.46, .1, 0, .08, .24, .5, DARK);
  o.smelter = m.done();

  m = new M();
  m.box(0, 0, 0, .98, .32, .98, BASE).box(0, .3, 0, .92, .09, .92, BLUE);
  for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { m.box(a * .39, .38, b * .39, .09, .7, .09, SHELL); m.slab(a * .39, .5, b * .39, .11, .06, .11, BLUE); }
  m.box(0, 1.04, 0, .92, .14, .92, SHELL).box(0, 1.16, 0, .5, .08, .5, BASE).tube(.22, 1.2, .22, .05, .14, RED, 9, 1).tube(-.2, 1.24, -.16, .07, .12, LIGHT);
  m.tube(0, .72, 0, .1, .34, LIGHT).box(0, .62, 0, .3, .2, .3, STEEL, 3).tube(0, .52, 0, .06, .12, GOLD, 3).box(0, .58, 0, .46, .06, .46, BLUE, 3);
  for (const s of [1, -1]) { m.slab(s * .2, .8, 0, .05, .05, .72, STEEL); m.slab(0, .12, s * .492, .3, .12, .02, GLASS, 9, .9); for (const x of [-.35, .35]) m.slab(x, .15, s * .492, .08, .08, .02, GOLD); }
  m.box(0, .385, 0, .44, .05, .44, GLASS, 9, .8).box(.47, .1, 0, .06, .18, .4, GOLD);
  o.assembler = m.done();

  m = new M();
  m.box(0, .04, 0, .9, .84, .9, '#c9a878');
  for (let i = 0; i < 5; i++) for (const s of [1, -1]) { m.slab(-.32 + i * .16, .1, s * .455, .13, .72, .02, i % 2 ? '#d3b586' : '#bf9d6b'); m.slab(s * .455, .1, -.32 + i * .16, .02, .72, .13, i % 2 ? '#d3b586' : '#bf9d6b'); }
  m.box(0, .02, 0, .98, .12, .98, BASE).box(0, .76, 0, .98, .12, .98, BASE); for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) m.box(a * .45, .02, b * .45, .1, .86, .1, BASE, 0, 0, .02);
  m.box(0, .88, 0, .8, .05, .8, SHELL).star([0, .935, 0], [0, 1, 0], [1, 0, 0], .26, FLAG_BLUE).box(.47, .34, 0, .08, .24, .38, GOLD);
  o.crate = m.done();

  m = new M();
  m.box(0, 0, 0, .98, .2, .98, BASE).box(0, .18, 0, .9, .32, .9, PINK).box(0, .48, 0, .6, .1, .6, SHELL).turn({ y: .57, pts: [[.2, 0], [.18, .07], [0, .1]], seg: 16, color: GOLD });
  for (const [x, z, a, b] of [[.45, 0, .1, .34], [0, .45, .34, .1], [0, -.45, .34, .1]]) m.box(x, .22, z, a, .18, b, GOLD).slab(x * 1.12, .26, z * 1.12, a * .8, .1, b * .8, DARK);
  for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) m.tube(a * .37, .49, b * .37, .05, .04, LIGHT);
  o.splitter = m.done();

  m = new M();
  m.box(0, 0, 0, .52, .1, .52, BASE).tube(0, .08, 0, .08, .5, STEEL).turn({ y: .5, pts: [[.08, 0], [.13, .05], [.08, .12]], seg: 10, color: LIGHT });
  { const c = rgb('#1f3f9e'), e = rgb(SHELL), h = .64, t = .2, r = .49;
    const q = [[-r, h + t, r], [r, h - t, r], [r, h - t, -r], [-r, h + t, -r]], d = q.map(p => [p[0], p[1] - .06, p[2]]);
    m.quad(...q, e); m.quad(d[3], d[2], d[1], d[0], rgb(BASE)); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; m.quad(q[i], d[i], d[j], q[j], e); }
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const f = (u, v) => { const x = -r + .035 + (i + u * .9) * .232, z = r - .035 - (j + v * .9) * .232; return [x, h - x / r * t + .01, z]; }; m.quad(f(0, 0), f(1, 0), f(1, 1), f(0, 1), (i + j) % 2 ? c : rgb('#2a52c4'), 0, .1); } }
  o.solar = m.done();

  m = new M();
  m.turn({ pts: [[.42, 0], [.4, .14], [.26, .2]], seg: 14, color: BASE }).turn({ y: .1, pts: [[.16, 0], [.12, .5], [.07, 3.1]], seg: 14, color: (p, i) => SHELL }).turn({ y: 1.2, pts: [[.125, 0], [.118, .22]], seg: 14, color: RED });
  m.turn({ x: -.3, y: 3.23, z: 0, pts: [[0, 0], [.13, .06], [.16, .3], [.13, .54], [.11, .56]], seg: 14, color: SHELL, axis: 'x' }).slab(-.26, 3.36, 0, .2, .16, .03, RED);
  m.turn({ x: .26, y: 3.23, z: 0, pts: [[.14, 0], [.12, .1], [.05, .2], [0, .22]], seg: 14, color: RED, part: 2, axis: 'x' });
  for (let i = 0; i < 3; i++) {
    const a = i * 2.0944, c = Math.cos(a), s = Math.sin(a), y = 3.23, p = (r, w, x) => [x, y + c * r - s * w, s * r + c * w], K = [[.08, -.05, .07], [.45, -.1, .13], [1.0, -.07, .08], [1.55, -.02, .03]];
    for (let k = 0; k < 3; k++) { const [r0, a0, b0] = K[k], [r1, a1, b1] = K[k + 1], col = rgb(k === 2 ? RED : WHITE), f = [p(r0, a0, .31), p(r0, b0, .35), p(r1, b1, .34), p(r1, a1, .32)]; m.quad(...f, col, 2); m.quad(f[3], f[2], f[1], f[0], col, 2); }
  }
  o.wind = m.done();

  // ---- The ship ----------------------------------------------------------------------------
  m = new M();
  const hull = [[.6, .5], [1.0, .6], [1.24, 1.0], [1.34, 1.6], [1.4, 2.4], [1.38, 3.1], [1.28, 3.8], [1.08, 4.45], [.96, 4.75]];
  m.turn({ pts: hull, seg: 32, color: p => p === 0 ? BASE : WHITE });
  const at = h => { for (let i = 0; i < hull.length - 1; i++) if (h <= hull[i + 1][1]) { const t = (h - hull[i][1]) / (hull[i + 1][1] - hull[i][1]); return hull[i][0] + (hull[i + 1][0] - hull[i][0]) * t; } return 1; };
  for (const [h, w, c] of [[1.42, .05, '#c9c4b8'], [2.62, .2, FLAG_RED], [2.9, .07, FLAG_BLUE], [3.55, .04, '#c9c4b8'], [4.3, .04, '#c9c4b8']]) m.turn({ pts: [[at(h) + .002, h], [at(h) + .022, h + .012], [at(h + w) + .022, h + w - .012], [at(h + w) + .002, h + w]], seg: 32, color: c });
  for (let i = 0; i < 32; i++) { const a = i / 32 * TAU, r = at(2.5) + .012; m.slab(Math.cos(a) * r, 2.5, Math.sin(a) * r, .045, .045, .045, '#b9b4a8'); }
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + .13, n = [Math.cos(a), 0, Math.sin(a)], r = at(3.2) + .018; m.star([n[0] * r, 3.2, n[2] * r], n, [0, 1, 0], .11, FLAG_BLUE); }
  hat(m, 0, 4.72, 0, .98, 2.5);
  m.tube(0, 7.3, 0, .03, .75, STEEL).blob(0, 8.1, 0, .09, 1, '#ff5a4a', 0, 1.2, 10, 5);
  // Engine bell and piping
  m.turn({ pts: [[.62, .02], [.66, .03], [.56, .2], [.4, .42], [.36, .6]], seg: 24, color: p => p === 0 ? STEEL : DARK }).turn({ pts: [[.36, .6], [.5, .06], [.6, .03]], seg: 24, color: '#5a3a30' }).turn({ pts: [[.53, .22], [.58, .24], [.55, .29], [.5, .29]], seg: 24, color: STEEL });
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + .5; m.tube(Math.cos(a) * .72, .3, Math.sin(a) * .72, .05, .35, STEEL, 0, 0, 'y', 8); }
  for (let i = 0; i < 4; i++) {
    const a = i * 1.5708 + .7854, c = Math.cos(a), s = Math.sin(a), P = (r, y, w) => [c * r - s * w, y, s * r + c * w], pr = [[1.18, 2.35], [1.5, 1.9], [1.82, 1.2], [1.95, .45], [1.92, 0], [1.6, 0], [1.42, .45], [1.12, .95]], K = r => .1 - (r - 1.1) * .05;
    for (const w of [1, -1]) for (let j = 1; j < pr.length - 1; j++) { const q = pr[j], r = pr[j + 1], col = rgb(j < 3 ? FLAG_RED : j === 3 ? '#a81f30' : FLAG_RED), t = [P(...pr[0], w * K(pr[0][0])), P(...q, w * K(q[0])), P(...r, w * K(r[0]))]; w > 0 ? m.tri(t[0], t[2], t[1], col) : m.tri(...t, col); }
    for (let j = 0; j < pr.length; j++) { const q = pr[j], r = pr[(j + 1) % pr.length]; m.quad(P(...q, -K(q[0])), P(...q, K(q[0])), P(...r, K(r[0])), P(...r, -K(r[0])), rgb('#8f1b2b')); }
    for (const w of [1, -1]) m.star(P(1.62, .95, w * .1), [-s * w, 0, c * w], [0, 1, 0], .2, WHITE);
    const [fx, , fz] = P(1.78, 0, 0); m.turn({ x: fx, z: fz, pts: [[.24, 0], [.24, .05], [.1, .1]], seg: 12, color: STEEL });
  }
  for (let i = 0; i < 4; i++) { // cargo hatches, where belts deliver
    const a = i * 1.5708, f = (x, z) => [Math.cos(a) * x - Math.sin(a) * z, Math.sin(a) * x + Math.cos(a) * z], w = i % 2, B2 = (x, y, z, sx, sy, sz, ...r) => { const [q, t] = f(x, z); m.box(q, y, t, w ? sz : sx, sy, w ? sx : sz, ...r); };
    B2(1.2, .42, 0, .42, .8, .76, BASE); B2(1.4, .54, 0, .06, .5, .5, GOLD, 0, .25); B2(1.42, 1.08, 0, .1, .06, .7, RED); for (const z of [-.31, .31]) B2(1.42, .5, z, .05, .58, .07, STEEL, 0, 0, .01); B2(1.44, .4, 0, .16, .05, .6, STEEL, 0, 0, .01);
  }
  m.turn({ x: 1.16, y: 3.75, z: 0, pts: [[.46, 0], [.48, .1], [.44, .2], [.34, .23]], seg: 24, color: STEEL, axis: 'x' }).turn({ x: 1.16, y: 3.75, z: 0, pts: [[.34, .19], [.2, .26], [0, .29]], seg: 24, color: GLASS, axis: 'x', glow: .7 });
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; m.slab(1.36, 3.73 + Math.cos(a) * .41, Math.sin(a) * .41, .05, .05, .05, DARK); }
  for (let i = 0; i < 9; i++) { const y = 1.25 + i * .27, r = at(y) + .07; m.slab(0, y, r, .3, .035, .035, STEEL); if (i < 8) for (const s of [-1, 1]) m.slab(s * .15, y, r - .01, .035, .27, .035, STEEL); }
  for (const s of [1, -1]) for (const y of [3.3, 3.42]) m.turn({ x: -at(3.3) - .02, y, z: s * .3, pts: [[.05, 0], [.07, -.1]], seg: 8, color: DARK, axis: 'x' });
  o.ship = m.done();
  o.flame = new M().turn({ pts: [[.45, 0], [.55, -.6], [.25, -2.2], [0, -3.4]], seg: 14, color: p => ['#fff3c9', '#ffc34d', '#ff6a2a'][p], part: 6, glow: 1.6, smooth: false }).done();
  { const f = new M(), a = new M().turn({ pts: [[.45, 0], [.55, -.6], [.25, -2.2], [0, -3.4]], seg: 14, color: p => ['#fff3c9', '#ffc34d', '#ff6a2a'][p], part: 6, glow: 1.6, smooth: false }).v; for (let i = 0; i < a.length; i += 33) for (const k of [0, 2, 1]) for (let q = 0; q < 11; q++) f.v.push(a[i + k * 11 + q]); o.flame = f.done(); }

  // Planted at every landing site.
  m = new M();
  m.turn({ pts: [[.22, 0], [.2, .08], [.06, .12]], seg: 12, color: STEEL }).tube(0, .1, 0, .035, 3.5, LIGHT).blob(0, 3.68, 0, .08, 1, GOLD);
  { const nx = 14, ny = 13, wd = 1.75, ht = 1.05, P = (i, j) => [.04 + i / nx * wd, 3.55 - j / ny * ht, 0];
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const c = rgb(i < 6 && j < 7 ? FLAG_BLUE : j % 2 ? WHITE : FLAG_RED), q = [P(i, j + 1), P(i + 1, j + 1), P(i + 1, j), P(i, j)]; m.quad(...q, c, 16); m.quad(q[3], q[2], q[1], q[0], c, 16); }
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) for (const s of [1, -1]) m.star([.15 + i * .17, 3.45 - j * .17, s * .006], [0, 0, s], [0, 1, 0], .055, WHITE, 16); }
  o.flag = m.done();

  m = new M();
  m.turn({ y: 1.15, pts: [[0, -.62], [.42, 0], [0, .62]], seg: 6, color: '#d7a6ff', part: 5, glow: 1.1, smooth: false });
  for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, r = .8 + (i % 2) * .08; m.box(Math.cos(a) * r, 1.08 + (i % 4 === 0 ? .04 : 0), Math.sin(a) * r, .12, .14, .12, i % 4 ? '#f7e9ff' : '#b06bff', 5, .8); }
  m.turn({ pts: [[.62, 0], [.55, .1], [.42, .14], [.34, .3], [.2, .34], [0, .3]], seg: 8, color: '#6a6390', smooth: false });
  o.relic = m.done();

  // The traveller, hat and all.
  m = new M();
  m.box(0, .62, 0, .34, .56, .46, WHITE, 0, 0, .08).box(0, .62, 0, .36, .09, .48, FLAG_BLUE, 0, 0, .02).box(-.26, .66, 0, .22, .5, .4, LIGHT, 0, 0, .05).blob(.03, 1.38, 0, .27, 1, SHELL, 0, 0, 16, 8).turn({ x: .12, y: 1.38, z: 0, pts: [[.2, 0], [.19, .1], [.12, .16], [0, .19]], seg: 14, color: '#2c4a8f', axis: 'x', glow: .15 });
  m.star([.182, .98, 0], [1, 0, 0], [0, 1, 0], .1, FLAG_RED); hat(m, 0, 1.6, 0, .2, .46);
  for (const [z, p] of [[.12, 7], [-.12, 8]]) m.box(0, .1, z, .18, .54, .16, FLAG_RED, p).box(.04, 0, z, .28, .14, .19, DARK, p); for (const s of [1, -1]) m.box(.0, .72, s * .3, .16, .4, .14, WHITE, s > 0 ? 20 : 21, 0, .04).box(.0, .62, s * .3, .15, .13, .15, FLAG_BLUE, s > 0 ? 20 : 21, 0, .04).tube(-.32, .72, s * .1, .06, .34, RED);
  o.suit = m.done();

  // The hand tool, seen in first person. Points along +X.
  m = new M();
  m.box(0, 0, 0, .5, .16, .15, SHELL).turn({ x: .24, y: .08, z: 0, pts: [[.085, 0], [.085, .1], [.065, .12], [.065, .2], [.08, .21], [.08, .25], [.04, .25]], seg: 14, color: p => p < 2 ? BASE : p < 4 ? STEEL : GOLD, axis: 'x' }).tube(.46, .08, 0, .04, .04, GOLD, 9, 1.2, 'x', 12);
  for (let i = 0; i < 3; i++) m.turn({ x: .26 + i * .045, y: .08, z: 0, pts: [[.088, 0], [.1, .012], [.088, .024]], seg: 14, color: RED, axis: 'x' });
  m.box(-.12, -.2, 0, .12, .24, .11, BASE).box(.02, .15, 0, .24, .05, .08, FLAG_BLUE).star([.02, .207, 0], [0, 1, 0], [1, 0, 0], .032, WHITE).box(.1, .03, .08, .18, .08, .02, GLASS, 0, .7).box(-.3, .02, 0, .14, .12, .12, BASE).tube(-.2, .17, .05, .02, .36, RED, 0, 0, 'x', 8);
  for (const x of [-.19, -.13, -.07]) m.slab(x, .05, .077, .03, .07, .012, DARK);
  o.tool = m.done();
  o.hand = new M().box(-.12, -.2, 0, .19, .17, .19, WHITE, 0, 0, .06).box(-.34, -.26, 0, .3, .2, .22, WHITE, 0, 0, .06).box(-.24, -.255, 0, .07, .21, .23, FLAG_BLUE, 0, 0, .03).box(-.42, -.265, 0, .1, .215, .235, FLAG_RED, 0, 0, .03).done();

  o.cube = new M().box(0, -.5, 0, 1, 1, 1, '#ffffff', 0, 0, .05).done();
  o.frame = (() => { const f = new M(), t = .03; for (const a of [-.5, .5]) for (const b of [-.5, .5]) { f.slab(0, a + .5 - t / 2, b, 1.02, t, t, '#ffffff', 0, 1); f.slab(a, b + .5 - t / 2, 0, t, t, 1.02, '#ffffff', 0, 1); f.slab(a, 0, b, t, 1, t, '#ffffff', 0, 1); } return f.done(); })();
  o.arrow = (() => { const f = new M(), c = [1, 1, 1], P = (x, z) => [x, 0, z]; f.tri(P(.95, 0), P(.6, -.26), P(.6, .26), c, 0, 1); f.quad(P(.6, .1), P(.6, -.1), P(.2, -.1), P(.2, .1), c, 0, 1); return f.done(); })();

  // ---- Items, white so the instance colour shows ---------------------------------------------
  o.chunk = new M().turn({ y: .13, pts: [[0, -.12], [.13, -.05], [.12, .07], [0, .13]], seg: 7, color: p => p ? '#ffffff' : '#8a8690', smooth: false }).done();
  o.shard = new M().turn({ y: .16, pts: [[0, -.15], [.09, -.02], [.05, .12], [0, .2]], seg: 6, color: '#ffffff', glow: .7, smooth: false }).done();
  o.ingot = (() => { const f = new M(), a = [.15, .09], b = [.1, .055], c = [1, 1, 1], P = (r, y, i) => [[-r[1], y, r[0]], [r[1], y, r[0]], [r[1], y, -r[0]], [-r[1], y, -r[0]]][i & 3]; f.quad(P(b, .13, 0), P(b, .13, 1), P(b, .13, 2), P(b, .13, 3), c); for (let i = 0; i < 4; i++) f.quad(P(a, 0, i), P(a, 0, i + 1), P(b, .13, i + 1), P(b, .13, i), c); return f.done(); })();
  o.plate = new M().box(0, 0, 0, .3, .07, .3, '#ffffff', 0, 0, .03).star([0, .075, 0], [0, 1, 0], [1, 0, 0], .1, FLAG_RED).done();
  o.chip = new M().slab(0, 0, 0, .3, .05, .24, '#ffffff').slab(0, .05, 0, .13, .05, .13, '#33313d').slab(.1, .05, .07, .04, .03, .04, '#ffe08a', 0, 1).done();
  o.cell = new M().turn({ pts: [[0, 0], [.1, 0], [.1, .05], [.085, .06], [.085, .18], [.1, .19], [.1, .24], [0, .24]], seg: 10, color: p => p < 3 || p > 4 ? '#55505f' : '#ffffff', glow: .6, smooth: false }).done();

  // ---- Ground cover ----------------------------------------------------------------------------
  m = new M();
  for (let i = 0; i < 8; i++) {
    const a = i * 2.4, r = .03 + (i % 3) * .05, h = .26 + (i * 37 % 10) * .026, c = Math.cos(a), s = Math.sin(a), w = .032, lean = .1 + (i % 4) * .035, b = [c * r, 0, s * r], k = [c * (r + lean * .35), h * .55, s * (r + lean * .35)], t = [c * (r + lean), h, s * (r + lean)], n = unit([c * .35, 1, s * .35]);
    const L = (p, q) => [p[0] - s * w * q, p[1], p[2] + c * w * q], lo = [.42, .42, .42], md = [.85, .85, .85], hi = [1.25, 1.25, 1.15];
    for (const [p, col] of [[L(b, 1), lo], [L(b, -1), lo], [L(k, -.8), md], [L(b, 1), lo], [L(k, -.8), md], [L(k, .8), md], [L(k, .8), md], [L(k, -.8), md], [t, hi]]) m.vert(p, n, col, 12, 0);
  }
  o.tuft = m.done();
  m = new M();
  m.slab(0, 0, 0, .025, .3, .025, '#5fae7a', 12); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, c = Math.cos(a), s = Math.sin(a), n = [0, 1, 0]; for (const [p, k] of [[[0, .3, 0], .8], [[c * .13 - s * .05, .36, s * .13 + c * .05], 1.1], [[c * .13 + s * .05, .36, s * .13 - c * .05], 1.1]]) m.vert(p, n, [k, k, k], 12, .25); } m.blob(0, .32, 0, .035, .8, '#fff2b0', 12, .7, 6, 3);
  o.flower = m.done();
  m = new M(); { const pts = [[0, -.1], [.2, -.06], [.23, .06], [.15, .17], [0, .21]]; m.turn({ pts, seg: 7, color: '#ffffff', sx: 1.15, sz: .85, smooth: false }).turn({ x: .24, z: .1, pts: pts.map(([a, b]) => [a * .45, b * .45]), seg: 6, color: '#ffffff', smooth: false }); } o.pebble = m.done();
  m = new M(); for (const [x, z, h, r, tx, tz] of [[0, 0, .62, .11, .05, 0], [.15, .06, .4, .08, .16, .05], [-.12, .1, .34, .075, -.12, .08], [.02, -.15, .3, .07, 0, -.14]]) m.turn({ x, z, pts: [[r * .8, -.1], [r, h * .6], [0, h]], seg: 6, color: p => p ? '#ffffff' : '#c9c9d6', glow: .35, smooth: false, bend: y => [tx * y / h, tz * y / h] }); o.crystals = m.done();
  o.boulder = new M().turn({ pts: [[0, 0], [.42, .02], [.52, .3], [.4, .68], [.18, .86], [0, .88]], seg: 9, color: '#ffffff', sx: 1.05, sz: .92, smooth: false }).done();

  // ---- Wildlife --------------------------------------------------------------------------------
  m = new M();
  m.turn({ x: -.7, y: 0, z: 0, pts: [[0, 0], [.1, .15], [.17, .55], [.2, .9], [.12, 1.25], [0, 1.4]], seg: 12, color: '#ffffff', axis: 'x' }).turn({ x: -1.9, y: 0, z: 0, pts: [[0, 0], [.025, .6], [.05, 1.25]], seg: 6, color: '#d9d9e6', axis: 'x' });
  for (const s of [1, -1]) { const n = [0, 1, 0], P = [[.45, 0, s * .12], [.1, 0, s * 1.5], [-.45, 0, s * .95], [-.5, 0, s * .1]], c = [[1, 1, 1], [.55, .55, .7], [.7, .7, .82], [1, 1, 1]]; for (const T of [[0, 1, 2], [0, 2, 3]]) { for (const i of T) m.vert(P[i], n, c[i], s > 0 ? 14 : 15, 0); for (const i of [T[0], T[2], T[1]]) m.vert(P[i], [0, -1, 0], c[i].map(v => v * .8), s > 0 ? 14 : 15, 0); } m.blob(.55, .06, s * .13, .045, 1, '#2a2436', 0, 0, 6, 4); }
  o.ray = m.done();
  m = new M();
  m.blob(0, .42, 0, .3, .92, '#ffffff', 0, 0, 14, 8, '#f2f2f2').blob(.14, .36, 0, .2, .8, '#fff6e4', 0, 0, 10, 6);
  for (const s of [1, -1]) { m.blob(.23, .56, s * .11, .07, 1.1, '#fffdf6', 0, 0, 8, 5).blob(.285, .57, s * .115, .035, 1.2, '#1f1a2b', 0, 0, 6, 4).turn({ x: -.02, y: .64, z: s * .13, pts: [[.06, 0], [.05, .16], [0, .34]], seg: 7, color: '#ffffff', bend: y => [-y * .35, s * y * .3] }).box(.02, 0, s * .13, .24, .16, .13, '#d9cdbd', s > 0 ? 7 : 8, 0, .05); }
  m.blob(-.3, .44, 0, .09, 1, '#ffffff', 0, .3, 7, 4);
  o.hopper = m.done();
  o.mote = new M().blob(0, 0, 0, .5, 1, '#ffffff', 0, 1.2, 5, 3).done();

  // ---- The little brother --------------------------------------------------------------------------
  // Eight years old, a fishbowl for a helmet and a propeller beanie he refuses to take off.
  {
    const SKIN = '#f2b78f', BLUSH = '#ea8f78', HAIR = '#b5642c', SUIT = '#3d6fe0', PALE = '#fff6ea';
    m = new M();
    m.box(0, .32, 0, .3, .36, .36, SUIT, 0, 0, .09).box(.02, .34, 0, .31, .16, .3, '#5b8af0', 0, 0, .05).star([.182, .56, 0], [1, 0, 0], [0, 1, 0], .085, GOLD);
    for (const z of [.1, -.1]) m.slab(.1, .5, z * 1.15, .16, .17, .05, FLAG_RED).slab(-.14, .5, z * 1.15, .05, .17, .05, FLAG_RED);
    m.turn({ y: .66, pts: [[.2, 0], [.225, .02], [.225, .06], [.2, .08]], seg: 18, color: LIGHT });
    // Toy rocket backpack
    m.turn({ x: -.24, y: .36, pts: [[.07, 0], [.11, .04], [.12, .24], [.09, .36], [0, .44]], seg: 12, color: p => p === 1 ? WHITE : FLAG_RED }); for (const q of [1, -1]) m.box(-.26, .33, q * .13, .07, .13, .05, GOLD, 0, 0, .015);
    // Face
    m.blob(0, .94, 0, .225, .98, SKIN, 0, 0, 18, 11); m.blob(.222, .9, 0, .03, .9, BLUSH, 0, 0, 7, 5);
    for (const z of [1, -1]) {
      m.blob(0, .92, z * .222, .05, 1.25, SKIN, 0, 0, 7, 5).blob(.16, .965, z * .085, .068, 1.22, '#ffffff', 0, .12, 12, 7).blob(.214, .962, z * .074, .031, 1.3, '#2b2036', 0, 0, 8, 5).blob(.238, .98, z * .066, .01, 1, '#ffffff', 0, 1, 5, 3).blob(.165, .895, z * .125, .035, .6, BLUSH, 0, 0, 7, 4);
      for (const [y, q] of [[.91, .06], [.925, .09], [.9, .105]]) m.slab(.2, y, z * q, .02, .012, .012, '#c97c54');
    }
    // Beanie: four coloured panels, hair escaping underneath, propeller above the glass
    m.turn({ y: 1.07, pts: [[.215, 0], [.2, .05], [.145, .11], [.06, .145], [0, .15]], seg: 16, color: (p, i) => [FLAG_RED, WHITE, FLAG_BLUE, GOLD][i >> 2 & 3], start: .785 }).turn({ y: 1.05, pts: [[.215, 0], [.226, .015], [.215, .035]], seg: 18, color: WHITE });
    for (let i = 0; i < 13; i++) { const a = .62 + i * .42; m.blob(Math.cos(a) * .2, 1.03 - (i % 2) * .025, Math.sin(a) * .205, .052, 1, HAIR, 0, 0, 6, 4); } for (const [z, y] of [[-.1, 1.05], [-.03, 1.035], [.05, 1.05], [.12, 1.055]]) m.blob(.192 - Math.abs(z) * .25, y, z, .036, 1.1, HAIR, 0, 0, 6, 4);
    m.tube(0, 1.18, 0, .012, .24, STEEL).blob(0, 1.43, 0, .03, 1, FLAG_RED, 0, 0, 7, 4); for (const s2 of [1, -1]) m.box(s2 * .11, 1.4, 0, .2, .014, .055, s2 > 0 ? FLAG_RED : GOLD, 24, 0, .006);
    // Arms and legs. Left boot is always undone.
    for (const [z, a, l] of [[.215, 17, 22], [-.215, 18, 23]]) {
      m.box(0, .37, z, .12, .28, .11, WHITE, a, 0, .035); for (const y of [.43, .53]) m.slab(0, y, z, .126, .04, .116, FLAG_RED, a); m.blob(0, .345, z, .066, 1, GOLD, a, 0, 8, 5);
      m.box(0, .1, z * .42, .14, .26, .14, SUIT, l, 0, .03).box(.04, 0, z * .42, .24, .12, .155, z > 0 ? FLAG_RED : '#e8912e', l, 0, .04).slab(.04, .1, z * .42, .16, .02, .1, WHITE, l);
    }
    m.slab(.2, .05, -.02, .16, .012, .012, WHITE, 23).slab(.17, .06, -.15, .14, .012, .012, WHITE, 23);
    o.bro = m.done();
    // Mouths, swapped to make him talk
    // A half moon with a tooth missing. The talking mouth is the same thing, wide open.
    const mouth = (w, h, y) => { const f = new M(), n = [1, 0, 0], X = z => .222 - z * z * 2.6, P = (z, v, o = 0) => [X(z) + o, v, z], fan = (r, rh, col, o, c = 0) => { for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI, d = (i + 1) / 9 * Math.PI; for (const p of [P(0, c, o), P(-Math.cos(d) * r, c - Math.sin(d) * rh, o), P(-Math.cos(a) * r, c - Math.sin(a) * rh, o)]) f.vert(p, n, rgb(col), 0, .06); } };
      fan(w, h, '#74262f', 0, y); fan(w * .55, h * .42, '#ea7480', .004, y - h * .55);
      for (const [z0, z1] of [[-.6, -.12], [.18, .62]]) { const a = z0 * w, d = z1 * w, t = y - h * .3; for (const p of [P(a, y, .006), P(a, t, .006), P(d, t, .006), P(a, y, .006), P(d, t, .006), P(d, y, .006)]) f.vert(p, n, rgb('#fffaf0'), 0, .15); } return f; };
    o.broSmile = mouth(.078, .042, .872).done(); o.broTalk = mouth(.066, .078, .882).done();
    o.broBowl = new M().blob(0, .96, 0, .345, .97, '#ffffff', 19, 0, 24, 14).done();
  }
  o.puff = new M().blob(0, 0, 0, .5, .92, '#ffffff', 0, 0, 9, 6).done();
  return o;
}

// Trees depend on the planet's palette, so they are rebuilt on landing. Key: tree<kind>_<height>.
export function buildPlants(pal, kind) {
  const o = {}, st = rgb(pal.stalk), sd = st.map(v => v * .55), cap = rgb(pal.cap), hi = lerp(cap, [1, 1, 1], .28), lo = cap.map(v => v * .6), glow = lerp(cap, [1, .95, .8], .55);
  const curve = (t, k) => y => { const q = Math.max(0, Math.min(1, y / t)); return [Math.sin(q * 2.6) * .22 * k, Math.sin(q * 3.4 + 1) * .16 * k - .134 * k]; };
  if (kind === 0) for (let t = 2; t <= 6; t++) {
    const m = new M(), big = t > 4, R = big ? 2.5 : 1.5, h = big ? 1.75 : 1.15, y0 = t - .25, b = curve(t, .8), top = b(t);
    m.turn({ pts: [[.78, -.35], [.5, .02], [.36, .35], [.3, t * .5], [.26, t * .85], [.36, t + .1]], seg: 12, color: p => lerp(sd, st, Math.min(1, .25 + p * .25)), bend: b, part: 13 });
    for (let i = 0; i < 4; i++) { const a = i * 1.7 + .4; m.turn({ x: Math.cos(a) * .52, z: Math.sin(a) * .52, pts: [[.26, -.4], [.17, .02], [0, .36]], seg: 6, color: () => sd, part: 13, bend: y => [-Math.cos(a) * Math.max(0, y) * .7, -Math.sin(a) * Math.max(0, y) * .7] }); }
    m.turn({ x: top[0], y: t * .72, z: top[1], pts: [[.27, 0], [.52, -.1], [.5, -.04], [.28, .1]], seg: 14, color: () => st, part: 13 });
    const dome = [[R, 0], [R * 1.02, h * .14], [R * .94, h * .38], [R * .72, h * .68], [R * .4, h * .9], [0, h]];
    m.turn({ x: top[0], y: y0, z: top[1], pts: dome, seg: 22, color: p => lerp(lo, hi, p / 4), part: 13 });
    m.turn({ x: top[0], y: y0, z: top[1], pts: [[.3, .32], [R * .6, .16], [R, 0]].map(([r, y]) => [r, y]), seg: 22, color: (p, i) => i % 2 ? lerp(glow, st, .3) : lo, part: 13, glow: .35 });
    { // the underside has to face down
      const v = m.v, n = 22 * 2 * 2 * 3 * 11, s = v.length - n; for (let i = s; i < v.length; i += 33) { for (let q = 0; q < 11; q++) { const x = v[i + 11 + q]; v[i + 11 + q] = v[i + 22 + q]; v[i + 22 + q] = x; } for (let k = 0; k < 3; k++) for (let q = 3; q < 6; q++) v[i + k * 11 + q] *= Math.sign(v[i + k * 11 + 4]) > 0 ? -1 : 1; } }
    for (let i = 0; i < (big ? 11 : 7); i++) { const a = i * 2.4, q = .3 + (i * 7 % 10) / 16, r = R * q, y = h * Math.sqrt(Math.max(0, 1 - q * q)) * .96, s = (big ? .3 : .2) * (1.1 - q * .5); m.turn({ x: top[0] + Math.cos(a) * r, y: y0 + y - .05, z: top[1] + Math.sin(a) * r, pts: [[s, -.02], [s * .7, .07], [0, .1]], seg: 8, color: () => lerp(glow, [1, .97, .9], .2), part: 13, glow: .3 }); }
    for (let i = 0; i < (big ? 12 : 6); i++) { const a = i / (big ? 12 : 6) * TAU + .2, r = R * .86, L = .5 + (i * 5 % 7) * .13, x = top[0] + Math.cos(a) * r, z = top[1] + Math.sin(a) * r; m.slab(x, y0 - L + .06, z, .025, L, .025, sd, 13).blob(x, y0 - L, z, .075, 1.2, glow, 13, 1.1, 6, 4); }
    o[`tree0_${t}`] = m.done();
  }
  if (kind === 1) for (let t = 3; t <= 6; t++) {
    const m = new M(), b = curve(t, .9);
    m.turn({ pts: [[.62, -.35], [.36, .05], [.24, .5], [.2, t * .6], [.14, t + .1]], seg: 10, color: p => lerp(sd, st, Math.min(1, .3 + p * .25)), bend: b, part: 13 });
    for (let i = 0; i < 4; i++) { const y = .8 + i * (t - 1) / 4, c = b(y); m.turn({ x: c[0], y, z: c[1], pts: [[.2, 0], [.29, .04], [.21, .1]], seg: 10, color: () => sd, part: 13 }); }
    for (const [x, y, z, r] of [[1, t - .5, 0, .82], [-1, t - 1.4, 0, .74], [0, t + .55, 0, .95], [.1, t - 1.5, 1, .66], [0, t - .45, -1, .78]]) {
      const c = b(Math.min(t, y - .4)), n = 5; for (let i = 0; i < n; i++) { const q = i / n; m.blob(c[0] + (x - c[0]) * q, y - .55 + .5 * q * q, c[1] + (z - c[1]) * q, .1, 1, st, 13, 0, 5, 2); }
      m.blob(x, y, z, r, .82, lo, 13, 0, 10, 5, hi); for (let i = 0; i < 5; i++) { const a = i * 2.4 + x, q = r * .92, e = .5 - i * .16; m.blob(x + Math.cos(a) * q * Math.cos(e), y + Math.sin(e) * q * .82, z + Math.sin(a) * q * Math.cos(e), .11, .9, glow, 13, .8, 5, 3); }
    }
    o[`tree1_${t}`] = m.done();
  }
  if (kind === 2) for (let t = 1; t <= 3; t++) {
    const m = new M();
    m.turn({ pts: [[.6, -.35], [.42, .1], [.34, t * .6], [.5, t + .2]], seg: 12, color: p => lerp(sd, st, .3 + p * .3), part: 13 });
    for (let i = 0; i < 9; i++) { // broad curling petals around a lit heart
      const a = i / 9 * TAU, r = i % 2 ? 1.75 : 1.4, hgt = i % 2 ? .75 : 1.35, c = Math.cos(a), s = Math.sin(a), N = 5, W = i % 2 ? .5 : .42, P = (k, w) => { const q = k / N, d = .25 + r * Math.sin(q * 1.45), y = t + .1 + hgt * Math.sin(q * 2.2) , wd = W * Math.sin(.35 + q * 2.55) * w; return [c * d - s * wd, y + Math.abs(w) * .1, s * d + c * wd]; };
      for (let k = 0; k < N; k++) for (const w of [-1, 0]) { const q = [P(k, w), P(k, w + 1), P(k + 1, w + 1), P(k + 1, w)], col = lerp(lo, hi, (k + .5) / N); m.quad(q[0], q[1], q[2], q[3], col, 13, .06); m.quad(q[3], q[2], q[1], q[0], col.map(v => v * .75), 13, .06); }
    }
    m.blob(0, t + .5, 0, .42, 1.25, glow, 13, .9, 12, 7, [1, 1, .9]); for (let i = 0; i < 5; i++) { const a = i * 1.257; m.slab(Math.cos(a) * .3, t + .8, Math.sin(a) * .3, .03, .55, .03, st, 13).blob(Math.cos(a) * .3, t + 1.38, Math.sin(a) * .3, .08, 1, glow, 13, 1.1, 6, 4); }
    o[`tree2_${t}`] = m.done();
  }
  return o;
}
