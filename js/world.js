// Planet generation, voxel storage and chunk meshing. No graphics calls in here.
// The world is 128 x 128 columns and wraps on X and Z, so walking straight brings you home.
//
// The rules of the game run on whole blocks. What you see is smoother: every corner of the ground
// slides to the average of the real surface crossings around it, so hills are hills and not stairs.
// Under machines and man-made blocks the corners stay on the grid, which levels the ground there.

export const W = 128, H = 56, CH = 16, NC = W / CH;
export const B = { AIR: 0, TOP: 1, SOIL: 2, ROCK: 3, DEEP: 4, IRON: 5, COPPER: 6, CRYSTAL: 7, SPENT: 8, LIQ: 9,
  STALK: 10, CAP: 11, PANEL: 12, LAMP: 13, BED: 14, SAND: 15, PAD: 16, RELIC: 17 };
export const ORE_ITEM = { 5: 'ironOre', 6: 'copperOre', 7: 'crystal' };
export const ORE_UNITS = 40;

export const idx = (x, y, z) => (x & 127) | ((z & 127) << 7) | (y << 14);
export const wrap = v => ((v % W) + W) % W;
// Shortest signed distance on the wrapped axis.
export const delta = d => d - W * Math.round(d / W);
export const opaque = b => b !== 0 && b !== B.LIQ;
export const flora = b => b === B.STALK || b === B.CAP;
export const ground = b => b !== 0 && b !== B.LIQ && b !== B.STALK && b !== B.CAP;
export const made = b => b === B.PANEL || b === B.LAMP || b === B.PAD || b === B.RELIC;

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Perlin noise whose lattice repeats every `per` cells on X and Z, which is what makes the planet seamless.
function makeNoise(rand) {
  const p = new Uint8Array(512);
  const s = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = (rand() * (i + 1)) | 0; [s[i], s[j]] = [s[j], s[i]]; }
  for (let i = 0; i < 512; i++) p[i] = s[i & 255];
  const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
  const grad = (h, x, y, z) => {
    h &= 15;
    const u = h < 8 ? x : y, v = h < 4 ? y : (h === 12 || h === 14 ? x : z);
    return ((h & 1) ? -u : u) + ((h & 2) ? -v : v);
  };
  const mod = (a, n) => ((a % n) + n) % n;
  return function noise(x, y, z, per) {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
    x -= X; y -= Y; z -= Z;
    const x0 = mod(X, per), x1 = mod(X + 1, per), z0 = mod(Z, per), z1 = mod(Z + 1, per);
    const y0 = Y & 255, y1 = (Y + 1) & 255;
    const u = fade(x), v = fade(y), w = fade(z);
    const h = (a, b, c) => p[p[p[a] + b] + c];
    const l = (a, b, t) => a + (b - a) * t;
    return l(
      l(l(grad(h(x0, y0, z0), x, y, z), grad(h(x1, y0, z0), x - 1, y, z), u),
        l(grad(h(x0, y1, z0), x, y - 1, z), grad(h(x1, y1, z0), x - 1, y - 1, z), u), v),
      l(l(grad(h(x0, y0, z1), x, y, z - 1), grad(h(x1, y0, z1), x - 1, y, z - 1), u),
        l(grad(h(x0, y1, z1), x, y - 1, z - 1), grad(h(x1, y1, z1), x - 1, y - 1, z - 1), u), v), w);
  };
}

// Hand-picked palettes. Colours are sRGB hex, converted to linear in the renderer. leaf and leaf2 are the
// two leaf colours, bloom the flowers, moss: 1 grows grass on top of the standing stones.
export const PALETTES = [
  { key: 'meadow', grass: 'green', top: '#56b32a', soil: '#8d5f45', rock: '#8c8296', deep: '#4c4560', sand: '#f4dfa6', liq: '#25b8e6', stalk: '#a34f52', cap: '#4fb52f', leaf2: '#c6d62c', bloom: '#ff9a2b', zen: '#1f86e6', hor: '#c4ebff', giant: '#a9d3f2', cloud: '#ffffff', moss: 1 },
  { key: 'coral', grass: 'teal', top: '#12a58c', soil: '#8b4a63', rock: '#ee7d5c', deep: '#7a3550', sand: '#ffe6b0', liq: '#3f8cf2', stalk: '#fbe6cc', cap: '#ffcf3a', leaf2: '#ff6d92', bloom: '#ff6d92', zen: '#2f74e8', hor: '#ffe3cc', giant: '#ff9f8a', cloud: '#fff0e2' },
  { key: 'harvest', grass: 'orange', top: '#ec9d22', soil: '#b9442c', rock: '#a294aa', deep: '#643a50', sand: '#ffe3a4', liq: '#2fb4ea', stalk: '#8c4152', cap: '#ff932a', leaf2: '#ea4560', bloom: '#fff3d0', zen: '#2a90ee', hor: '#d3eeff', giant: '#ffd0a6', cloud: '#ffffff' },
  { key: 'ember', grass: 'purple', top: '#7a3fb0', soil: '#432a56', rock: '#5a4f72', deep: '#30283f', sand: '#c8a08c', liq: '#ff6d2a', stalk: '#e8d6c4', cap: '#ff7a2c', leaf2: '#ffc83c', bloom: '#ffc83c', zen: '#b8407c', hor: '#ffb46a', giant: '#f6dcb8', cloud: '#ffb894' },
  { key: 'frost', grass: 'white', top: '#c4dcf4', soil: '#8fb2e6', rock: '#7a90e8', deep: '#454f9c', sand: '#d8e8fa', liq: '#1fd6c4', stalk: '#51479a', cap: '#ff7cba', leaf2: '#ffc0dc', bloom: '#ffd23f', zen: '#3f78ea', hor: '#ffd3ea', giant: '#ffe0a8', cloud: '#ffffff', moss: 1 },
  { key: 'sapphire', grass: 'blue', top: '#1a52cc', soil: '#27367c', rock: '#f2a81d', deep: '#a55f1e', sand: '#ffd98c', liq: '#4fe0ea', stalk: '#7c2ba0', cap: '#e63c92', leaf2: '#ff8c2e', bloom: '#ff7c30', zen: '#6b479f', hor: '#ffbea6', giant: '#ffce9c', cloud: '#ffcfae' },
];

