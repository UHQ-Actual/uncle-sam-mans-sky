// The factory. Everything that moves or makes something, with no drawing code.
import { B, H, idx, ORE_ITEM, ORE_UNITS, flora, opaque } from './world.js';

export const ITEMS = {
  rock:      { name: 'Rock', color: '#9a8fa3', shape: 'chunk' },
  fiber:     { name: 'Fiber', color: '#ff7d98', shape: 'chunk' },
  ironOre:   { name: 'Iron ore', color: '#9fc3e6', shape: 'chunk' },
  copperOre: { name: 'Copper ore', color: '#ff8b3d', shape: 'chunk' },
  crystal:   { name: 'Crystal', many: 'crystals', color: '#b678ff', shape: 'shard', glow: 1 },
  iron:      { name: 'Iron', color: '#dfe9f3', shape: 'ingot' },
  copper:    { name: 'Copper', color: '#ff9c57', shape: 'ingot' },
  hull:      { name: 'Hull plate', many: 'hull plates', color: '#f4f2ea', shape: 'plate' },
  circuit:   { name: 'Circuit', many: 'circuits', color: '#3ed08f', shape: 'chip' },
  cell:      { name: 'Warp cell', many: 'warp cells', color: '#ff5fb0', shape: 'cell', glow: 1 },
};

export const BUILD = {
  belt:      { name: 'Belt', cost: { rock: 1 }, info: 'Carries items the way it points' },
  drill:     { name: 'Drill', cost: { rock: 6, iron: 4 }, power: 2, info: 'Digs the ore below it, or rock on plain ground' },
  smelter:   { name: 'Smelter', cost: { rock: 10 }, power: 2, info: 'Turns ore into metal' },
  assembler: { name: 'Assembler', cost: { iron: 6, copper: 4 }, power: 3, info: 'Builds parts from metal' },
  crate:     { name: 'Crate', cost: { rock: 6, iron: 1 }, info: 'Holds 200 items, feeds out the front' },
  splitter:  { name: 'Splitter', cost: { iron: 2, copper: 1 }, info: 'Shares one belt three ways', perk: 'splitter' },
  solar:     { name: 'Solar panel', short: 'Solar', cost: { iron: 2, copper: 4 }, info: 'Power while the sun is up' },
  wind:      { name: 'Wind turbine', short: 'Wind', cost: { iron: 5, copper: 2, fiber: 6 }, info: 'More power the higher it stands', perk: 'wind' },
  lamp:      { name: 'Lamp', cost: { rock: 1, crystal: 1 }, block: B.LAMP, info: 'Lights up the night' },
  panel:     { name: 'Hull panel', short: 'Panel', cost: { iron: 1 }, block: B.PANEL, info: 'Smooth white building block' },
  rock:      { name: 'Rock block', short: 'Rock', cost: { rock: 1 }, block: B.ROCK, info: 'Fill holes, build walls and ramps' },
};

export const RECIPES = {
  hull:    { in: { iron: 2 }, time: 2.4 },
  circuit: { in: { copper: 1, crystal: 1 }, time: 2.4 },
  cell:    { in: { circuit: 1, crystal: 2 }, time: 4 },
};

export const PERKS = {
  splitter: { name: 'Splitters', text: 'You can now build splitters, which share one belt three ways.' },
  wind:     { name: 'Wind turbines', text: 'You can now build wind turbines. Put them on hilltops.' },
  jet:      { name: 'Longer jetpack', text: 'Your jetpack burns twice as long.' },
  belts:    { name: 'Fast belts', text: 'Every belt moves 60% faster.' },
  clock:    { name: 'Overclocked machines', text: 'Drills, smelters and assemblers run 50% faster.' },
  deep:     { name: 'Deep drills', text: 'Drills reach twice as far down.' },
};
export const PERK_ORDER = ['splitter', 'wind', 'jet', 'belts', 'clock', 'deep'];

export const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const TAKES = new Set(['belt', 'smelter', 'assembler', 'crate', 'splitter']);
const GAP = .27, SHIP_POWER = 8;
const count = (o, k) => o[k] || 0;

