// Every model in the game, built in code. One block is one unit; models face +X and sit with
// their base at y = 0, centred on x = 0, z = 0.
// Vertex: position 3, normal 3, colour 3, part, glow. "part" picks a motion in the vertex shader:
//  1 spin on Y and bob   2 turbine blades   3 press up and down   4 belt surface   5 slow float
//  6 flame   7, 8 legs   9 glow only while working   10, 11 belt surface in a corner
//  12 sways in the wind and shrinks away with distance (grass)   13 plant: glows at night, dissolves
//  under the drone   14, 15 wings   16 flag cloth   19 glass   20, 21 arms
//  40 and up: follows a bone, see tater.js

import { buildTater } from './tater.js';
import { STONES } from './world.js';
import { buildMonsters } from './monsters.js';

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
  box(x, y, z, sx, sy, sz, color, part = 0, glow = 0, cut = .055) {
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
  // A smooth surface from a function of two numbers, both 0 to 1. us, vs are the grid lines. col and part may
  // be functions; crisp gives each cell one colour. Which side faces out is worked out from a centre point.
  surf(us, vs, P, col, part = 0, { c = [0, .5, 0], glow = 0, crisp = false } = {}) {
    const e = 1e-3, cl = v => Math.max(.002, Math.min(.998, v)), dotp = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const N = (u, v) => { u = cl(u); v = cl(v); const a = P(u + e, v), b = P(u - e, v), p = P(u, v + e), q = P(u, v - e); return unit(crs(a.map((x, i) => x - b[i]), p.map((x, i) => x - q[i]))); };
    // Add up the volume it encloses: positive when the normals point out. Works for rings as well as balls.
    let sg = 0; for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) { const u = (i + .5) / 7, v = (j + .5) / 7, a = P(u + e, v), b = P(u - e, v), p = P(u, v + e), q = P(u, v - e); sg += dotp(crs(a.map((x, k) => x - b[k]), p.map((x, k) => x - q[k])), P(u, v).map((x, k) => x - c[k])); } sg = Math.sign(sg) || 1;
    const V = us.map(u => vs.map(v => { const p = P(u, v); return { p, n: N(u, v).map(x => x * sg), k: typeof part === 'function' ? part(p) : part, g: typeof glow === 'function' ? glow(u, v) : glow, c: crisp ? null : asRgb(typeof col === 'function' ? col(u, v, p) : col) }; }));
    for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < vs.length - 1; j++) {
      const q = [V[i][j], V[i + 1][j], V[i + 1][j + 1], V[i][j + 1]], k = crisp && asRgb(col((us[i] + us[i + 1]) / 2, (vs[j] + vs[j + 1]) / 2));
      for (const t of sg > 0 ? [[0, 1, 2], [0, 2, 3]] : [[2, 1, 0], [3, 2, 0]]) { const [a, b, d] = t.map(x => q[x]), w = crs(b.p.map((x, s) => x - a.p[s]), d.p.map((x, s) => x - a.p[s])); if (Math.hypot(...w) < 1e-9) continue; for (const x of [a, b, d]) this.vert(x.p, x.n, k || x.c, x.k, x.g); }
    }
    return this;
  }
  // Rounded lump. e = 1 is an ellipsoid, smaller is boxier.
  lump(c, r, col, part = 0, e = 1, n = 14, o = {}) { const pw = (v, k) => Math.sign(v) * Math.abs(v) ** k; return this.surf(span(n), span(Math.max(6, n * .6 | 0)), (u, v) => { const a = u * TAU, b = (v - .5) * Math.PI; return [c[0] + r[0] * pw(Math.cos(b), e) * pw(Math.cos(a), e), c[1] + r[1] * pw(Math.sin(b), e), c[2] + r[2] * pw(Math.cos(b), e) * pw(Math.sin(a), e)]; }, col, part, { c, ...o }); }
  // Bent tube through points, with a radius at each.
  pipe(pts, rad, col, part = 0, n = 8, glow = 0) {
    const L = pts.length - 1, at = v => { const q = Math.max(0, Math.min(L - 1e-6, v * L)), i = q | 0, t = q - i, g = k => pts[Math.max(0, Math.min(L, k))], h = j => { const a = g(i - 1)[j], b = g(i)[j], c = g(i + 1)[j], d = g(i + 2)[j]; return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); }; return [h(0), h(1), h(2), rad[i] + (rad[i + 1] - rad[i]) * t]; };
    const rings = L * 3, R = []; for (let i = 0; i <= rings; i++) { const v = i / rings, p = at(v), a = at(Math.min(1, v + .01)), b = at(Math.max(0, v - .01)), d = unit([a[0] - b[0], a[1] - b[1], a[2] - b[2]]), k = Math.abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0], x = unit([d[1] * k[2] - d[2] * k[1], d[2] * k[0] - d[0] * k[2], d[0] * k[1] - d[1] * k[0]]), y = [d[1] * x[2] - d[2] * x[1], d[2] * x[0] - d[0] * x[2], d[0] * x[1] - d[1] * x[0]]; R.push(Array.from({ length: n + 1 }, (_, j) => { const w = j / n * TAU, m = x.map((q, s) => q * Math.cos(w) + y[s] * Math.sin(w)); return [m.map((q, s) => p[s] + q * p[3]), m]; })); }
    for (let i = 0; i < rings; i++) { const c = asRgb(typeof col === 'function' ? col((i + .5) / rings, i) : col); for (let j = 0; j < n; j++) for (const t of [[[i, j], [i, j + 1], [i + 1, j + 1]], [[i, j], [i + 1, j + 1], [i + 1, j]]]) for (const [a, b] of t) this.vert(...R[a][b], c, part, glow); }
    return this;
  }
  // Faceted stone: a squarish lump with its corners knocked about. Paler on top.
  stone(c, r, col, seed, part = 0, nu = 8, nv = 5, e = .55, top) {
    const j = (a, b) => { const q = Math.sin(((a + nu) % nu) * 12.9898 + b * 78.233 + seed * 37.7) * 43758.5; return q - Math.floor(q); }, pw = (v, k) => Math.sign(v) * Math.abs(v) ** k, base = asRgb(col), hi = top ? asRgb(top) : base.map(v => Math.min(1.2, v * 1.32));
    const P = (a, b) => { const y = (b / nv - .5) * Math.PI, x = (a + (j(a, 9) - .5) * .5) / nu * TAU, k = b === 0 || b === nv ? 1 : .84 + j(a, b) * .3; return [c[0] + r[0] * k * pw(Math.cos(y), e) * pw(Math.cos(x), e), c[1] + r[1] * (b === nv ? .94 : .9 + j(a, b + 5) * .16) * pw(Math.sin(y), e), c[2] + r[2] * k * pw(Math.cos(y), e) * pw(Math.sin(x), e)]; };
    for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) { const A = P(a, b), Bb = P(a, b + 1), C = P(a + 1, b + 1), D = P(a + 1, b), k = lerp(base.map(v => v * .72), hi, (b + .5 + j(a, b + 3) * .6) / nv); if (b < nv - 1 || true) { if (b > 0) this.tri(A, C, D, k, part); this.tri(A, Bb, C, k, part); } }
    return this;
  }
  done() { return new Float32Array(this.v); }
}
export const span = (n, a = 0, b = 1) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);