// Standing stones: a few shapes, each a handful of leaning blocks. [x, z, width, depth, height, turn, lean x, lean z].
// The same numbers build the model and decide which cells are solid.
export const STONES = [
  [[0, 0, 2.5, 1.7, 6.2, .12, .1, .03], [-1.7, .5, 1.7, 1.5, 3.7, -.2, -.05, .06], [1.5, .9, 1.4, 1.3, 1.9, .5, .1, 0]],
  [[0, 0, 3.1, 2, 2.9, .1, .04, 0], [1.6, 1.1, 1.8, 1.6, 1.7, -.4, .1, .1], [-1.8, -.7, 1.5, 1.4, 1.5, .3, -.1, 0]],
  [[-.6, 0, 2, 1.8, 7.6, 0, -.04, .02], [1.1, .4, 1.7, 1.5, 5.1, .25, .09, .04], [.2, -1.6, 1.6, 1.2, 2.4, -.15, 0, -.1]],
  [[0, 0, 2.7, 1.5, 5.2, -.1, .3, 0], [-1.5, .9, 1.9, 1.5, 2.2, .35, -.06, .1], [-1.3, -1.1, 1.2, 1.1, 1.3, .1, 0, 0]],
];

const STYLES = ['hills', 'mesas', 'spires', 'craters'];
const STYLE_NAME = { hills: 'Rolling hills', mesas: 'Stepped mesas', spires: 'Stone spires', craters: 'Old craters' };

function planetName(r) {
  const a = ['Ves', 'Kor', 'Tha', 'Ilu', 'Bre', 'Osk', 'Mar', 'Quil', 'Hal', 'Zem', 'Dru', 'Ael', 'Nim', 'Ruk', 'Sol'];
  const b = ['a', 'o', 'i', 'e', 'u', 'ae', 'ou'];
  const c = ['dra', 'ven', 'sk', 'lith', 'mir', 'nox', 'ran', 'tis', 'gan', 'bel', 'rho', 'qet'];
  const pick = l => l[(r() * l.length) | 0];
  return pick(a) + pick(b) + pick(c) + ' ' + (2 + ((r() * 97) | 0));
}

export class World {
  // stones: false for games saved before there were any, so nothing appears inside an old factory.
  constructor(seed, n, stones = true) {
    this.seed = seed; this.n = n; this.stones = stones;
    this.blocks = new Uint8Array(W * W * H);
    this.top = new Uint8Array(W * W);      // highest ground block in each column
    this.hy = new Uint8Array(W * W);       // natural surface block, and how far the true surface sits from its top
    this.off = new Float32Array(W * W);
    this.mod = new Uint8Array(W * W);      // 1 once a column's surface has been dug or built on
    this.pin = new Uint8Array(W * W * H);  // 1 where a machine stands
    this.trees = []; this.treeAt = new Map();
    this.ore = new Map();                  // idx -> units left, only for ore a drill has started on
    this.edits = new Map();                // idx -> block id, everything changed since generation
    this.rev = 0; this.cc = new Map(); this.ccRev = -1;  // corner cache for drawn()
    this.dirty = new Set();
    this.generate();
  }

  get(x, y, z) { return y < 0 ? B.BED : y >= H ? 0 : this.blocks[idx(x, y, z)]; }