export class Sim {
  constructor(world, perks) {
    this.w = world; this.perks = perks;
    this.map = new Map(); this.list = [];
    this.gen = SHIP_POWER; this.use = 0; this.ratio = 1; this.sunlight = 1;
    this.made = {};
    this.onShip = () => {};
    this.linked = false;
    const L = world.landing;
    this.ship = { t: 'ship', x: L.x, y: L.y, z: L.z, d: 0, hold: {} };
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = 0; k < 4; k++) this.map.set(idx(L.x + i, L.y + k, L.z + j), this.ship);
    this.log = Array.from({ length: 12 }, () => ({})); this.logT = 0;
  }
  at(x, y, z) { return y < 0 || y >= H ? undefined : this.map.get(idx(x, y, z)); }

  add(t, x, y, z, d = 0, extra) {
    const e = { t, x: x & 127, y, z: z & 127, d, on: false, why: '' };
    if (t === 'belt') e.items = [];
    if (t === 'drill') { e.p = 0; e.buf = []; e.rock = !this.findOre(e); }
    if (t === 'smelter') { e.p = 0; e.k = null; e.n = 0; e.buf = []; }
    if (t === 'assembler') { e.p = 0; e.r = 'hull'; e.ins = {}; e.buf = []; }
    if (t === 'splitter') { e.buf = []; e.i = 0; }
    if (t === 'crate') { e.has = {}; e.p = 0; }
    Object.assign(e, extra);
    this.map.set(idx(x, y, z), e); this.list.push(e); this.linked = false; this.w.setPin(x, y, z, 1);
    return e;
  }
  remove(e) {
    this.map.delete(idx(e.x, e.y, e.z)); this.w.setPin(e.x, e.y, e.z, 0); this.list.splice(this.list.indexOf(e), 1); this.linked = false;
    const back = {}; const give = (k, n = 1) => { back[k] = count(back, k) + n; };
    (e.items || []).forEach(i => give(i.k)); (e.buf || []).forEach(k => give(k));
    if (e.t === 'smelter' && e.n) give(e.k, e.n);
    for (const o of [e.ins, e.has]) for (const k in o || {}) if (o[k]) give(k, o[k]);
    return back;
  }

  // What an item pushed out of `e` in direction `d` lands on. It may step one block up or down.
  target(e, d) {
    const [dx, dz] = DIRS[d], x = e.x + dx, z = e.z + dz;
    const t = this.at(x, e.y, z); if (t) return t;
    for (const s of [1, -1]) { const b = this.at(x, e.y + s, z); if (b && TAKES.has(b.t) && (b.t !== 'belt' || ((b.d - d) & 3) !== 2)) return b; }
    return null;
  }
  link() {
    for (const e of this.list) { e.out = this.target(e, e.d); if (e.t === 'splitter') e.outs = [0, 3, 1].map(k => ({ d: (e.d + k) & 3, e: this.target(e, (e.d + k) & 3) })); e.feeds = []; }
    const feed = (e, o, d) => { if (o && o.t === 'belt') o.feeds.push({ e, d }); };
    for (const e of this.list) e.t === 'splitter' ? e.outs.forEach(o => feed(e, o.e, o.d)) : feed(e, e.out, e.d);
    for (const e of this.list) if (e.t === 'belt') {
      const back = e.feeds.filter(f => f.d === e.d), side = e.feeds.filter(f => ((f.d - e.d) & 1));
      e.turn = !back.length && side.length === 1 ? (((side[0].d - e.d) & 3) === 1 ? -1 : 1) : 0;
      e.ramp = e.out && e.out.y === e.y + 1 && e.out.t !== 'ship' ? 1 : back.some(f => f.e.y === e.y + 1) && !e.turn ? -1 : 0;
      e.src = e.feeds.length;
    }
    this.linked = true;
  }

  // Try to hand item k to e. d is the direction the item is travelling.
  accept(e, k, d) {
    if (!e) return false;
    switch (e.t) {
      case 'belt': {
        const rel = (d - e.d) & 3; if (rel === 2) return false;
        const last = e.items[e.items.length - 1];
        if (last && last.t < GAP) { e.wait = d; return false; }
        if (e.src > 1 && e.lastD === d && e.wait !== undefined && e.wait !== d) { e.wait = undefined; return false; }
        e.lastD = d; e.items.push({ k, t: 0, s: rel === 0 ? 0 : rel === 1 ? -1 : 1 }); return true;
      }
      case 'splitter': if (((d - e.d) & 3) !== 0 || e.buf.length > 1) return false; e.buf.push(k); return true;
      case 'smelter':
        if (k !== 'ironOre' && k !== 'copperOre') return false;
        if (e.n && e.k !== k || e.n >= 6) return false; e.k = k; e.n++; return true;
      case 'assembler': {
        const need = RECIPES[e.r].in[k]; if (!need || count(e.ins, k) >= need * 3) return false;
        e.ins[k] = count(e.ins, k) + 1; return true;
      }
      case 'crate': { let n = 0; for (const q in e.has) n += e.has[q]; if (n >= 200) return false; e.has[k] = count(e.has, k) + 1; return true; }
      case 'ship': this.log[0][k] = count(this.log[0], k) + 1; this.onShip(k); return true;
    }
    return false;
  }

  findOre(e) {
    const deep = this.perks.has('deep') ? 14 : 7;
    for (let y = e.y - 1; y >= Math.max(1, e.y - deep); y--) for (const [a, c] of NEAR9) {
      const id = this.w.get(e.x + a, y, e.z + c); if (ORE_ITEM[id]) return { x: (e.x + a) & 127, y, z: (e.z + c) & 127 };
    }
    return null;
  }

  step(dt) {
    if (!this.linked) this.link();
    const P = this.perks, boost = P.has('clock') ? 1.5 : 1, v = (P.has('belts') ? 2.9 : 1.8) * dt;
    this.logT += dt; if (this.logT > 10) { this.logT = 0; this.log.unshift({}); this.log.pop(); }

    let gen = SHIP_POWER, use = 0;
    for (const e of this.list) {
      if (e.gum > 0 && (e.t === 'solar' || e.t === 'wind')) e.on = false;
      else if (e.t === 'solar') { e.on = this.sunlight > .05; gen += 6 * this.w.sun * this.sunlight; }
      else if (e.t === 'wind') { e.on = true; gen += this.windAt(e.y); }
      else if (e.on && BUILD[e.t].power) use += BUILD[e.t].power;
    }
    this.gen = gen; this.use = use; this.ratio = use > gen ? gen / use : 1;
    const work = dt * boost * this.ratio;

    for (const e of this.list) {
      if (e.gum > 0) { e.gum -= dt; e.on = false; e.why = 'Covered in alien goo'; if (e.gum > 0) continue; delete e.gum; e.why = ''; }
      switch (e.t) {
        case 'belt': {
          const it = e.items; if (!it.length) break;
          const o = e.out;
          let lim = 1;
          if (o && o.t === 'belt' && o.items.length) lim = Math.min(1, o.items[o.items.length - 1].t + 1 - GAP);
          for (let i = 0; i < it.length; i++) { const q = it[i]; if (q.t < lim) q.t = Math.min(q.t + v, lim); lim = q.t - GAP; }
          if (it[0].t >= 1 && this.accept(o, it[0].k, e.d)) it.shift();
          break;
        }
        case 'splitter': {
          if (!e.buf.length) break;
          for (let k = 0; k < 3; k++) { const o = e.outs[(e.i + k) % 3]; if (o.e && o.e !== e && this.accept(o.e, e.buf[0], o.d)) { e.buf.shift(); e.i = (e.i + k + 1) % 3; break; } }
          break;
        }
        case 'crate': {
          e.p += dt; if (e.p < .35) break; e.p = 0;
          if (!e.out) break;
          for (const k in e.has) if (e.has[k] > 0 && this.accept(e.out, k, e.d)) { e.has[k]--; if (!e.has[k]) delete e.has[k]; break; }
          break;
        }
        case 'drill': {
          this.unload(e);
          if (e.buf.length > 3) { e.on = false; e.why = 'Output is full'; break; }
          if (e.rock) { e.on = true; e.why = ''; e.p += work * .75; if (e.p >= 1) { e.p = 0; e.buf.push('rock'); } break; }
          if (!e.ore || !ORE_ITEM[this.w.get(e.ore.x, e.ore.y, e.ore.z)]) { e.ore = e.dry ? null : this.findOre(e); if (!e.ore) { e.dry = true; e.on = false; e.why = 'No ore left below'; break; } }
          e.on = true; e.why = ''; e.p += work * .75;
          if (e.p >= 1) {
            e.p = 0; const { x, y, z } = e.ore, i = idx(x, y, z), k = ORE_ITEM[this.w.get(x, y, z)];
            const left = (this.w.ore.get(i) ?? ORE_UNITS) - 1;
            if (left <= 0) { this.w.set(x, y, z, B.SPENT); e.ore = null; } else this.w.ore.set(i, left);
            e.buf.push(k); this.made[k] = count(this.made, k) + 1;
          }
          break;
        }
        case 'smelter': {
          this.unload(e);
          if (e.buf.length > 3) { e.on = false; e.why = 'Output is full'; break; }
          if (!e.n) { e.on = false; e.why = 'Waiting for ore'; e.p = 0; break; }
          e.on = true; e.why = ''; e.p += work * .75;
          if (e.p >= 1) { e.p = 0; e.n--; const k = e.k === 'ironOre' ? 'iron' : 'copper'; e.buf.push(k); this.made[k] = count(this.made, k) + 1; }
          break;
        }
        case 'assembler': {
          this.unload(e);
          if (e.buf.length > 3) { e.on = false; e.why = 'Output is full'; break; }
          const R = RECIPES[e.r];
          const miss = Object.keys(R.in).filter(k => count(e.ins, k) < R.in[k]);
          if (miss.length) { e.on = false; e.why = 'Needs ' + miss.map(k => ITEMS[k].name.toLowerCase()).join(' and '); e.p = 0; break; }
          e.on = true; e.why = ''; e.p += work / R.time;
          if (e.p >= 1) { e.p = 0; for (const k in R.in) e.ins[k] -= R.in[k]; e.buf.push(e.r); this.made[e.r] = count(this.made, e.r) + 1; }
          break;
        }
      }
    }
  }
  unload(e) { if (e.buf.length && this.accept(e.out, e.buf[0], e.d)) e.buf.shift(); }
  windAt(y) { return this.w.wind * (1.5 + 8 * Math.min(1, Math.max(0, (y - this.w.sea) / 22))); }

  // Average deliveries into the ship per minute over the last two minutes.
  rates() {
    const s = {}; for (const b of this.log) for (const k in b) s[k] = count(s, k) + b[k];
    const mins = Math.max(1, 11 / 6);
    for (const k in s) { s[k] = Math.round(s[k] / mins); if (!s[k]) delete s[k]; }
    return s;
  }

  canPlace(t, x, y, z) {
    if (y < 1 || y > H - 5) return 'Too high';
    const here = this.w.get(x, y, z);
    if (here && here !== B.LIQ && !flora(here)) return 'Something is in the way';
    if (this.at(x, y, z)) return 'Something is in the way';
    const solid = (a, b, c) => { const q = this.w.get(a, b, c); return opaque(q) && !flora(q) || !!this.at(a, b, c); };
    if (!(solid(x, y - 1, z) || solid(x + 1, y, z) || solid(x - 1, y, z) || solid(x, y, z + 1) || solid(x, y, z - 1) || solid(x, y + 1, z))) return 'Needs something to rest on';
    if (t === 'drill' && !this.findOre({ x, y, z }) && !opaque(this.w.get(x, y - 1, z))) return 'A drill needs ground under it';
    return null;
  }
}
const NEAR9 = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