const SHELL = '#fff0d6', BASE = '#463c5e', DARK = '#2a2340', STEEL = '#9499b8', LIGHT = '#d3d7e8';
const RED = '#ff7d26', GOLD = '#ffc233', BLUE = '#14a89e', GREEN = '#8fd23c', PINK = '#e8497c', GLASS = '#7fe6f2', CREAM = '#fff3de', ROSE = '#dc3350';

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

export function buildModels() {
  const o = {};
  o.belt = belt(0); o.beltL = belt(-1); o.beltR = belt(1);

  let m = new M();
  for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { m.box(a * .38, 0, b * .38, .13, .95, .13, BASE).box(a * .39, 0, b * .39, .22, .07, .22, STEEL, 0, 0, .02); m.tube(a * .38, .3, b * .38, .09, .3, LIGHT); }
  m.box(0, .72, 0, .96, .2, .96, RED).box(0, .9, 0, .6, .34, .6, SHELL).tube(0, 1.24, 0, .17, .12, BASE, 0, 0, 'y', 14).tube(0, 1.34, 0, .06, .08, GOLD, 9, 1);
  for (const s of [1, -1]) { for (let i = 0; i < 4; i++) m.slab(-.17 + i * .115, .98, s * .305, .06, .18, .02, DARK); for (let i = -2; i < 3; i++) m.slab(i * .19, .77, s * .485, .09, .09, .02, i % 2 ? CREAM : GOLD); }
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
  m.box(0, .88, 0, .8, .05, .8, SHELL).turn({ y: .925, pts: [[.2, 0], [.19, .012], [0, .014]], seg: 18, color: BLUE }).turn({ y: .925, pts: [[.33, 0], [.32, .01], [.27, .01], [.26, 0]], seg: 22, color: BLUE }).box(.47, .34, 0, .08, .24, .38, GOLD);
  o.crate = m.done();

  m = new M();
  m.box(0, 0, 0, .98, .2, .98, BASE).box(0, .18, 0, .9, .32, .9, PINK).box(0, .48, 0, .6, .1, .6, SHELL).turn({ y: .57, pts: [[.2, 0], [.18, .07], [0, .1]], seg: 16, color: GOLD });
  for (const [x, z, a, b] of [[.45, 0, .1, .34], [0, .45, .34, .1], [0, -.45, .34, .1]]) m.box(x, .22, z, a, .18, b, GOLD).slab(x * 1.12, .26, z * 1.12, a * .8, .1, b * .8, DARK);
  for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) m.tube(a * .37, .49, b * .37, .05, .04, LIGHT);
  o.splitter = m.done();

  m = new M();
  m.box(0, 0, 0, .52, .1, .52, BASE).tube(0, .08, 0, .08, .5, STEEL).turn({ y: .5, pts: [[.08, 0], [.13, .05], [.08, .12]], seg: 10, color: LIGHT });
  { const c = rgb('#2a3f9c'), e = rgb(SHELL), h = .64, t = .2, r = .49;
    const q = [[-r, h + t, r], [r, h - t, r], [r, h - t, -r], [-r, h + t, -r]], d = q.map(p => [p[0], p[1] - .06, p[2]]);
    m.quad(...q, e); m.quad(d[3], d[2], d[1], d[0], rgb(BASE)); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; m.quad(q[i], d[i], d[j], q[j], e); }
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const f = (u, v) => { const x = -r + .035 + (i + u * .9) * .232, z = r - .035 - (j + v * .9) * .232; return [x, h - x / r * t + .01, z]; }; m.quad(f(0, 0), f(1, 0), f(1, 1), f(0, 1), (i + j) % 2 ? c : rgb('#3f5fd0'), 0, .1); } }
  o.solar = m.done();

  m = new M();
  m.turn({ pts: [[.42, 0], [.4, .14], [.26, .2]], seg: 14, color: BASE }).turn({ y: .1, pts: [[.16, 0], [.12, .5], [.07, 3.1]], seg: 14, color: (p, i) => SHELL }).turn({ y: 1.2, pts: [[.125, 0], [.118, .22]], seg: 14, color: RED });
  m.turn({ x: -.3, y: 3.23, z: 0, pts: [[0, 0], [.13, .06], [.16, .3], [.13, .54], [.11, .56]], seg: 14, color: SHELL, axis: 'x' }).slab(-.26, 3.36, 0, .2, .16, .03, RED);
  m.turn({ x: .26, y: 3.23, z: 0, pts: [[.14, 0], [.12, .1], [.05, .2], [0, .22]], seg: 14, color: RED, part: 2, axis: 'x' });
  for (let i = 0; i < 3; i++) {
    const a = i * 2.0944, c = Math.cos(a), s = Math.sin(a), y = 3.23, p = (r, w, x) => [x, y + c * r - s * w, s * r + c * w], K = [[.08, -.05, .07], [.45, -.1, .13], [1.0, -.07, .08], [1.55, -.02, .03]];
    for (let k = 0; k < 3; k++) { const [r0, a0, b0] = K[k], [r1, a1, b1] = K[k + 1], col = rgb(k === 2 ? RED : CREAM), f = [p(r0, a0, .31), p(r0, b0, .35), p(r1, b1, .34), p(r1, a1, .32)]; m.quad(...f, col, 2); m.quad(f[3], f[2], f[1], f[0], col, 2); }
  }
  o.wind = m.done();

  // ---- The ship ----------------------------------------------------------------------------
  // A fat, friendly rocket: flame-dipped tail, cream belly, teal nose, one big window.
  m = new M();
  const HULL = [[.52, .5], [.62, .72], [.85, 1], [1.3, 1.24], [2, 1.4], [2.9, 1.45], [3.8, 1.36], [4.7, 1.14], [5.5, .84], [6.2, .48], [6.62, .2], [6.78, 0]];
  const hr = y => { let i = 1; while (i < HULL.length - 1 && y > HULL[i][0]) i++; const g = k => HULL[Math.max(0, Math.min(HULL.length - 1, k))], a = g(i - 1), b = g(i), t = Math.max(0, Math.min(1, (y - a[0]) / (b[0] - a[0]))), p0 = g(i - 2)[1], p1 = a[1], p2 = b[1], p3 = g(i + 1)[1]; return Math.max(0, .5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t)); };
  const onHull = (a, y, off = 0) => { const r = hr(y), k = (hr(y + .02) - hr(y - .02)) / .04, n = unit([Math.cos(a), -k, Math.sin(a)]); return [r * Math.cos(a) + n[0] * off, y + n[1] * off, r * Math.sin(a) + n[2] * off]; };
  const skin = (y0, y1, us, nv, col, o = {}) => m.surf(us, span(nv), (u, v) => { const a = u * TAU, lo = typeof y0 === 'function' ? y0(u) : y0, hi = typeof y1 === 'function' ? y1(u) : y1; return onHull(a, lo + (hi - lo) * v, o.off || 0); }, col, 0, { c: [0, 3, 0], ...o });
  const fire = u => { const k = u * 10, f = k - Math.floor(k), h = [.95, .55, .8, .4, 1, .5, .7, .45, .9, .6][Math.floor(k) % 10]; return 1.75 + h * 1.15 * Math.pow(Math.max(0, 1 - Math.abs(f * 2 - 1.1) / 1.1), 1.35); }, fu = span(120);
  const hot = [rgb('#c92a55'), rgb('#ff5a2a'), rgb('#ffa62b')];
  skin(.52, fire, fu, 9, (u, v) => v < .5 ? lerp(hot[0], hot[1], v * 2) : lerp(hot[1], hot[2], v * 2 - 1));
  skin(fire, u => fire(u) + .13 + .1 * (fire(u) - 1.75), fu, 1, () => rgb('#ffd84a'), { glow: .12 });
  skin(u => fire(u) + .13 + .1 * (fire(u) - 1.75), 4.72, fu, 10, (u, v) => lerp(rgb('#f6e2c4'), rgb(CREAM), Math.min(1, v * 1.6)));
  skin(4.72, 6.775, span(40), 14, (u, v) => lerp(rgb('#0d8f92'), rgb('#3fd6c6'), v));
  const band = (y, h, off, col, glow = 0) => m.surf(span(44), [0, .08, .3, .7, .92, 1], (u, v) => onHull(u * TAU, y + h * v, off * Math.min(1, Math.min(v, 1 - v) * 9) - .004), col, 0, { c: [0, y, 0], glow });
  band(4.6, .24, .055, GOLD); band(3.98, .05, .012, '#dcc39e'); band(5.62, .1, .03, CREAM); band(.98, .14, .05, BASE);
  for (let i = 0; i < 20; i++) m.lump(onHull(i / 20 * TAU, 4.72, .05), [.028, .028, .028], '#a9741c', 0, 1, 6);
  for (let i = 0; i < 16; i++) m.lump(onHull(i / 16 * TAU + .1, 4.12, .004), [.03, .03, .03], '#cdb48e', 0, 1, 6);
  // Windows: a thick gold rim round a domed pane with the sky painted in it
  const port = (a, y, r) => { const c = onHull(a, y), k = (hr(y + .02) - hr(y - .02)) / .04, n = unit([Math.cos(a), -k, Math.sin(a)]), t = [-Math.sin(a), 0, Math.cos(a)], b = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]], up = b[1] < 0 ? b.map(v => -v) : b, at = (x, z, o) => c.map((v, i) => v + t[i] * x + up[i] * z + n[i] * o), in1 = c.map((v, i) => v - n[i] * r);
    m.surf(span(30), span(10), (u, v) => { const q = u * TAU, w = v * TAU, R = r + .1 * r / .5 * Math.cos(w); return at(Math.cos(q) * R, Math.sin(q) * R, .02 + .13 * r / .5 * Math.max(-.6, Math.sin(w))); }, GOLD, 0, { c });
    for (let i = 0; i < 8; i++) { const q = i / 8 * TAU + .39; m.lump(at(Math.cos(q) * r, Math.sin(q) * r, .02 + .13 * r / .5), [.034 * r / .5, .034 * r / .5, .034 * r / .5], '#a9741c', 0, 1, 6); }
    m.surf(span(28), [0, .2, .4, .6, .8, .94], (u, v) => { const q = u * TAU, R = r * .96 * v; return at(Math.cos(q) * R, Math.sin(q) * R, .015 + r * .34 * Math.sqrt(1 - v * v * .98)); }, (u, v) => { const q = u * TAU, x = Math.cos(q) * v, z = Math.sin(q) * v; return Math.hypot(x + .38, z - .4) < .24 || Math.hypot(x + .02, z - .62) < .1 ? rgb('#eafcff') : lerp(rgb('#0f6f9c'), rgb('#63dcf0'), Math.max(0, Math.min(1, z * .5 + .5))); }, 0, { c: in1, glow: .3 }); };
  port(0, 3.45, .5); port(-1.9, 3.75, .26); port(2.6, 3.75, .26);
  // Emblem: a ringed planet, one on each flank
  for (const a of [Math.PI * .26, -Math.PI * .74]) { const disc = (r0, r1, off, col, sq = 1, tilt = 0) => m.surf(span(26), r0 ? [0, 1] : [0, .5, 1], (u, v) => { const q = u * TAU, R = r0 + (r1 - r0) * v, x = Math.cos(q) * R, z = Math.sin(q) * R * sq, X = x * Math.cos(tilt) - z * Math.sin(tilt), Z = x * Math.sin(tilt) + z * Math.cos(tilt); return onHull(a - X / 1.45, 3.35 + Z, off); }, col, 0, { c: [0, 3.3, 0] }); disc(0, .36, .008, '#ff8a2c'); disc(0, .27, .012, '#ffc65a'); disc(.42, .54, .016, BLUE, .32, .35); }
  // Four sweeping fins that double as legs
  const cat = (P, v) => { const L = P.length - 1, q = Math.max(0, Math.min(L - 1e-6, v * L)), i = q | 0, t = q - i, g = k => P[Math.max(0, Math.min(L, k))]; return [0, 1].map(j => { const a = g(i - 1)[j], b = g(i)[j], c = g(i + 1)[j], d = g(i + 2)[j]; return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); }); };
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4, c = Math.cos(a), q = Math.sin(a), top = [[1.24, 2.9], [1.62, 2.45], [1.96, 1.55], [2.14, .62], [2.1, .16]], bot = [[1.0, 1.02], [1.36, 1.12], [1.66, .84], [1.88, .42], [1.98, .13]];
    m.surf(span(16), span(18), (s1, v) => { const f = v * TAU, k = .5 - .5 * Math.cos(f), A = cat(top, s1), Bb = cat(bot, s1), r = A[0] + (Bb[0] - A[0]) * k, y = A[1] + (Bb[1] - A[1]) * k, w = Math.sin(f) * (.15 - .075 * s1); return [r * c - w * q, y, r * q + w * c]; }, (s1, v) => { const k = .5 - .5 * Math.cos(v * TAU); return k < .13 ? rgb('#ffd35a') : lerp(rgb('#ff8a2a'), rgb('#d22f55'), Math.min(1, s1 * .75 + k * .45)); }, 0, { c: [1.6 * c, 1.3, 1.6 * q] });
    for (const w of [1, -1]) m.pipe([[1.42, 1.8], [1.66, 1.42], [1.84, .92]].map(([r, y]) => [r * c - w * .118 * q, y, r * q + w * .118 * c]), [.022, .03, .02], '#8af5ea', 0, 6, .9);
    m.lump([2.04 * c, .09, 2.04 * q], [.23, .1, .23], BASE, 0, .75, 16); m.lump([2.04 * c, .2, 2.04 * q], [.14, .06, .14], GOLD, 0, 1, 12);
  }
  // Engine: a dark bell, gold hoops, and a glow that never quite goes out
  m.turn({ pts: [[.66, .06], [.7, .07], [.62, .22], [.48, .42], [.44, .62]], seg: 28, color: p => p === 0 ? GOLD : DARK }).turn({ pts: [[.38, .5], [.5, .22], [.655, .065]], seg: 28, color: p => p ? '#ff7a2a' : '#ffd27a', glow: .75 }).turn({ y: .5, pts: [[0, 0], [.4, 0]], seg: 20, color: '#fff0b8', glow: 1 });
  for (const [y, r] of [[.24, .61], [.4, .5]]) m.surf(span(28), span(8), (u, v) => [(r + .035 * Math.cos(v * TAU)) * Math.cos(u * TAU), y + .035 * Math.sin(v * TAU), (r + .035 * Math.cos(v * TAU)) * Math.sin(u * TAU)], GOLD, 0, { c: [0, y, 0] });
  for (let i = 0; i < 4; i++) { // cargo hatches, where belts deliver
    const a = i * Math.PI / 2, f = (x, z) => [Math.cos(a) * x - Math.sin(a) * z, Math.sin(a) * x + Math.cos(a) * z], w = i % 2, B2 = (x, y, z, sx, sy, sz, ...r) => { const [q, t] = f(x, z); m.box(q, y, t, w ? sz : sx, sy, w ? sx : sz, ...r); };
    B2(1.18, .36, 0, .5, .9, .84, BASE, 0, 0, .1); B2(1.4, .5, 0, .08, .56, .56, '#ffcf5a', 0, .55, .03); B2(1.44, 1.12, 0, .1, .1, .78, RED, 0, 0, .04); for (const z of [-.34, .34]) B2(1.44, .44, z, .07, .66, .1, STEEL, 0, 0, .03); B2(1.45, .36, 0, .18, .08, .7, GOLD, 0, 0, .03);
  }
  // Ladder on one side, and a little ringed planet on the nose
  for (const w of [-.17, .17]) m.pipe(span(7).map(t => { const y = 1.5 + t * 2.2, p = onHull(Math.PI / 2, y, .1); return [w, p[1], p[2]]; }), Array(8).fill(.024), LIGHT, 0, 6);
  for (let i = 0; i < 9; i++) { const p = onHull(Math.PI / 2, 1.62 + i * .245, .1); m.pipe([[-.17, p[1], p[2]], [.17, p[1], p[2]]], [.02, .02], LIGHT, 0, 6); }
  m.pipe([[0, 6.7, 0], [0, 7.1, 0], [0, 7.36, 0]], [.06, .028, .022], STEEL).lump([0, 7.52, 0], [.17, .17, .17], '#ffb23a', 0, 1, 14, { glow: .7 }).surf(span(26), span(6), (u, v) => { const R = .29 + .028 * Math.cos(v * TAU), x = R * Math.cos(u * TAU), z = R * Math.sin(u * TAU); return [x, 7.52 + .012 * Math.sin(v * TAU) + x * .35, z]; }, CREAM, 0, { c: [0, 7.52, 0] });
  o.ship = m.done();
  o.flame = new M().turn({ pts: [[.45, 0], [.55, -.6], [.25, -2.2], [0, -3.4]], seg: 14, color: p => ['#fff3c9', '#ffc34d', '#ff6a2a'][p], part: 6, glow: 1.6, smooth: false }).done();
  { const f = new M(), a = new M().turn({ pts: [[.45, 0], [.55, -.6], [.25, -2.2], [0, -3.4]], seg: 14, color: p => ['#fff3c9', '#ffc34d', '#ff6a2a'][p], part: 6, glow: 1.6, smooth: false }).v; for (let i = 0; i < a.length; i += 33) for (const k of [0, 2, 1]) for (let q = 0; q < 11; q++) f.v.push(a[i + k * 11 + q]); o.flame = f.done(); }

  // Landing beacon, set down at every site: a lamp on a pole and a pennant.
  m = new M();
  m.lump([0, .07, 0], [.3, .1, .3], BASE, 0, .7, 14).turn({ y: .14, pts: [[.16, 0], [.09, .1], [.045, .16]], seg: 14, color: GOLD }).tube(0, .28, 0, .036, 3.2, LIGHT).lump([0, 3.62, 0], [.13, .15, .13], '#ffcf5a', 0, 1, 12, { glow: 1 }).turn({ y: 3.44, pts: [[.04, 0], [.12, .04], [.1, .08]], seg: 14, color: GOLD }).turn({ y: 3.74, pts: [[.12, 0], [.05, .07], [0, .1]], seg: 14, color: GOLD });
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + .4; m.pipe([[Math.cos(a) * .06, .55, Math.sin(a) * .06], [Math.cos(a) * .34, .3, Math.sin(a) * .34], [Math.cos(a) * .46, 0, Math.sin(a) * .46]], [.03, .03, .035], STEEL); }
  { const nx = 44, ny = 24, wd = 1.5, P = (i, j) => { const q = j / ny * 2 - 1, cut = .34 * (1 - Math.abs(q)); return [.04 + i / nx * (wd - cut), 3.28 - (j / ny) * .78 - .1 * (i / nx) * -q, 0]; };
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const x = (i + .5) / nx * wd - .56, y = (j + .5) / ny * .78 - .39, r = Math.hypot(x, y), c = rgb(r < .21 && Math.abs(y + x * .35) > .032 ? CREAM : j < 2 || j > ny - 3 ? GOLD : i > nx - 8 ? '#e8542a' : RED), q = [P(i, j + 1), P(i + 1, j + 1), P(i + 1, j), P(i, j)]; m.quad(...q, c, 16); m.quad(q[3], q[2], q[1], q[0], c, 16); } }
  o.flag = m.done();

  m = new M();
  m.turn({ y: 1.15, pts: [[0, -.62], [.42, 0], [0, .62]], seg: 6, color: '#d7a6ff', part: 5, glow: 1.1, smooth: false });
  for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, r = .8 + (i % 2) * .08; m.box(Math.cos(a) * r, 1.08 + (i % 4 === 0 ? .04 : 0), Math.sin(a) * r, .12, .14, .12, i % 4 ? '#f7e9ff' : '#b06bff', 5, .8); }
  m.turn({ pts: [[.62, 0], [.55, .1], [.42, .14], [.34, .3], [.2, .34], [0, .3]], seg: 8, color: '#6a6390', smooth: false });
  o.relic = m.done();

  // The hand tool, seen in first person. Points along +X.
  m = new M();
  const rod = (pts, col, n = 18, o1 = {}) => m.turn({ y: .08, pts, seg: n, color: col, axis: 'x', ...o1 });
  rod([[0, -.33], [.05, -.325], [.085, -.29], [.1, -.22], [.105, -.1], [.1, .04], [.088, .14], [.08, .16]], p => p < 2 ? RED : SHELL); rod([[.107, -.21], [.114, -.2], [.114, -.17], [.107, -.16]], GOLD); rod([[.1, .02], [.11, .03], [.108, .07], [.096, .08]], BLUE);
  rod([[.08, .15], [.092, .16], [.092, .2], [.066, .22], [.062, .4], [.075, .42]], p => p < 2 ? BASE : DARK); for (let i = 0; i < 4; i++) m.surf(span(18), span(8), (u, v) => { const R = .078 + .017 * Math.cos(v * TAU); return [.245 + i * .043 + .017 * Math.sin(v * TAU), .08 + R * Math.cos(u * TAU), R * Math.sin(u * TAU)]; }, i & 1 ? GOLD : RED, 0, { c: [.245 + i * .043, .08, 0] });
  rod([[.075, .41], [.1, .43], [.102, .46], [.07, .47]], STEEL); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + Math.PI / 2, c = Math.cos(a), q = Math.sin(a); m.pipe([[.45, .08 + q * .085, c * .085], [.53, .08 + q * .1, c * .1], [.6, .08 + q * .035, c * .035]], [.02, .02, .009], GOLD, 0, 7); }
  m.lump([.52, .08, 0], [.045, .045, .045], '#ffe27a', 9, 1, 12, { glow: 1.3 });
  m.lump([-.02, .225, 0], [.115, .042, .042], '#58e8dc', 0, .8, 16, { glow: .75 }); for (const x of [-.13, .09]) m.turn({ x, y: .225, pts: [[.044, 0], [.054, .008], [.054, .032], [.03, .042]], seg: 12, color: GOLD, axis: 'x' }).turn({ x: x + .042, y: .225, pts: [[.03, 0], [0, .002]], seg: 12, color: GOLD, axis: 'x' }).turn({ x, y: .225, pts: [[0, -.001], [.044, 0]], seg: 12, color: GOLD, axis: 'x' });
  m.lump([-.02, .18, 0], [.05, .03, .02], BASE, 0, .7, 10).lump([-.13, -.09, 0], [.052, .125, .045], BASE, 0, .6, 14).pipe([[-.07, -.02, 0], [-.01, -.075, 0], [-.05, -.13, 0], [-.1, -.13, 0]], [.012, .012, .012, .012], STEEL, 0, 7);
  m.lump([.0, .08, .098], [.055, .032, .014], DARK, 0, .5, 12); for (const x of [-.026, 0, .026]) m.lump([x, .08, .111], [.009, .018, .005], x > .01 ? '#ffc233' : '#7ff0c0', 0, .6, 8, { glow: 1 });
  m.pipe([[-.3, .1, .04], [-.36, .02, .06], [-.28, -.06, .07], [-.18, -.02, .06]], [.018, .02, .02, .018], RED, 0, 8);
  o.tool = m.done();
  m = new M(); m.lump([-.13, -.1, 0], [.095, .1, .1], '#ffc638', 0, .7, 16).lump([-.075, -.055, .062], [.05, .032, .036], '#ffc638', 0, .9, 10); for (let i = 0; i < 3; i++) m.lump([-.055, -.07 - i * .047, .02], [.05, .024, .075], '#f2ab20', 0, .8, 12);
  m.pipe([[-.17, -.13, 0], [-.3, -.2, 0], [-.52, -.31, 0], [-.78, -.44, 0]], [.075, .09, .105, .12], BLUE, 0, 16); m.pipe([[-.215, -.153, 0], [-.255, -.175, 0]], [.1, .1], RED, 0, 16); m.pipe([[-.4, -.25, 0], [-.43, -.265, 0]], [.112, .113], '#0f7f7c', 0, 16);
  o.hand = m.done();

  o.cube = new M().box(0, -.5, 0, 1, 1, 1, '#ffffff', 0, 0, .05).done();
  o.frame = (() => { const f = new M(), t = .03; for (const a of [-.5, .5]) for (const b of [-.5, .5]) { f.slab(0, a + .5 - t / 2, b, 1.02, t, t, '#ffffff', 0, 1); f.slab(a, b + .5 - t / 2, 0, t, t, 1.02, '#ffffff', 0, 1); f.slab(a, 0, b, t, 1, t, '#ffffff', 0, 1); } return f.done(); })();
  o.arrow = (() => { const f = new M(), c = [1, 1, 1], P = (x, z) => [x, 0, z]; f.tri(P(.95, 0), P(.6, -.26), P(.6, .26), c, 0, 1); f.quad(P(.6, .1), P(.6, -.1), P(.2, -.1), P(.2, .1), c, 0, 1); return f.done(); })();

  // ---- Items, white so the instance colour shows ---------------------------------------------
  o.chunk = new M().turn({ y: .13, pts: [[0, -.12], [.13, -.05], [.12, .07], [0, .13]], seg: 7, color: p => p ? '#ffffff' : '#8a8690', smooth: false }).done();
  o.shard = new M().turn({ y: .16, pts: [[0, -.15], [.09, -.02], [.05, .12], [0, .2]], seg: 6, color: '#ffffff', glow: .7, smooth: false }).done();
  o.ingot = (() => { const f = new M(), a = [.15, .09], b = [.1, .055], c = [1, 1, 1], P = (r, y, i) => [[-r[1], y, r[0]], [r[1], y, r[0]], [r[1], y, -r[0]], [-r[1], y, -r[0]]][i & 3]; f.quad(P(b, .13, 0), P(b, .13, 1), P(b, .13, 2), P(b, .13, 3), c); for (let i = 0; i < 4; i++) f.quad(P(a, 0, i), P(a, 0, i + 1), P(b, .13, i + 1), P(b, .13, i), c); return f.done(); })();
  o.plate = new M().box(0, 0, 0, .3, .07, .3, '#ffffff', 0, 0, .03).turn({ y: .068, pts: [[0, .006], [.07, .006], [.075, 0]], seg: 12, color: RED }).done();
  o.chip = new M().slab(0, 0, 0, .3, .05, .24, '#ffffff').slab(0, .05, 0, .13, .05, .13, '#33313d').slab(.1, .05, .07, .04, .03, .04, '#ffe08a', 0, 1).done();
  o.cell = new M().turn({ pts: [[0, 0], [.1, 0], [.1, .05], [.085, .06], [.085, .18], [.1, .19], [.1, .24], [0, .24]], seg: 10, color: p => p < 3 || p > 4 ? '#55505f' : '#ffffff', glow: .6, smooth: false }).done();

  // ---- Ground cover ----------------------------------------------------------------------------
  // Grass: fat, round-tipped blades, dark at the root and bright at the tip. Normals fan out so a flat blade looks round.
  m = new M();
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4 + .3, r = .04 + (i % 3) * .06, h = .3 + (i * 37 % 10) * .024, c = Math.cos(a), q = Math.sin(a), f = a + 1.2 + (i % 4) * .7, fx = Math.cos(f), fz = Math.sin(f), w = .043 + (i % 3) * .006, lean = .07 + (i % 4) * .035;
    const P = (t, k) => { const e = lean * t * t, W = w * (t < .7 ? .82 + t * .3 : 1.03 * Math.sqrt(Math.max(0, 1 - ((t - .7) / .32) ** 2))) * k; return [c * (r + e) + fx * W, h * t, q * (r + e) + fz * W]; }, N = k => unit([c * .5 + fx * k * .8, .75, q * .5 + fz * k * .8]), col = t => { const v = .3 + .74 * t; return [v * (.96 + .08 * t), v, v * (1.04 - .12 * t)]; }, L = [0, .42, .7, .9, 1];
    for (let j = 0; j < 4; j++) { const t0 = L[j], t1 = L[j + 1]; for (const [t, k] of [[t0, 1], [t0, -1], [t1, -1], [t0, 1], [t1, -1], [t1, 1]]) m.vert(P(t, k), N(k), col(t), 12, 0); }
  }
  o.tuft = m.done();
  m = new M(); // a flower with six rounded petals and a leaf or two
  m.slab(0, 0, 0, .022, .34, .022, '#4c9a38', 12); for (const [a, y] of [[.4, .1], [3.4, .15]]) { const c = Math.cos(a), q = Math.sin(a), n = [0, 1, 0]; for (const p of [[0, y, 0], [c * .1 - q * .04, y + .07, q * .1 + c * .04], [c * .19, y + .06, q * .19], [0, y, 0], [c * .19, y + .06, q * .19], [c * .1 + q * .04, y + .07, q * .1 - c * .04]]) m.vert(p, n, rgb('#5fae3e'), 12, 0); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, c = Math.cos(a), q = Math.sin(a), P = (r, w, y) => [c * r - q * w, .35 + y, q * r + c * w], A = P(.02, 0, 0), Bb = P(.085, .05, .03), C = P(.15, .034, .05), D = P(.165, 0, .05), E = P(.15, -.034, .05), F = P(.085, -.05, .03); for (const [x, k] of [[A, .7], [Bb, .95], [C, 1.1], [A, .7], [C, 1.1], [D, 1.2], [A, .7], [D, 1.2], [E, 1.1], [A, .7], [E, 1.1], [F, .95]]) m.vert(x, unit([c * .25, 1, q * .25]), [k, k, k], 12, .12); }
  m.lump([0, .368, 0], [.045, .03, .045], '#ffd23f', 12, 1, 8, { glow: .3 });
  o.flower = m.done();
  o.pebble = new M().stone([0, .05, 0], [.24, .15, .2], '#c9c9c9', 3).stone([.25, .02, .12], [.11, .08, .1], '#c9c9c9', 8, 0, 6, 4).done();
  m = new M(); for (const [x, z, h, r, tx, tz] of [[0, 0, .62, .11, .05, 0], [.15, .06, .4, .08, .16, .05], [-.12, .1, .34, .075, -.12, .08], [.02, -.15, .3, .07, 0, -.14]]) m.turn({ x, z, pts: [[r * .8, -.1], [r, h * .6], [0, h]], seg: 6, color: p => p ? '#ffffff' : '#c9c9d6', glow: .35, smooth: false, bend: y => [tx * y / h, tz * y / h] }); o.crystals = m.done();
  o.boulder = new M().stone([0, .42, 0], [.5, .44, .46], '#cfcfcf', 5, 0, 9, 6).done();

  // ---- Wildlife --------------------------------------------------------------------------------
  m = new M();
  m.turn({ x: -.7, y: 0, z: 0, pts: [[0, 0], [.1, .15], [.17, .55], [.2, .9], [.12, 1.25], [0, 1.4]], seg: 12, color: '#ffffff', axis: 'x' }).turn({ x: -1.9, y: 0, z: 0, pts: [[0, 0], [.025, .6], [.05, 1.25]], seg: 6, color: '#d9d9e6', axis: 'x' });
  for (const s of [1, -1]) { const n = [0, 1, 0], P = [[.45, 0, s * .12], [.1, 0, s * 1.5], [-.45, 0, s * .95], [-.5, 0, s * .1]], c = [[1, 1, 1], [.55, .55, .7], [.7, .7, .82], [1, 1, 1]]; for (const T of [[0, 1, 2], [0, 2, 3]]) { for (const i of T) m.vert(P[i], n, c[i], s > 0 ? 14 : 15, 0); for (const i of [T[0], T[2], T[1]]) m.vert(P[i], [0, -1, 0], c[i].map(v => v * .8), s > 0 ? 14 : 15, 0); } m.blob(.55, .06, s * .13, .045, 1, '#2a2436', 0, 0, 6, 4); }
  o.ray = m.done();
  // Hopper: an egg with ears. White parts take the colour of the planet.
  m = new M();
  m.surf(span(20), span(14), (u, v) => { const q = u * TAU, w = (v - .5) * Math.PI, y = Math.sin(w), k = Math.cos(w) * (1 - y * .14); return [.31 * k * Math.cos(q), .42 + .3 * y, .3 * k * Math.sin(q)]; }, (u, v) => { const f = Math.max(0, Math.cos(u * TAU)) ** 1.5 * Math.max(0, 1 - Math.abs(v - .42) * 2.6); return lerp([.86, .86, .9].map(x => x * (.7 + v * .4)), [1.15, 1.08, .95], Math.min(1, f * 1.4)); }, 0, { c: [0, .42, 0] });
  for (const q of [1, -1]) {
    m.lump([.235, .53, q * .115], [.055, .082, .07], '#fffaf0', 0, 1, 12, { glow: .1 }).lump([.268, .53, q * .108], [.032, .058, .046], '#2a1f38', 0, 1, 12).lump([.294, .553, q * .1], [.01, .016, .014], '#ffffff', 0, 1, 6, { glow: 1 });
    m.pipe([[-.02, .64, q * .12], [-.05, .84, q * .19], [-.13, 1.04, q * .2]], [.06, .075, .02], '#f4f4f4', 0, 10).pipe([[.022, .7, q * .135], [.004, .86, q * .185], [-.07, .99, q * .195]], [.02, .036, .01], '#ff9fb0', 0, 8);
    m.lump([.05, .055, q * .13], [.135, .055, .075], '#e6dccb', q > 0 ? 7 : 8, .8, 12);
  }
  m.lump([.315, .47, 0], [.018, .016, .022], '#ff8c9c', 0, 1, 8).lump([-.3, .42, 0], [.09, .09, .09], '#ffffff', 0, 1, 10, { glow: .15 });
  o.hopper = m.done();
  o.mote = new M().blob(0, 0, 0, .5, 1, '#ffffff', 0, 1.2, 5, 3).done();

  // The little brother has his own file, with a skeleton.
  Object.assign(o, buildTater(M)); { const q = buildTater(M, true); o.sam = q.bro; }
  Object.assign(o, buildMonsters(M));
  o.puff = new M().blob(0, 0, 0, .5, .92, '#ffffff', 0, 0, 9, 6).done();
  return o;
}