  set(x, y, z, id) {
    if (y < 1 || y >= H) return;
    x &= 127; z &= 127;
    const i = idx(x, y, z), c = x | (z << 7), old = this.blocks[i];
    this.blocks[i] = id; this.edits.set(i, id); this.ore.delete(i);
    if (ground(old) !== ground(id) && (y === this.hy[c] || y === this.hy[c] + 1)) this.mod[c] = 1;
    if (flora(old) && !flora(id)) this.fell(i);
    this.fixTop(x, z); this.touch(x, z);
  }
  // Cutting any part of a plant takes the whole plant.
  fell(i) {
    const t = this.treeAt.get(i); if (!t || t.dead) return; t.dead = true;
    for (const c of t.cells) if (flora(this.blocks[c])) { this.blocks[c] = 0; this.edits.set(c, 0); }
  }
  setPin(x, y, z, v) { this.pin[idx(x, y, z)] = v; this.touch(x & 127, z & 127); }
  touch(x, z) { // smoothing and shading reach a few blocks, so neighbours may need a new mesh too
    this.rev++;
    const cx = x >> 4, cz = z >> 4;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const nx = (x & 15) + a * 3, nz = (z & 15) + b * 3, ox = nx < 0 ? -1 : nx > 15 ? 1 : 0, oz = nz < 0 ? -1 : nz > 15 ? 1 : 0;
      this.dirty.add(((cx + ox) & 7) | (((cz + oz) & 7) << 3));
    }
  }

  // ---- The visible surface ----
  // Offset of the drawn surface from the top of block (x, y, z), -0.5 to 0.5.
  offset(x, y, z) {
    const c = (x & 127) | ((z & 127) << 7);
    if (this.hy[c] !== y || this.mod[c]) return 0;
    const b = this.blocks[idx(x, y, z)]; if (!ground(b) || made(b) || ground(this.get(x, y + 1, z)) || this.pin[idx(x, y + 1, z)]) return 0;
    return this.off[c];
  }
  // How far a lattice corner moves. Average of every ground/air crossing on the 12 edges around it.
  corner(x, y, z, out) {
    let n = 0, dx = 0, dy = 0, dz = 0;
    for (let k = 0; k < 2; k++) for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const X = x - 1 + i, Y = y - 1 + j, Z = z - 1 + k, b = this.get(X, Y, Z);
      if (made(b) || (Y >= 0 && Y < H && this.pin[idx(X, Y, Z)])) { out[0] = out[1] = out[2] = 0; return; }
      G8[i | j << 1 | k << 2] = ground(b) ? 1 : 0;
    }
    for (let q = 0; q < 4; q++) {
      const i = q & 1, k = q >> 1, v = i | k << 2, h = q & 1 ? 2 : 0, l = h | (q >> 1) << 2, m = i | (q >> 1) << 1;
      if (G8[v] !== G8[v | 2]) { dx += i - .5; dz += k - .5; dy += G8[v] ? this.offset(x - 1 + i, y - 1, z - 1 + k) : 0; n++; }
      if (G8[l] !== G8[l | 1]) { dx += this.crag(x, y + (h >> 1), z + k, 0); dy += (h >> 1) - .5; dz += k - .5; n++; }
      if (G8[m] !== G8[m | 4]) { dz += this.crag(x + i, y + k, z, 40); dx += i - .5; dy += k - .5; n++; }
    }
    if (!n) { out[0] = out[1] = out[2] = 0; return; }
    out[0] = dx / n; out[1] = dy / n; out[2] = dz / n;
  }
  crag(x, y, z, s) { return this.noise(x * .5, y * .62 + s, z * .5, 64) * .62; }
  // How full a cell looks, 0 to 1. Used for soft normals and shading.
  fill(x, y, z) {
    if (y < 0) return 1; if (y >= H) return 0;
    const b = this.blocks[idx(x, y, z)];
    if (ground(b)) { const o = this.offset(x, y, z); return o < 0 ? 1 + o : 1; }
    if (y > 0) { const o = this.offset(x, y - 1, z); return o > 0 ? o : 0; }
    return 0;
  }
  // Height of the drawn ground at a point whose floor is the top of block Y - 1, relative to Y.
  lift(px, Y, pz) {
    const x = Math.floor(px), z = Math.floor(pz), u = px - x, v = pz - z, b = this.get(x, Y - 1, z);
    if (!ground(b) || made(b)) return 0;
    const c = this.corner.bind(this); c(x, Y, z, T3); const a = T3[1]; c(x + 1, Y, z, T3); const d = T3[1]; c(x, Y, z + 1, T3); const e = T3[1]; c(x + 1, Y, z + 1, T3);
    return (a * (1 - u) + d * u) * (1 - v) + (e * (1 - u) + T3[1] * u) * v;
  }

  // Exact height of the drawn ground at a point, as the closest upward-facing triangle to py. Null if there
  // is none within reach. Walks the same faces, corners and diagonals that meshChunk draws.
  drawn(px, py, pz, up = 1.3, down = 2.2) {
    if (this.ccRev !== this.rev || this.cc.size > 6000) { this.cc.clear(); this.ccRev = this.rev; }
    const X = Math.floor(px), Z = Math.floor(pz), corner = (x, y, z) => { const k = (x & 127) | ((z & 127) << 7) | (y << 14); let c = this.cc.get(k); if (!c) { c = [0, 0, 0]; this.corner(x, y, z, c); this.cc.set(k, c); } return c; };
    let best = null, bd = 99; const V = DV;
    for (let z = Z - 1; z <= Z + 1; z++) for (let x = X - 1; x <= X + 1; x++) for (let y = Math.max(0, Math.floor(py - down) - 1); y <= Math.floor(py + up); y++) {
      const id = this.get(x, y, z); if (!ground(id)) continue; const hard = made(id);
      for (const F of FACES) {
        if (F.a === 1 && F.s < 0 || ground(this.get(x + F.n[0], y + F.n[1], z + F.n[2]))) continue; const o1 = F.s > 0 ? 1 : 0; if (hard && F.a !== 1) continue;
        for (let c = 0; c < 4; c++) { const ax = x + (F.a === 0 ? o1 : 0) + F.u[0] * CU[c] + F.v[0] * CV[c], ay = y + (F.a === 1 ? o1 : 0) + F.u[1] * CU[c] + F.v[1] * CV[c], az = z + (F.a === 2 ? o1 : 0) + F.u[2] * CU[c] + F.v[2] * CV[c], p = V[c]; p[0] = ax - px; p[1] = ay; p[2] = az - pz; if (!hard) { const d = corner(ax, ay, az); p[0] += d[0]; p[1] += d[1]; p[2] += d[2]; } }
        const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2, rot = !hard && d2(V[0], V[2]) > d2(V[1], V[3]) + .001 ? 1 : 0;
        for (let t = 0; t < 2; t++) {
          const a = V[rot], b = V[(rot + 1 + t) & 3], c = V[(rot + 2 + t) & 3], D = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (Math.abs(D) < 1e-6) continue;
          const l0 = ((c[2] - b[2]) * c[0] + (b[0] - c[0]) * c[2]) / D, l1 = ((a[2] - c[2]) * c[0] + (c[0] - a[0]) * c[2]) / D * 1, l2 = 1 - l0 - l1, e = -1e-4; if (l0 < e || l1 < e || l2 < e) continue;
          const h = a[1] * l0 + b[1] * l1 + c[1] * l2; if (h > py + up || h < py - down) continue; const q = Math.abs(h - py); if (q < bd) { bd = q; best = h; }
        }
      }
    }
    return best;
  }

  fixTop(x, z) {
    let y = H - 1;
    while (y > 0 && !ground(this.blocks[idx(x, y, z)])) y--;
    this.top[(x & 127) | ((z & 127) << 7)] = y;
  }

  // First free cell above ground at or near a height. Plants do not count as ground.
  surface(x, z) {
    let y = H - 1;
    while (y > 0) { const b = this.blocks[idx(x, y, z)]; if (b && b !== B.LIQ && !flora(b)) break; y--; }
    return y + 1;
  }

  generate() {
    const r = rng(this.seed), noise = this.noise = makeNoise(r), n = this.n;
    const pal = PALETTES[n === 0 ? 0 : 1 + ((this.seed >>> 3) + n) % (PALETTES.length - 1)];
    const style = n === 0 ? 'hills' : STYLES[(r() * STYLES.length) | 0];
    this.name = n === 0 ? 'Ilumir 4' : planetName(r);
    this.pal = pal; this.style = style;
    this.gravity = n === 0 ? .8 : .45 + r() * .8;
    this.sun = n === 0 ? 1 : .6 + r() * .8;
    this.wind = n === 0 ? 1 : .5 + r() * 1.1;
    this.scarce = n === 0 ? null : ['copper', 'iron', 'crystal'][(r() * 3) | 0];
    this.traits = [STYLE_NAME[style],
      this.gravity < .65 ? 'Low gravity' : this.gravity > 1.05 ? 'Heavy gravity' : null,
      this.sun < .8 ? 'Dim sun' : this.sun > 1.2 ? 'Bright sun' : null,
      this.wind > 1.25 ? 'Strong wind' : this.wind < .75 ? 'Still air' : null,
      this.scarce ? 'Little ' + this.scarce : null].filter(Boolean);
    const SEA = this.sea = 17;

    const fbm = (x, z, k, o) => {
      let a = 0, amp = 1, tot = 0;
      for (let i = 0; i < o; i++) { a += amp * noise(x * k / W, i * 7.3, z * k / W, k); tot += amp; amp *= .5; k *= 2; }
      return a / tot;
    };
    const craters = Array.from({ length: 9 }, () => ({ x: r() * W, z: r() * W, r: 7 + r() * 11 }));
    const hm = new Float32Array(W * W);
    for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) {
      let h = 21 + fbm(x, z, 3, 4) * 22;
      const ridge = 1 - Math.abs(noise(x * 5 / W, 40, z * 5 / W, 5)) * 2;
      if (style === 'hills') h += Math.max(0, ridge - .45) * 16;
      if (style === 'mesas') { const s = 5, q = h / s, f = q - Math.floor(q); h = (Math.floor(q) + Math.min(1, Math.max(0, (f - .62) / .16))) * s + 2; }
      if (style === 'spires') h += Math.pow(Math.max(0, noise(x * 13 / W, 9, z * 13 / W, 13) + .1), 2) * 58;
      if (style === 'craters') for (const c of craters) {
        const d = Math.hypot(delta(x - c.x), delta(z - c.z)) / c.r;
        if (d < 1.35) h += d < 1 ? (d * d - .75) * c.r * .62 : (1.35 - d) / .35 * .25 * c.r * .62;
      }
      hm[x + z * W] = Math.min(H - 12, Math.max(5, h));
    }
    // Landing site: level ground around the ship, blended into the hills.
    const L = 64;
    let avg = 0, cnt = 0;
    for (let z = -8; z <= 8; z++) for (let x = -8; x <= 8; x++) { avg += hm[L + x + (L + z) * W]; cnt++; }
    avg = Math.max(SEA + 3, Math.min(27, Math.round(avg / cnt)));
    for (let z = -26; z <= 26; z++) for (let x = -26; x <= 26; x++) {
      const d = Math.hypot(x, z), i = L + x + (L + z) * W;
      const t = Math.min(1, Math.max(0, (d - 8) / 17)), s = t * t * (3 - 2 * t);
      hm[i] = avg * (1 - s) + Math.max(hm[i], SEA + 1.6) * s;
    }
    this.landing = { x: L, y: avg + 1, z: L };

    // Ore patches. The first three are always in walking distance of the ship.
    this.patches = [];
    const flat = (x, z) => {
      let a = 99, b = -99;
      for (let i = -3; i <= 3; i += 3) for (let j = -3; j <= 3; j += 3) { const h = hm[(wrap(x + i) | 0) + (wrap(z + j) | 0) * W]; a = Math.min(a, h); b = Math.max(b, h); }
      return (a <= SEA + 1 ? 50 : 0) + b - a;
    };
    const near = (kind, d0, d1, rad) => {
      let best = null, bs = 1e9;
      for (let i = 0; i < 40; i++) {
        const a = r() * 6.283, d = d0 + r() * (d1 - d0), x = L + Math.cos(a) * d, z = L + Math.sin(a) * d;
        const gap = Math.min(...this.patches.map(p => Math.hypot(p.x - x, p.z - z)), 99);
        const s = flat(x, z) + (gap < 13 ? 30 : 0);
        if (s < bs) { bs = s; best = { kind, x: x | 0, z: z | 0, r: rad, depth: 6 }; }
      }
      this.patches.push(best);
    };
    const sc = k => this.scarce === k ? .72 : 1;
    near(B.IRON, 12, 15, 3.9 * sc('iron')); near(B.COPPER, 13, 18, 3.6 * sc('copper')); near(B.CRYSTAL, 20, 27, 3.1 * sc('crystal'));
    const far = (kind, name, c) => {
      for (let i = 0; i < (this.scarce === name ? 1 : c); i++) {
        for (let k = 0; k < 20; k++) {
          const x = r() * W, z = r() * W;
          if (Math.hypot(x - L, z - L) < 30 || flat(x, z) > 12) continue;
          this.patches.push({ kind, x: x | 0, z: z | 0, r: 3.4 + r() * 3, depth: 5 + (r() * 5 | 0) }); break;
        }
      }
    };
    far(B.IRON, 'iron', 6); far(B.COPPER, 'copper', 6); far(B.CRYSTAL, 'crystal', 5);

    const b = this.blocks;
    for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) {
      const h = hm[x + z * W] | 0, home = Math.hypot(x - L, z - L), hs = Math.min(1, Math.max(0, (home - 7) / 14));
      this.hy[x + z * W] = h; this.off[x + z * W] = (hm[x + z * W] - h - .5) * hs;
      const steep = Math.max(Math.abs(hm[x + z * W] - hm[((x + 1) & 127) + z * W]), Math.abs(hm[x + z * W] - hm[x + ((z + 1) & 127) * W]));
      for (let y = 0; y <= Math.max(h, SEA); y++) {
        let id;
        if (y > h) id = B.LIQ;
        else if (y === 0) id = B.BED;
        else if (y < h - 9) id = B.DEEP;
        else if (y < h - 2 || steep > 1.7) id = B.ROCK;
        else if (h <= SEA + 1) id = B.SAND;
        else id = y === h ? B.TOP : B.SOIL;
        if (y > 2 && y <= h && home > 13 && h > SEA + 1) {
          const k = 9 / W, a = noise(x * k, y * .1, z * k, 9), c = noise(x * k + 50, y * .1 + 30, z * k, 9);
          const w = .075 - Math.max(0, y - (h - 5)) * .009;
          if (Math.abs(a) < w && Math.abs(c) < w) id = B.AIR;
        }
        b[idx(x, y, z)] = id;
      }
    }
    for (const p of this.patches) {
      const R = Math.ceil(p.r) + 1;
      for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) {
        const x = p.x + i, z = p.z + j, d = Math.hypot(i, j) / (p.r * (1 + .35 * noise(x * .5, 3, z * .5, 64)));
        if (d > 1) continue;
        const s = this.surface(x, z) - 1, dep = p.depth * (1 - d * d * .7);
        if (s <= SEA - 3) continue;
        for (let y = s; y > s - dep && y > 1; y--) { const q = idx(x, y, z); if (b[q] && b[q] !== B.LIQ) b[q] = p.kind; }
      }
      p.y = this.surface(p.x, p.z);
    }
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (Math.hypot(i, j) < 3.6) b[idx(L + i, avg, L + j)] = B.PAD;

    // Plants
    const kind = n % 3;
    for (let k = 0; k < 420; k++) {
      const x = (r() * W) | 0, z = (r() * W) | 0, y = this.surface(x, z);
      if (b[idx(x, y - 1, z)] !== B.TOP || Math.hypot(x - L, z - L) < 17 || y > H - 14) continue;
      if (noise(x * 6 / W, 77, z * 6 / W, 6) < -.02) continue;
      const tree = { x: x + .5, y, z: z + .5, cells: [], rot: (x * 7 + z * 13) % 6.283, s: .92 + ((x * 31 + z * 17) % 10) * .018 };
      const put = (a, c, d, id) => { const q = idx(x + a, y + c, z + d); if (!b[q]) { b[q] = id; tree.cells.push(q); this.treeAt.set(q, tree); } };
      if (kind === 0) {
        const t = 2 + (r() * 5 | 0), R = t > 4 ? 2 : 1; tree.t = t;
        for (let c = 0; c < t; c++) put(0, c, 0, B.STALK);
        for (let a = -R; a <= R; a++) for (let d = -R; d <= R; d++) if (Math.abs(a) + Math.abs(d) < R * 2) put(a, t, d, B.CAP);
        if (R === 2) for (let a = -1; a <= 1; a++) for (let d = -1; d <= 1; d++) put(a, t + 1, d, B.CAP);
      } else if (kind === 1) {
        const t = 3 + (r() * 4 | 0); tree.t = t; tree.rot = 0;
        for (let c = 0; c < t; c++) put(0, c, 0, B.STALK);
        put(1, t - 1, 0, B.CAP); put(-1, t - 2, 0, B.CAP); put(0, t, 0, B.CAP); put(0, t - 2, 1, B.CAP); put(0, t - 1, -1, B.CAP);
      } else {
        const t = 1 + (r() * 3 | 0); tree.t = t;
        for (let c = 0; c < t; c++) put(0, c, 0, B.STALK);
        for (let a = -1; a <= 1; a++) for (let d = -1; d <= 1; d++) for (let c = 0; c < 2; c++) if (c === 0 || !a || !d) put(a, t + c, d, B.CAP);
      }
      tree.model = `tree${kind}_${tree.t}`; this.trees.push(tree);
    }
    // Relic sites: a small ring of old stone with something still running in the middle.
    this.relics = [];
    for (let k = 0; k < 400 && this.relics.length < 3; k++) {
      const a = r() * 6.283, d = 34 + r() * 26, x = wrap(L + Math.cos(a) * d) | 0, z = wrap(L + Math.sin(a) * d) | 0;
      const h = this.surface(x, z);
      if (h <= SEA + 1 || h > H - 10 || flat(x, z) > (k < 200 ? 4 : 9)) continue;
      if (this.relics.some(q => Math.hypot(delta(q.x - x), delta(q.z - z)) < 34)) continue;
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
        const e = Math.hypot(i, j); if (e > 3.4) continue;
        for (let y = h; y < h + 7; y++) b[idx(x + i, y, z + j)] = 0;
        for (let y = h - 1; y > h - 5; y--) { const q = idx(x + i, y, z + j); if (y === h - 1 || !b[q] || b[q] === B.LIQ) b[q] = B.RELIC; }
      }
      for (const [i, j, t] of [[3, 0, 4], [-3, 0, 2], [0, 3, 3], [0, -3, 5], [2, 2, 1], [-2, -2, 2]]) for (let y = 0; y < t; y++) b[idx(x + i, h + y, z + j)] = B.RELIC;
      this.relics.push({ x: x + .5, y: h, z: z + .5, got: false });
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) this.mod[((x + i) & 127) | (((z + j) & 127) << 7)] = 1;
    }
    for (const t of this.trees) if (!flora(b[t.cells[0]])) t.dead = true;
    if (this.stones) this.raiseStones();
    for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) this.fixTop(x, z);
    this.edits.clear();
    for (let i = 0; i < NC * NC; i++) this.dirty.add(i);
  }

  // Stones use their own random numbers, so planets keep the same hills and ore they had before.
  raiseStones() {
    const r = rng(this.seed ^ 0x5709e5), b = this.blocks, L = 64, done = [];
    for (let k = 0; k < 260 && done.length < 30; k++) {
      const x = (r() * W) | 0, z = (r() * W) | 0, kind = (r() * STONES.length) | 0, q = (r() * 4) | 0, y = this.surface(x, z), id = this.get(x, y - 1, z), home = Math.hypot(x - L, z - L);
      if (home < 21 || y > H - 14 || id !== B.TOP && id !== B.SAND && id !== B.ROCK || this.get(x, y, z) === B.LIQ) continue;
      if (done.some(d => Math.hypot(delta(d[0] - x), delta(d[1] - z)) < 8) || this.relics.some(d => Math.hypot(delta(d.x - x), delta(d.z - z)) < 9) || this.patches.some(d => Math.hypot(delta(d.x - x), delta(d.z - z)) < d.r + 4)) continue;
      let lo = 99, hi = 0; for (let i = -2; i <= 2; i += 2) for (let j = -2; j <= 2; j += 2) { const h = this.surface(x + i, z + j); lo = Math.min(lo, h); hi = Math.max(hi, h); } if (hi - lo > 2) continue;
      const t = { x: x + .5, y: lo, z: z + .5, cells: [], rot: q * Math.PI / 2, s: 1, t: 0, model: 'stone' + kind, rock: true }, c = [1, 0, -1, 0][q], s = [0, 1, 0, -1][q];
      for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) for (let h = 0; h < 8; h++) {
        const u = i * c + j * s, v = -i * s + j * c, y1 = h + .5; if (!STONES[kind].some(([px, pz, w, d, tall, a, lx, lz]) => { const X = u - px - lx * y1, Z = v - pz - lz * y1, ca = Math.cos(a), sa = Math.sin(a); return y1 < tall && Math.abs(X * ca + Z * sa) < w / 2 + .12 && Math.abs(-X * sa + Z * ca) < d / 2 + .12; })) continue;
        const o = idx(x + i, lo + h, z + j); if (!b[o]) { b[o] = B.CAP; t.cells.push(o); this.treeAt.set(o, t); }
      }
      if (t.cells.length) { this.trees.push(t); done.push([x, z]); }
    }
  }

  // Daylight that reaches a cell, 0 to 15. Open sky is 15; under cover it fades with distance to the opening.
  light(x, y, z) {
    if (y > this.top[(x & 127) | ((z & 127) << 7)]) return 15;
    let best = 0;
    for (let d = 0; d < 8; d++) {
      const dx = DX8[d], dz = DZ8[d];
      for (let r = 1; r <= 5; r++) {
        const a = x + dx * r, c = z + dz * r;
        if (ground(this.get(a, y, c))) break;
        if (y > this.top[(a & 127) | ((c & 127) << 7)]) { best = Math.max(best, 14 - r * 2.3); break; }
      }
    }
    return best | 0;
  }
}
const DX8 = [1, -1, 0, 0, 1, 1, -1, -1], DZ8 = [0, 0, 1, -1, 1, -1, 1, -1];
const G8 = new Uint8Array(8), T3 = [0, 0, 0], DV = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];

// ---- Meshing -------------------------------------------------------------------------------
// One quad per exposed block face, with its corners moved by World.corner(). 24 bytes a vertex:
//  0  position x y z (int16, 1/256 block)      8  normal x y z (int8), man-made block id or 0
// 12  colour r g b (square-root encoded), shade 16  iron, copper, crystal, daylight   20  grass, spent, -, -
const AX = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], FACES = [];
for (let a = 0; a < 3; a++) for (const s of [1, -1]) FACES.push({ n: AX[a].map(v => v * s), a, s, u: AX[(a + 1) % 3], v: AX[(a + 2) % 3] });
const CU = [0, 1, 1, 0], CV = [0, 0, 1, 1], VS = 24;
let buf, i16, i8, u8; const room = n => { const o = u8; buf = new ArrayBuffer(n); i16 = new Int16Array(buf); i8 = new Int8Array(buf); u8 = new Uint8Array(buf); if (o) u8.set(o); }; room(1 << 21);
let liq = new Uint8Array(1 << 15);
const lc = new Int8Array(18 * 18 * (H + 2)), CN = 17 * 17 * (H + 1), stampOf = new Int32Array(CN), CD = new Float32Array(CN * 16); let stamp = 0;
// Blocks looked at for soft normals and shading, nearest weighted most.
const FC = new Float32Array(20 * 20 * (H + 4)), FS = new Int32Array(FC.length);
const KER = []; for (let i = -2; i < 2; i++) for (let j = -2; j < 2; j++) for (let k = -2; k < 2; k++) { const x = i + .5, y = j + .5, z = k + .5, w = 1 / (x * x + y * y + z * z + .6); KER.push([i, j, k, x * w, y * w, z * w, w]); }
const KSUM = KER.reduce((a, k) => a + k[6], 0);
const hash = (x, z, s) => { let h = Math.imul((x & 127) + 131 * (z & 127) + s * 7919, 2654435761); h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; return (h >>> 0) / 4294967296; };