// Trees and stones depend on the planet's palette, so they are rebuilt on landing. Key: tree<kind>_<height>.
// Trunks are part 25 and leaves part 13: both clear out of the way of the drone, and leaves get a leafy surface.
export function buildPlants(pal, kind) {
  const o = {}, bark = rgb(pal.stalk), dark = bark.map(v => v * .5), leafA = rgb(pal.cap), leafB = rgb(pal.leaf2), bloom = rgb(pal.bloom), tone = c => { const g = c[1] > c[0]; return [c.map((v, i) => v * (g ? [.4, .52, .7] : [.74, .46, .62])[i]), c, c.map((v, i) => Math.min(1.1, v * 1.18 + [.1, .09, .02][i]))]; };
  const rnd = seed => { let a = seed * 7919 + 13; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; };
  // A ball of leaves: a lumpy surface, darker underneath, with loose leaves standing off it so the outline is soft.
  const puff = (m, x, y, z, R, col, seed, sy = .86) => {
    const [lo, md, hi] = tone(col), shade = t => t < .5 ? lerp(lo, md, t * 2) : lerp(md, hi, t * 2 - 1), n = R > 1.4 ? 16 : 11, bump = (a, b) => 1 + .05 * Math.sin(a * 5 + seed) * Math.cos(b * 4 + seed * 2) + .035 * Math.sin(a * 9 - seed * 3 + b * 6);
    m.surf(span(n), span(n * .7 | 0), (u, v) => { const a = u * TAU, b = (v - .5) * Math.PI, k = R * bump(a, b); return [x + k * Math.cos(b) * Math.cos(a), y + k * sy * Math.sin(b), z + k * Math.cos(b) * Math.sin(a)]; }, (u, v) => shade(Math.max(0, Math.min(1, v * 1.05 - .05))), 13, { c: [x, y, z] });
    const r = rnd(seed + R * 10 | 0), N = Math.round(26 + R * R * 26);
    for (let i = 0; i < N; i++) { const h = 1 - 2 * (i + .5) / N, a = i * 2.39996 + seed, q = Math.sqrt(1 - h * h), d = [q * Math.cos(a), h, q * Math.sin(a)], k = R * bump(a, Math.asin(h)) * .985, c = [x + d[0] * k, y + d[1] * k * sy, z + d[2] * k], w = (.1 + r() * .06) * (.8 + R * .22), l = w * 1.9, f = r() * TAU; let t = unit([d[1] * Math.cos(f) - d[2] * Math.sin(f) + .01, d[2] * Math.cos(f) - d[0] * Math.sin(f), d[0] * Math.sin(f) - d[1] * Math.cos(f)]); const e = t[0] * d[0] + t[1] * d[1] + t[2] * d[2]; t = unit(t.map((v, j) => v - d[j] * e)); const s = [d[1] * t[2] - d[2] * t[1], d[2] * t[0] - d[0] * t[2], d[0] * t[1] - d[1] * t[0]], up = .5 + r() * .35;
      const A = c.map((v, j) => v - t[j] * w * .4 - d[j] * .03), Bb = c.map((v, j) => v + s[j] * w * .55 + t[j] * w * .5 + d[j] * l * up * .3), C = c.map((v, j) => v + t[j] * l + d[j] * l * up * .75), D = c.map((v, j) => v - s[j] * w * .55 + t[j] * w * .5 + d[j] * l * up * .3), g = shade(Math.max(0, Math.min(1, h * .5 + .5 + (r() - .4) * .45)));
      for (const T of [[A, Bb, C], [A, C, D]]) { for (const p of T) m.vert(p, d, g, 13, 0); for (const p of [T[0], T[2], T[1]]) m.vert(p, d, g.map(v => v * .8), 13, 0); } }
  };
  const trunk = (m, pts, rad) => m.pipe(pts, rad, v => lerp(dark, bark, Math.min(1, .25 + v * 1.1)), 25, 9);
  const roots = (m, r, n = 5) => { for (let i = 0; i < n; i++) { const a = i / n * TAU + .5, c = Math.cos(a), q = Math.sin(a); m.pipe([[c * r * .3, .42, q * r * .3], [c * r, .1, q * r], [c * r * 1.75, -.18, q * r * 1.75]], [r * .5, r * .42, r * .2], () => lerp(dark, bark, .35), 25, 6); } };
  if (kind === 0) for (let t = 2; t <= 6; t++) { // round leafy trees
    const m = new M(), big = t > 4, a = t % 2 ? leafB : leafA, b = t === 4 || t === 6 ? leafB : leafA, L = .16 * t;
    trunk(m, [[0, -.4, 0], [.04, t * .3, .03], [-.12 * L, t * .65, .05], [.1 * L, t + .5, 0]], big ? [.46, .33, .27, .16] : [.34, .24, .2, .12]); roots(m, big ? .44 : .32);
    if (big) { trunk(m, [[0, t * .45, .02], [.75, t * .62, .3], [1.45, t * .78, .5]], [.2, .15, .1]); trunk(m, [[-.03, t * .55, 0], [-.7, t * .74, -.4], [-1.2, t * .9, -.75]], [.18, .13, .09]);
      puff(m, .1, t + 1.15, 0, 2.05, a, t); puff(m, 1.6, t * .78 + .45, .55, 1.08, b, t + 3); puff(m, -1.35, t * .9 + .35, -.85, 1.2, a, t + 7); puff(m, -.5, t + .5, 1.45, .95, b, t + 11); }
    else { puff(m, .06, t + .75, 0, 1.38, a, t); puff(m, .85, t + .1, .6, .72, b, t + 5); if (t > 2) { trunk(m, [[0, t * .5, 0], [-.55, t * .7, .2]], [.12, .08]); puff(m, -.85, t * .8 + .2, .25, .62, a, t + 9); } }
    o[`tree0_${t}`] = m.done();
  }
  if (kind === 1) for (let t = 3; t <= 6; t++) { // ringed stalks with drooping arms and hanging bulbs
    const m = new M(), sway = y => [Math.sin(y / t * 2.2) * .18, Math.sin(y / t * 3 + 1) * .12 - .1], n = Math.round(t * 2.6), frond = lerp(leafA, rgb('#5fd0a0'), .55), rl = leafB;
    for (let i = 0; i < n; i++) { const y = -.2 + i / n * (t + .1), h = (t + .1) / n, r = .46 - .3 * (i / n) ** .7, c = sway(y); m.turn({ x: c[0], y, z: c[1], pts: [[r * .8, 0], [r * 1.08, h * .3], [r * 1.02, h * .72], [r * .78, h * 1.04]], seg: 12, color: p => lerp(dark, bark, p === 0 ? .25 : p === 1 ? 1 : .7), part: 25 }); }
    roots(m, .36, 6); const c = sway(t), top = [c[0], t + .1, c[1]]; m.lump(top, [.42, .16, .42], leafA, 13, 1, 14).lump([top[0], top[1] + .16, top[2]], [.22, .2, .22], tone(leafA)[2], 13, 1, 12);
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + .2, ca = Math.cos(a), q = Math.sin(a), L = 1.05 + (i * 7 % 5) * .16, up = .34 + (i % 3) * .1, dr = .55 + (i * 3 % 4) * .22, P = k => [top[0] + ca * L * k, top[1] + .06 + up * Math.sin(k * 2.3) - (k > .72 ? (k - .72) * dr * 2.4 : 0), top[2] + q * L * k], e = P(1);
      m.pipe([0, .25, .5, .75, 1].map(P), [.07, .06, .052, .042, .03], v => lerp(frond.map(x => x * .55), frond, .3 + v), 13, 6); m.lump([e[0], e[1] - .16, e[2]], [.13, .2, .13], (u, v) => lerp(tone(rl)[2], tone(rl)[0], v * .8), 13, 1, 9, { glow: .35 }).lump([e[0], e[1] - .01, e[2]], [.075, .05, .075], leafA, 13, 1, 7); }
    for (const [x, y, z, k] of [[1, t - .55, 0, 1], [-1, t - 1.45, 0, 2], [0, t - 1.5, 1, 3]]) { const s0 = sway(y); m.pipe([[s0[0], y - .3, s0[1]], [x * .5, y + .05, z * .5], [x * .85, y - .05, z * .85]], [.07, .06, .04], frond.map(v => v * .7), 25, 6).lump([x * .88, y - .28, z * .88], [.2, .27, .2], (u, v) => lerp(tone(k & 1 ? rl : leafA)[2], tone(k & 1 ? rl : leafA)[0], v), 13, 1, 10, { glow: .3 }); }
    o[`tree1_${t}`] = m.done();
  }
  if (kind === 2) for (let t = 1; t <= 3; t++) { // low forked trees carrying a bunch of puffs
    const m = new M(), H = t + .3, cs = [leafA, leafB, leafA]; trunk(m, [[0, -.4, 0], [.05, H * .4, 0], [0, H * .8, .04]], [.42, .3, .24]); roots(m, .4, 5);
    [[1.05, H + .55, .15, 1.02, 0], [-.85, H + .85, .65, 1.12, 1], [-.35, H + .5, -1.05, .92, 2], [.15, H + 1.75, -.05, 1.02, t & 1]].forEach(([x, y, z, R, k], i) => { trunk(m, [[0, H * .72, .03], [x * .45, H * .8 + (y - H) * .3, z * .45], [x * .95, y - R * .45, z * .95]], [.17, .12, .08]); puff(m, x, y, z, R, cs[(k + t) % 3], t * 5 + i * 3); });
    o[`tree2_${t}`] = m.done();
  }
  // Standing stones: big leaning slabs with worn edges, paler towards the top, sometimes with a lawn on their heads.
  const rock = rgb(pal.rock), rt = [rock.map(v => v * .5), rock, rock.map((v, i) => Math.min(1.1, v * 1.28 + .03))], grass = rgb(pal.top);
  STONES.forEach((list, k) => {
    const m = new M();
    list.forEach(([px, pz, w, d, h, a, lx, lz], i) => {
      const r = rnd(k * 9 + i + 1), j = Array.from({ length: 8 }, () => (r() - .5) * .16), slope = (r() - .5) * .5, ca = Math.cos(a), sa = Math.sin(a), b = Math.min(.2, w * .13), H = h + .7;
      const out = (y, k2) => { const t = (y + .7) / H, sh = 1.04 - .16 * t; return [[1, 1], [-1, 1], [-1, -1], [1, -1]].flatMap(([sx, sz], q) => { const X = sx * (w / 2 * sh + j[q] * .8), Z = sz * (d / 2 * sh + j[q + 4] * .8); return sx * sz > 0 ? [[X * k2, (Z - sz * b) * k2], [(X - sx * b) * k2, Z * k2]] : [[(X - sx * b) * k2, Z * k2], [X * k2, (Z - sz * b) * k2]]; }); };
      const tr = ([x, z], y) => { const X = x * ca - z * sa, Z = x * sa + z * ca; return [px + X + lx * Math.max(0, y), y + (y > h - .5 ? slope * x * .5 : 0), pz + Z + lz * Math.max(0, y)]; }, ys = [-.7, h * .22, h * .22 + .05, h * .6, h * .6 + .05, h - b, h], ks = [1.03, 1.02, .985, 1, .97, 1, 1 - b * 1.5 / Math.min(w, d)], R = ys.map((y, q) => out(y, ks[q]).map(p => tr(p, y)));
      for (let q = 0; q < ys.length - 1; q++) for (let e = 0; e < 8; e++) { const f = (e + 1) % 8, t = Math.max(0, (ys[q] + ys[q + 1]) / 2 / h), sm = q === 1 || q === 3, col = lerp(rt[0], rt[1], Math.min(1, .25 + t * 1.3)).map(v => v * (e & 1 ? 1 : 1.14) * (sm ? .62 : 1) * (.94 + .12 * r())), cl = q === ys.length - 2 ? rt[2] : col; m.quad(R[q][f], R[q][e], R[q + 1][e], R[q + 1][f], cl, 25); }
      const T = R.at(-1), c = T.reduce((p, v) => p.map((x, q) => x + v[q] / 8), [0, 0, 0]); for (let e = 0; e < 8; e++) m.tri(T[(e + 1) % 8], T[e], c, pal.moss ? grass.map(v => v * .9) : rt[2], 25);
      if (pal.moss) { const E = 32, edge = Array.from({ length: E }, (_, q) => { const t = q / E * 8, g = t | 0, A = T[g], Bb = T[(g + 1) % 8]; return A.map((v, x) => v + (Bb[x] - v) * (t - g)); }), drop = edge.map((_, q) => .1 + r() * .16 + (q % 5 === 0 ? r() * .4 : 0)), loop = (k2, dy, dr) => edge.map((p, q) => [c[0] + (p[0] - c[0]) * k2, p[1] + dy + Math.sin(q * 2.1) * .025 - (dr ? drop[q] : 0), c[2] + (p[2] - c[2]) * k2]), RR = [loop(.45, .2), loop(.86, .16), loop(1.07, .05), loop(1.1, -.06), loop(1.075, -.02, 1)], tones = [grass.map((v, x) => v * [1.3, 1.2, .8][x]), grass.map(v => v * 1.08), grass, grass.map(v => v * .55)], ctr = [c[0], c[1] + .22, c[2]];
        const Nn = (p, l) => unit([(p[0] - c[0]) * [.15, .5, 1.6, 2][l], 1.2 - l * .3, (p[2] - c[2]) * [.15, .5, 1.6, 2][l]]); for (let l = 0; l < 4; l++) for (let q = 0; q < E; q++) { const f = (q + 1) % E, A = RR[l][q], Bb = RR[l][f], C = RR[l + 1][f], D = RR[l + 1][q], k0 = Math.max(0, l - 1), g = tones[l]; for (const [p, L] of [[Bb, k0], [A, k0], [D, l], [Bb, k0], [D, l], [C, l]]) m.vert(p, Nn(p, L), L === l ? g : tones[k0], 13, 0); } for (let q = 0; q < E; q++) for (const p of [RR[0][(q + 1) % E], ctr, RR[0][q]]) m.vert(p, [0, 1, 0], tones[0], 13, 0); }
    });
    for (let i = 0; i < 5; i++) { const a = i * 2.2 + k, q = 1.9 + (i * 5 % 3) * .35; m.stone([Math.cos(a) * q, .08, Math.sin(a) * q * .85], [.3 + (i % 3) * .12, .24 + (i % 2) * .1, .28 + (i % 3) * .08], rt[1], k * 7 + i, 25, 7, 4); }
    o['stone' + k] = m.done();
  });
  return o;
}