// pal: linear RGB triples by block id.
export function meshChunk(w, cx, cz, pal) {
  const X0 = cx * CH, Z0 = cz * CH; let n = 0, m = 0;
  lc.fill(-1); stamp++;
  const light = (x, y, z) => {
    if (y < 0) return 0; if (y >= H) return 15;
    const i = (x - X0 + 1) + (z - Z0 + 1) * 18 + (y + 1) * 324; let v = lc[i]; if (v < 0) v = lc[i] = ground(w.get(x, y, z)) ? 0 : w.light(x, y, z); return v;
  };
  const fill = (x, y, z) => { const i = (x - X0 + 2) + (z - Z0 + 2) * 20 + (y + 2) * 400; if (FS[i] !== stamp) { FS[i] = stamp; FC[i] = w.fill(x, y, z); } return FC[i]; };
  // Everything a smooth corner needs, worked out once and shared by the faces around it.
  const corner = (x, y, z) => {
    const ci = (x - X0) + (z - Z0) * 17 + y * 289, o = ci * 16; if (stampOf[ci] === stamp) return o; stampOf[ci] = stamp;
    w.corner(x, y, z, T3); CD[o] = T3[0]; CD[o + 1] = T3[1]; CD[o + 2] = T3[2];
    let nx = 0, ny = 0, nz = 0, open = KSUM;
    for (const k of KER) { const f = fill(x + k[0], y + k[1], z + k[2]); if (f) { nx -= k[3] * f; ny -= k[4] * f; nz -= k[5] * f; open -= k[6] * f; } }
    const l = Math.hypot(nx, ny, nz) || 1; CD[o + 3] = nx / l; CD[o + 4] = ny / l; CD[o + 5] = nz / l; CD[o + 6] = Math.min(1, Math.max(.16, open / KSUM * 2.1 - .06));
    let r = 0, g = 0, b = 0, c = 0, fe = 0, cu = 0, cr = 0, gr = 0, sp = 0, li = 0, lk = 0;
    for (let q = 0; q < 8; q++) {
      const X = x - (q & 1), Y = y - (q >> 1 & 1), Z = z - (q >> 2), id = w.get(X, Y, Z);
      if (!ground(id)) { li += light(X, Y, Z); lk++; continue; } if (made(id)) continue;
      const p = (id === B.TOP ? B.SOIL : id >= B.IRON && id <= B.CRYSTAL ? B.DEEP : id) * 3; r += pal[p]; g += pal[p + 1]; b += pal[p + 2]; c++;
      if (id === B.IRON) fe++; else if (id === B.COPPER) cu++; else if (id === B.CRYSTAL) cr++; else if (id === B.TOP) gr++; else if (id === B.SPENT) sp++;
    }
    let near = 0; for (let q = 0; q < 8 && !near; q++) { const Y = y - (q >> 1 & 1); if (Y >= 0 && Y < H && w.pin[idx(x - (q & 1), Y, z - (q >> 2))]) near = 1; } if (near) CD[o + 6] *= .55;
    c ||= 1; CD[o + 7] = Math.sqrt(r / c); CD[o + 8] = Math.sqrt(g / c); CD[o + 9] = Math.sqrt(b / c); CD[o + 10] = fe / c; CD[o + 11] = cu / c; CD[o + 12] = cr / c; CD[o + 13] = gr / c; CD[o + 14] = sp / c; CD[o + 15] = lk ? li / lk / 15 : 0;
    return o;
  };
  const co = [0, 0, 0, 0], P = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], ao = [0, 0, 0, 0];
  for (let z = 0; z < CH; z++) for (let x = 0; x < CH; x++) {
    const wx = X0 + x, wz = Z0 + z, hi = w.top[(wx & 127) | ((wz & 127) << 7)];
    for (let y = 0; y <= hi; y++) {
      const id = w.blocks[idx(wx, y, wz)]; if (!ground(id)) continue; const hard = made(id);
      for (let f = 0; f < 6; f++) {
        const F = FACES[f], nx = wx + F.n[0], ny = y + F.n[1], nz = wz + F.n[2];
        if (ny < 0 || ground(w.get(nx, ny, nz))) continue;
        const u = F.u, v = F.v, o1 = F.s > 0 ? 1 : 0, l0 = hard ? light(nx, ny, nz) / 15 : 0;
        for (let c = 0; c < 4; c++) {
          const ax = x + (F.a === 0 ? o1 : 0) + u[0] * CU[c] + v[0] * CV[c], ay = y + (F.a === 1 ? o1 : 0) + u[1] * CU[c] + v[1] * CV[c], az = z + (F.a === 2 ? o1 : 0) + u[2] * CU[c] + v[2] * CV[c], p = P[c];
          p[0] = ax; p[1] = ay; p[2] = az;
          if (!hard) { const o = co[c] = corner(X0 + ax, ay, Z0 + az); p[0] += CD[o]; p[1] += CD[o + 1]; p[2] += CD[o + 2]; ao[c] = CD[o + 6]; }
          else { const su = CU[c] ? 1 : -1, sv = CV[c] ? 1 : -1, g = (a, b) => ground(w.get(nx + u[0] * a + v[0] * b, ny + u[1] * a + v[1] * b, nz + u[2] * a + v[2] * b)) ? 1 : 0, s1 = g(su, 0), s2 = g(0, sv); ao[c] = s1 && s2 ? .35 : 1 - (s1 + s2 + g(su, sv)) * .22; }
        }
        const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
        const rot = hard ? (ao[0] + ao[2] < ao[1] + ao[3] ? 1 : 0) : d2(P[0], P[2]) > d2(P[1], P[3]) + .001 ? 1 : 0;
        if (n + VS * 4 > buf.byteLength) room(buf.byteLength * 2);
        for (let q = 0; q < 4; q++) {
          const c = F.s > 0 ? (q + rot) & 3 : (4 - q + rot) & 3, p = P[c], s = n >> 1; i16[s] = Math.round(p[0] * 256); i16[s + 1] = Math.round(p[1] * 256); i16[s + 2] = Math.round(p[2] * 256); i16[s + 3] = 0;
          if (hard) { i8[n + 8] = F.n[0] * 127; i8[n + 9] = F.n[1] * 127; i8[n + 10] = F.n[2] * 127; u8[n + 11] = id; for (let k = 0; k < 3; k++) u8[n + 12 + k] = Math.sqrt(pal[id * 3 + k]) * 255; u8[n + 16] = u8[n + 17] = u8[n + 18] = 0; u8[n + 19] = l0 * 255; u8[n + 20] = u8[n + 21] = 0; }
          else {
            const o = co[c]; let ax = CD[o + 3], ay = CD[o + 4], az = CD[o + 5]; const d = ax * F.n[0] + ay * F.n[1] + az * F.n[2];
            if (d < -.2) { ax += F.n[0]; ay += F.n[1]; az += F.n[2]; const l = Math.hypot(ax, ay, az) || 1; ax /= l; ay /= l; az /= l; }
            i8[n + 8] = ax * 127; i8[n + 9] = ay * 127; i8[n + 10] = az * 127; u8[n + 11] = 0; u8[n + 12] = CD[o + 7] * 255; u8[n + 13] = CD[o + 8] * 255; u8[n + 14] = CD[o + 9] * 255;
            u8[n + 16] = CD[o + 10] * 255; u8[n + 17] = CD[o + 11] * 255; u8[n + 18] = CD[o + 12] * 255; u8[n + 19] = CD[o + 15] * 255; u8[n + 20] = CD[o + 13] * 255; u8[n + 21] = CD[o + 14] * 255;
          }
          u8[n + 15] = ao[c] * 255; n += VS;
        }
      }
    }
    // Water, spread one block under the shore so the smooth beach meets it. Fourth byte: depth.
    const Y = w.sea; let wet = false; if (!ground(w.get(wx, Y + 1, wz))) for (let a = -1; a <= 1 && !wet; a++) for (let c = -1; c <= 1; c++) if (w.get(wx + a, Y, wz + c) === B.LIQ && w.get(wx + a, Y + 1, wz + c) !== B.LIQ) { wet = true; break; }
    if (wet) { if (m + 16 > liq.length) { const t = new Uint8Array(liq.length * 2); t.set(liq); liq = t; } for (const [a, c] of [[0, 0], [0, 1], [1, 1], [1, 0]]) { liq[m++] = x + a; liq[m++] = Y + 1; liq[m++] = z + c; let h = 0; for (let q = 0; q < 4; q++) { const X = wx + a - (q & 1), Z = wz + c - (q >> 1), t = w.top[(X & 127) | ((Z & 127) << 7)]; h += t + 1 + w.offset(X, t, Z); } liq[m++] = Math.min(255, Math.max(0, (Y + .9 - h / 4 + .5) * 64)); } }
  }
  return { solid: u8.slice(0, n), quads: n / (VS * 4), liquid: liq.slice(0, m), liquads: m / 16, cover: cover(w, X0, Z0, pal) };
}

// Grass, flowers, stones and loose ore, scattered the same way every time from the block positions.
function cover(w, X0, Z0, pal) {
  const out = { tuft: [], flower: [], pebble: [], crystals: [] }, T = pal.slice(3, 6), F = pal.slice(54, 57), hi = T.map((v, i) => Math.min(1, v * [1.22, 1.14, .96][i] + .012));
  const add = (k, x, y, z, s, c, em = 0, sink = 0) => out[k].push(x, y + w.lift(x, y, z) - sink, z, hash(x * 91, z * 57, 9) * 6.283 + x * 5, 0, s, em, 0, c[0], c[1], c[2], 1);
  for (let j = 0; j < CH; j++) for (let i = 0; i < CH; i++) {
    const x = X0 + i, z = Z0 + j, t = w.top[(x & 127) | ((z & 127) << 7)], y = t + 1, id = w.get(x, t, z); if (made(id) || w.get(x, y, z) !== 0 && !flora(w.get(x, y, z)) || w.pin[idx(x, y, z)]) continue;
    const at = k => [x + .08 + hash(x, z, k) * .84, z + .08 + hash(x, z, k + 1) * .84];
    if (id === B.TOP) {
      const d = w.noise(x * 9 / W, 21, z * 9 / W, 9) + .5, c = d > .2 ? 1 + (hash(x, z, 1) * (d + .25) * 4.2 | 0) : hash(x, z, 1) < .5 ? 1 : 0;
      for (let k = 0; k < Math.min(4, c); k++) { const [a, b] = at(10 + k * 3), q = hash(x, z, 40 + k); add('tuft', a, y, b, .72 + q * .6 * (.5 + d), T.map((v, i) => v + (hi[i] - v) * q)); }
      if (hash(x, z, 5) < (w.noise(x * 14 / W, 60, z * 14 / W, 14) > .12 ? .42 : .06)) { const [a, b] = at(50), q = hash(x, z, 53); add('flower', a, y, b, .85 + hash(x, z, 52) * .6, q < .25 ? [1, .95, .88] : F, .04); }
      if (hash(x, z, 6) < .035) { const [a, b] = at(54); add('pebble', a, y, b, .5 + hash(x, z, 56) * .9, [pal[9], pal[10], pal[11]], 0, .05); }
    } else if (id >= B.IRON && id <= B.CRYSTAL) {
      const c = [pal[id * 3], pal[id * 3 + 1], pal[id * 3 + 2]], q = hash(x, z, 7);
      if (id === B.CRYSTAL ? q < .5 : q < .55) { const [a, b] = at(60); add(id === B.CRYSTAL ? 'crystals' : 'pebble', a, y, b, .55 + hash(x, z, 62) * (id === B.CRYSTAL ? 1.1 : .75), c, id === B.CRYSTAL ? .25 : .04, .04); }
    } else if (hash(x, z, 8) < (id === B.SAND ? .1 : .16)) { const [a, b] = at(64); add('pebble', a, y, b, .4 + hash(x, z, 66) * 1.1, [pal[id * 3] * 1.1, pal[id * 3 + 1] * 1.1, pal[id * 3 + 2] * 1.1], 0, .06); }
  }
  for (const k in out) out[k] = new Float32Array(out[k]); return out;
}
