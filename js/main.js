// Uncle Sam Mans Sky: game state, controls, camera and interface.
import { World, W, H, B, ORE_ITEM, idx, wrap, delta, opaque, flora, ground, made } from './world.js';
import { Sim, ITEMS, BUILD, RECIPES, PERKS, PERK_ORDER, DIRS } from './sim.js';
import { Renderer, norm, mix, cross, dot } from './render.js';
import { rgb } from './models.js';
import { sound } from './audio.js';
import { Brother, TOOLS } from './brother.js';
import { Rig } from './tater.js';
import { Night, YELLS } from './night.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const touch = matchMedia('(pointer:coarse)').matches || new URLSearchParams(location.search).has('touch');
document.documentElement.classList.toggle('touch', touch);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const KEY = 'overburden-save-1' /* first working title; kept so old saves load */, DAY = 420, REACH = 6.5, RANGE = 44;
// Controls, all in one place. Labels on screen are filled in from here, so changing a key is a one-line job.
const CTRL = { up: 'KeyE', left: 'KeyS', down: 'KeyD', right: 'KeyF', use: 'KeyR', turn: 'KeyT', scan: 'KeyG', drone: 'KeyV', back: 'KeyW', yell: 'KeyQ', rocks: 'KeyA', dig: 'KeyH', build: 'KeyB', menu: 'KeyM', yes: 'KeyY', no: 'KeyN' };
const keyName = a => CTRL[a].replace('Key', '');
const FACING = { yaw: -.42, pitch: -.02 };   // looking past the ship towards the first ore

// ---- State ---------------------------------------------------------------------------------
let R, world, sim, ICON = {};
const G = {
  n: 0, inv: {}, perks: new Set(), lines: [], hold: {}, tod: .12, t: 0,
  mode: 'title', m: 0, tool: null, dir: 0, step: 0, flags: {}, dropT: 60,
};
const P = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: -.1, ground: false, fuel: 1, bob: 0, walk: 0, lift: 0 };
const D = { x: 0, z: 0, y: 0, dist: touch ? 21 : 23 };       // drone offset from the player
const keys = {}, stick = { x: 0, y: 0 }, act = { dig: false, jump: false, place: false };
let look = null, hover = null, digging = null, paint = null, parts = [], scan = null, cine = null, panelFor = null, toastT = 0, lights = [], lightT = 0, marks = [], dayName = '', broLook = null, puffs = [], smokeT = 0;

const need = () => { const n = G.n; return n === 0 ? { hull: 24, circuit: 16 } : { hull: 10 + 50 * n, circuit: 50 * n, cell: 18 * n - 6 }; };
const left = k => Math.max(0, (need()[k] || 0) - (G.hold[k] || 0));
const ready = () => Object.keys(need()).every(k => !left(k));
const give = (k, n = 1, quiet) => { G.inv[k] = (G.inv[k] || 0) + n; packDirty = true; if (!quiet) feed(k, n); };
const afford = c => Object.keys(c).every(k => (G.inv[k] || 0) >= c[k]);
const pay = c => { for (const k in c) G.inv[k] -= c[k]; packDirty = true; };
const unlocked = t => !BUILD[t].perk || G.perks.has(BUILD[t].perk);
let packDirty = true;

function startWorld(seed, n, save) {
  world = new World(seed, n, !save || save.gen > 1); G.n = n; G.hold = save?.hold || {};
  if (save) { for (const [i, b] of save.edits) world.set(i & 127, i >> 14, (i >> 7) & 127, b); world.ore = new Map(save.ore); save.relics.forEach((g, i) => { if (world.relics[i]) world.relics[i].got = g; }); }
  sim = new Sim(world, G.perks);
  if (save) for (const e of save.ents) { const { t, x, y, z, d, ...rest } = e; sim.add(t, x, y, z, d, rest); }
  sim.onShip = k => { if (left(k)) { G.hold[k] = (G.hold[k] || 0) + 1; packDirty = true; } else give(k, 1, true); G.flags['ship_' + k] = (G.flags['ship_' + k] || 0) + 1; };
  R.setWorld(world); R.remesh(); seedLife();
  const L = world.landing;
  if (save) Object.assign(P, save.p); else Object.assign(P, { x: L.x + 5.5, z: L.z + 7.5, y: L.y + .02, vx: 0, vy: 0, vz: 0, ...FACING });
  bro.reset(wrap(P.x - 1.6), P.y + .1, wrap(P.z + 1.2)); raid.reset(); raid.wins = G.flags.nights || 0; raid.done = G.tod > .6; puffs = [];
  D.x = D.z = 0; D.y = L.y; paint = null; digging = null; scan = null; marks = []; lightT = 0; parts = []; packDirty = true;
}
function newGame() {
  Object.assign(G, { n: 0, inv: { rock: 40, iron: 34, copper: 20 }, lines: [], hold: {}, tod: .13, step: 0, flags: {}, dropT: 60 });
  G.perks.clear(); startWorld(4, 0);
}
function save() {
  if (!sim || G.mode === 'title' || cine) return;
  const ents = sim.list.map(({ out, outs, feeds, ore, src, lastD, wait, turn, ramp, on, why, dry, ...e }) => e);
  const s = { v: 1, gen: world.stones ? 2 : 1, seed: world.seed, n: G.n, inv: G.inv, perks: [...G.perks], lines: G.lines, hold: G.hold, tod: G.tod, step: G.step, flags: G.flags,
    bro: bro.save(), p: { x: P.x, y: P.y, z: P.z, yaw: P.yaw, pitch: P.pitch }, edits: [...world.edits], ore: [...world.ore], relics: world.relics.map(r => r.got), ents };
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode: the game still plays */ }
}
function readSave() { try { const s = JSON.parse(localStorage.getItem(KEY)); return s && s.v === 1 ? s : null; } catch { return null; } }
function loadGame(s) {
  Object.assign(G, { tool: null, inv: s.inv, lines: s.lines, tod: s.tod, step: s.step, flags: s.flags }); G.perks.clear(); s.perks.forEach(p => G.perks.add(p)); if (s.bro) { bro.on = s.bro.on; bro.name = s.bro.name || bro.name; }
  startWorld(s.seed, s.n, s);
}

// ---- Goals ---------------------------------------------------------------------------------
const f = k => G.flags[k] || 0;
const has = t => sim.list.some(e => e.t === t);
const GOALS = [
  { t: 'Dig up some rock', h: () => touch ? 'Drag the right side to look, then hold Dig.' : 'Aim at the ground and hold the left mouse button.', ok: () => f('dug') >= 6 },
  { t: 'Scan for ore', h: () => touch ? 'Tap the scan button.' : `Press ${keyName('scan')}.`, ok: () => f('scanned') },
  { t: 'Send up the drone', h: () => (touch ? 'Tap the drone button' : `Press ${keyName('drone')}`) + ' to build from above.', ok: () => f('drone') },
  { t: 'Put a drill on the iron', h: () => 'Iron is the pale blue ore. Pick Drill below, then ' + (touch ? 'tap' : 'click') + ' the patch.', ok: () => sim.list.some(e => e.t === 'drill' && !e.rock) },
  { t: 'Smelt iron', h: () => 'Place a smelter near the ship, then drag a belt from the drill into it.', ok: () => (sim.made.iron || 0) > 0 || f('ship_iron') },
  { t: 'Belt iron into the ship', h: () => 'Drag from the smelter to the ship. What the ship does not need goes to your pack.', ok: () => f('ship_iron') >= 5 },
  { t: 'Make hull plates', h: () => 'Drop an assembler onto the belt between the smelter and the ship. Two iron make a plate.', ok: () => (G.hold.hull || 0) > 0 },
  { t: 'Make circuits', h: () => 'Open an assembler to switch it to circuits: copper plus crystal. Solar panels add power.', ok: () => (G.hold.circuit || 0) > 0 },
  { t: 'Fill the launch list', h: () => 'Running slow? Check power. Violet beams mark relics that unlock new machines.', ok: ready },
  { t: 'Launch', h: () => 'Open the ship and launch. This factory keeps sending you what it delivers.', ok: () => false },
];
const LATER = { t: 'Fill the launch list', h: () => 'Drops from your old factories count too. Three relics are waiting out there.', ok: ready };
const goal = () => G.n > 0 ? (ready() ? GOALS[9] : LATER) : GOALS[Math.min(G.step, 9)];

// ---- Physics -------------------------------------------------------------------------------
function solid(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  if (opaque(world.get(X, Y, Z))) return true;
  const e = sim.at(X, Y, Z); return !!e && e.t !== 'belt';
}
function hits(x, y, z) {
  const r = .29;
  for (const a of [-r, r]) for (const c of [-r, r]) for (const b of [.001, .9, 1.72]) if (solid(x + a, y + b, z + c)) return true;
  return false;
}
function movePlayer(dt, wish) {
  const inLiq = world.get(Math.floor(P.x), Math.floor(P.y + .5), Math.floor(P.z)) === B.LIQ;
  const sp = (keys.ShiftLeft || stick.run ? 7.6 : 5) * (inLiq ? .55 : 1), k = Math.min(1, dt * (P.ground ? 12 : 4));
  P.vx += (wish[0] * sp - P.vx) * k; P.vz += (wish[1] * sp - P.vz) * k;
  P.vy -= 21 * world.gravity * dt * (inLiq ? .25 : 1);
  if (inLiq) P.vy = Math.max(P.vy, -2.2);
  const jump = keys.Space || act.jump;
  if (jump && P.ground) { P.vy = 7.4 * Math.sqrt(world.gravity / .8); P.ground = false; P.air = 0; sound.jump(); }
  P.air = (P.air || 0) + dt;
  P.jet = false;
  if (jump && !P.ground && P.air > .22 && P.fuel > 0 && !bro.lent('jetpack')) { P.vy = Math.min(P.vy + (21 * world.gravity + 15) * dt, 6.2); P.fuel -= dt / (G.perks.has('jet') ? 2.6 : 1.3); P.jet = true; if (Math.random() < .5) spark(P.x, P.y + .3, P.z, [1, .7, .3], 1, .1); if (Math.random() < .3) puff(P.x, P.y + .1, P.z, .3, .9, .3, [.95, .93, .9]); }
  else if (jump && inLiq) P.vy = Math.min(P.vy + 40 * dt, 3.5);
  if (P.ground) P.fuel = Math.min(1, P.fuel + dt * 1.6);
  // Belts carry you too.
  const under = sim.at(Math.floor(P.x), Math.floor(P.y + .05), Math.floor(P.z));
  let bx = 0, bz = 0; if (under && under.t === 'belt') { const s = G.perks.has('belts') ? 2.9 : 1.8; bx = DIRS[under.d][0] * s; bz = DIRS[under.d][1] * s; }
  const step = (ax, d) => {
    if (!d) return; const nx = P.x + (ax ? 0 : d), nz = P.z + (ax ? d : 0);
    if (!hits(nx, P.y, nz)) { P.x = nx; P.z = nz; return; }
    if ((P.ground || inLiq) && !hits(nx, P.y + 1.02, nz) && !hits(P.x, P.y + 1.02, P.z)) { P.lift -= 1; P.y = Math.floor(P.y + 1.02); P.x = nx; P.z = nz; return; }
    ax ? P.vz = 0 : P.vx = 0;
  };
  step(0, (P.vx + bx) * dt); step(1, (P.vz + bz) * dt);
  // Walking down a slope sticks to the ground instead of hopping off each block.
  if (P.ground && !jump && P.vy <= 0 && !hits(P.x, P.y - .06, P.z) && hits(P.x, P.y - 1.06, P.z)) { P.y -= 1; P.lift += 1; }
  let dy = P.vy * dt; P.ground = false;
  while (dy) {
    const s = clamp(dy, -.4, .4); dy -= s;
    if (!hits(P.x, P.y + s, P.z)) { P.y += s; continue; }
    if (s < 0) { P.y = Math.round(P.y + s < Math.floor(P.y) ? Math.floor(P.y) : P.y); if (P.vy < -11) sound.land(); P.ground = true; }
    P.vy = 0; break;
  }
  if (!P.ground && P.vy <= 0 && hits(P.x, P.y - .03, P.z)) P.ground = true;
  if (P.y < 1) { P.y = world.surface(Math.floor(P.x), Math.floor(P.z)); P.vy = 0; }
  P.x = wrap(P.x); P.z = wrap(P.z);
  const lift = P.ground && !(under && under.t === 'belt') ? world.lift(P.x, Math.round(P.y), P.z) : 0; P.lift += (lift - P.lift) * Math.min(1, dt * (P.ground ? 14 : 5));
  const v = Math.hypot(P.vx, P.vz); P.walk += (Math.min(1, v / 4) * (P.ground ? 1 : 0) - P.walk) * Math.min(1, dt * 8); P.bob += v * dt * 1.7;
  if (P.ground && v > 1 && (P.stepT = (P.stepT || 0) + v * dt) > 2.3) { P.stepT = 0; sound.step(); }
}

// ---- Camera and picking ---------------------------------------------------------------------
const kick = { x: 0, v: 0, p: .4 };
const cam = { eye: [0, 0, 0], f: [0, 0, -1], u: [0, 1, 0], C: [0, 0, 0], fov: 1.2, bend: .0022 };
function updateCamera(dt) {
  const asp = innerWidth / innerHeight;
  if (cine) return cineCamera(dt, asp);
  const want = G.mode === 'drone' ? 1 : 0; G.m += clamp(want - G.m, -dt * 2.6, dt * 2.6);
  const m = G.m * G.m * (3 - 2 * G.m);
  cam.C = [wrap(P.x + D.x * m), 0, wrap(P.z + D.z * m)];
  const gy = world.surface(Math.floor(P.x + D.x), Math.floor(P.z + D.z)); D.y += (gy - D.y) * Math.min(1, dt * 3);
  const cp = Math.cos(P.pitch), ff = [Math.sin(P.yaw) * cp, Math.sin(P.pitch), -Math.cos(P.yaw) * cp];
  const bob = P.walk * (1 - m);
  const ef = [-m * D.x + Math.cos(P.yaw) * Math.cos(P.bob) * .035 * bob, P.y + P.lift + 1.6 + Math.abs(Math.sin(P.bob)) * .06 * bob, -m * D.z];
  const tilt = 1.02, ed = [0, D.y + D.dist * Math.sin(tilt), D.dist * Math.cos(tilt)], fd = [0, -Math.sin(tilt), -Math.cos(tilt)];
  // A shove from behind rolls the view and springs back.
  kick.v += (-150 * kick.x - 13 * kick.v) * dt; kick.x += kick.v * dt; const kr = kick.x * (1 - m), kp = kick.x * kick.p * (1 - m); ff[1] += kp;
  cam.eye = mix(ef, ed, m); cam.f = norm(mix(ff, fd, m)); const side = norm(cross(cam.f, [0, 1, 0])); cam.u = norm([side[0] * kr, 1, side[2] * kr]);
  cam.fov = (asp < .8 ? 1.38 : 1.15) * (1 - m) + (asp < .8 ? 1.05 : .8) * m; cam.bend = .0022 + (.0042 - .0022) * m;
}
function screenRay(px, py) {
  const t = Math.tan(cam.fov / 2), asp = innerWidth / innerHeight, r = norm(cross(cam.f, cam.u)), u = cross(r, cam.f);
  const a = (px / innerWidth * 2 - 1) * t * asp, b = (1 - py / innerHeight * 2) * t;
  return norm([0, 1, 2].map(i => cam.f[i] + r[i] * a + u[i] * b));
}
// March through the bent view and test the ground as it is drawn, so what you point at is what you get.
function pick(dir, max, skipFlora) {
  let lx = null, ly, lz;
  for (let t = .05; t < max; t += .03) {
    const x = cam.eye[0] + dir[0] * t, z = cam.eye[2] + dir[2] * t, y = cam.eye[1] + dir[1] * t + cam.bend * (x * x + z * z), wx = x + cam.C[0], wz = z + cam.C[2];
    const X = Math.floor(wx), Y = Math.floor(y), Z = Math.floor(wz), e = sim.at(X, Y, Z);
    if (e) { const top = e.t === 'belt' ? .3 : e.t === 'solar' ? .85 : 1; if (y - Y < top) return { x: X & 127, y: Y, z: Z & 127, e, t, at: [x, y, z] }; }
    const b = world.get(X, Y, Z), g = ground(b), soft = g && !made(b) && !ground(world.get(X, Y + 1, Z));
    // Above the block grid but below a raised surface, or inside a block whose surface has sunk.
    const topOf = q => ({ x: X & 127, y: q, z: Z & 127, b: world.get(X, q, Z), px: X & 127, py: q + 1, pz: Z & 127, t, at: [x, y, z] });
    if (!g && y - Y < .5 && ground(world.get(X, Y - 1, Z)) && y - Y < world.lift(wx, Y, wz)) return topOf(Y - 1);
    if (soft && y - Y > .5) { if (y > Y + 1 + world.lift(wx, Y + 1, wz)) { lx = X; ly = Y + 1; lz = Z; continue; } if (lx === null || ly > Y || (lx === X && lz === Z)) return topOf(Y); }
    if (X === lx && Y === ly && Z === lz) continue;
    if (b && b !== B.LIQ && !(skipFlora && flora(b))) return lx === null ? null : { x: X & 127, y: Y, z: Z & 127, b, px: lx & 127, py: ly, pz: lz & 127, t, at: [x, y, z] };
    lx = X; ly = Y; lz = Z;
  }
  return null;
}
function project(x, y, z) {
  const p = [delta(x - cam.C[0]), y, delta(z - cam.C[2])]; p[1] -= cam.bend * (p[0] * p[0] + p[2] * p[2]);
  const d = p.map((v, i) => v - cam.eye[i]), r = norm(cross(cam.f, cam.u)), u = cross(r, cam.f), w = dot(d, cam.f); if (w < .2) return null;
  const t = Math.tan(cam.fov / 2), asp = innerWidth / innerHeight;
  return [(dot(d, r) / (w * t * asp) + 1) / 2 * innerWidth, (1 - dot(d, u) / (w * t)) / 2 * innerHeight, w];
}

// ---- Building and digging -------------------------------------------------------------------
function tryPlace(t, x, y, z, d, quiet) {
  const spec = BUILD[t]; if (!unlocked(t)) return null;
  let why = sim.canPlace(t, x, y, z);
  if (!why && !afford(spec.cost)) why = 'Need ' + Object.keys(spec.cost).filter(k => (G.inv[k] || 0) < spec.cost[k]).map(k => `${spec.cost[k]} ${ITEMS[k].name.toLowerCase()}`).join(' and ');
  if (!why && t !== 'belt') { const a = Math.abs(delta(x + .5 - P.x)), c = Math.abs(delta(z + .5 - P.z)); if (a < .8 && c < .8 && y + 1 > P.y && y < P.y + 1.75) { if (G.mode === 'drone' && !hits(P.x, y + 1, P.z)) P.y = y + 1.01; else why = 'You are standing there'; } }
  if (why) { if (!quiet) { toast(why); sound.no(); } return null; }
  if (flora(world.get(x, y, z))) { world.set(x, y, z, 0); give('fiber'); }
  pay(spec.cost);
  let e = null;
  if (spec.block) world.set(x, y, z, spec.block); else e = sim.add(t, x, y, z, d);
  if (e?.rock) toast('No ore here, so this drill digs rock');
  if (e) { const X = delta(bro.x - x - .5), Z = delta(bro.z - z - .5); if (bro.on && t !== 'belt' && Math.abs(X) < .72 && Math.abs(Z) < .72 && bro.y < y + 1 && bro.y > y - 1) { bro.y = y + 1.02; bro.vy = 3; bro.seen.stand = -99; bro.notice('stand', .8, 5); } else bro.notice(t === 'smelter' ? 'smelter' : 'build', t === 'belt' ? .02 : .3, 45); }
  sound.place(); lightT = 0; for (let i = 0; i < 5; i++) spark(x + Math.random(), y + .1, z + Math.random(), [.9, .88, .82], .7, .07);
  return e || true;
}
function removeEnt(e) {
  if (e.t === 'ship') return;
  const back = sim.remove(e); for (const k in back) give(k, back[k]); for (const k in BUILD[e.t].cost) give(k, BUILD[e.t].cost[k]);
  sound.pop(); if (panelFor === e) closePanel(); burst(e.x + .5, e.y + .4, e.z + .5, [.9, .87, .8], 8);
}
const HARD = { 1: .28, 2: .28, 3: .45, 4: .6, 5: .55, 6: .55, 7: .7, 8: .35, 10: .5, 11: .4, 12: .35, 13: .2, 15: .25 };
function digBlock(x, y, z, b) {
  const rk = flora(b) && world.treeAt.get(idx(x, y, z))?.rock, col = rk ? [...R.pal.slice(9, 12)] : [...R.pal.slice(b * 3, b * 3 + 3)];
  const plant = flora(b) && world.treeAt.get(idx(x, y, z)); world.set(x, y, z, 0); burst(x + .5, y + .5, z + .5, col, 10);
  if (plant) for (const c of plant.cells) burst((c & 127) + .5, (c >> 14) + .5, ((c >> 7) & 127) + .5, plant.rock ? [...R.pal.slice(9, 12)] : [...R.pal.slice(33, 36)], 3); sound.crack(); lightT = 0; G.flags.dug = f('dug') + 1; bro.notice('dig', .12, 50);
  if (ORE_ITEM[b]) give(ORE_ITEM[b], 3); else if (plant?.rock) give('rock', Math.max(3, Math.round(plant.cells.length / 5))); else if (flora(b)) give('fiber', plant ? Math.max(2, Math.round(plant.cells.length / 4)) : 1); else if (b === B.PANEL) give('iron'); else if (b === B.LAMP) { give('crystal'); give('rock'); } else give('rock', b === B.ROCK || b === B.DEEP ? 2 : 1);
}
function updateDig(dt) {
  if (act.dig && G.mode === 'walk' && !panelFor && !cine && !bro.lent('digger') && raid.zap(dt, [cam.C[0] + cam.eye[0], cam.eye[1], cam.C[2] + cam.eye[2]], cam.f)) { digging = null; return; }
  if (act.dig && bro.lent('digger')) { digging = null; if (!act.warned) { act.warned = 1; toast(`${bro.name} has your digger`); sound.no(); } return; }
  const on = act.dig && G.mode === 'walk' && !panelFor && look;
  if (!on || (!look.e && !HARD[look.b]) || look.e?.t === 'ship') { digging = null; if (act.dig && look?.b && !HARD[look.b] && !act.warned) { act.warned = 1; toast('Too hard to dig'); } return; }
  const id = idx(look.x, look.y, look.z);
  if (!digging || digging.id !== id) digging = { id, t: 0, n: look.e ? .3 : HARD[look.b] };
  digging.t += dt; digging.tick = (digging.tick || 0) - dt;
  if (digging.tick <= 0) { digging.tick = .09; sound.dig(); const q = look.b === B.CAP && world.treeAt.get(id)?.rock ? B.ROCK : look.b, c = q ? [...R.pal.slice(q * 3, q * 3 + 3)] : [1, .9, .7]; spark(look.at[0] + cam.C[0], look.at[1], look.at[2] + cam.C[2], c, 1.6, .08); }
  if (digging.t >= digging.n) { look.e ? removeEnt(look.e) : digBlock(look.x, look.y, look.z, look.b); digging = null; }
}
function placeLook() {
  if (!G.tool || G.tool === 'dig' || !look || swapIn(G.tool, look.e)) return;
  let { px: x, py: y, pz: z } = look;
  if (look.e) { // place on the side of the machine that faces you, or on top
    const a = look.at; const fx = a[0] + cam.C[0] - look.x - .5, fy = a[1] - look.y - .5, fz = a[2] + cam.C[2] - look.z - .5, wx = delta(fx), wz = delta(fz), m = Math.max(Math.abs(wx), Math.abs(wz));
    x = look.x; y = look.y; z = look.z; if (fy > .4 || look.e.t === 'belt') y++; else if (Math.abs(wx) === m) x += Math.sign(wx); else z += Math.sign(wz);
  }
  const e = tryPlace(G.tool, x, y, z, G.dir); if (e && e.t === 'belt') hookUp(e);
}
// A belt placed by hand turns the belt behind it to feed it.
function hookUp(e) { const [dx, dz] = DIRS[e.d]; const b = sim.at(e.x - dx, e.y, e.z - dz); if (b && b.t === 'belt' && b.d !== ((e.d + 2) & 3) && !sim.target(b, b.d)) { b.d = e.d; sim.linked = false; } }

const TURNS = new Set(['belt', 'drill', 'smelter', 'assembler', 'crate', 'splitter']);
const aim = (e, d) => { if (e && TURNS.has(e.t) && e.d !== d) { e.d = d; sim.linked = false; } };
// Belt painting from the drone: drag from machine to machine and everything turns to face the right way.
function paintStart(h) {
  if (!h) return;
  if (h.e) { if (h.e.t === 'ship') return; paint = { x: h.e.x, y: h.e.y, z: h.e.z, e: h.e }; return; }
  const e = tryPlace('belt', h.px, h.py, h.pz, G.dir); if (e) paint = { x: h.px, y: h.py, z: h.pz, e };
}
function paintMove(h) {
  if (!paint || !h) return;
  const tx = h.e ? h.x : h.px, tz = h.e ? h.z : h.pz;
  for (let i = 0; i < 40; i++) {
    const dx = delta(tx - paint.x), dz = delta(tz - paint.z); if (!dx && !dz) return;
    const d = Math.abs(dx) >= Math.abs(dz) ? (dx > 0 ? 0 : 2) : (dz > 0 ? 1 : 3), nx = (paint.x + DIRS[d][0]) & 127, nz = (paint.z + DIRS[d][1]) & 127, y = paint.y;
    const isBelt = paint.e.t === 'belt', at = sim.at(nx, y, nz) || [1, -1].map(s => sim.at(nx, y + s, nz)).find(e => e && TURNS.has(e.t));
    if (at) { aim(paint.e, d); G.dir = d; if (at.t === 'ship') { sound.link(); paint = null; return; } if (at.t !== 'belt') sound.link(); paint = { x: nx, y: at.y, z: nz, e: at }; continue; }
    const ground = yy => { const b = world.get(nx, yy, nz); return opaque(b) && !flora(b) || !!sim.at(nx, yy, nz); };
    const free = yy => !sim.canPlace('belt', nx, yy, nz);
    let ny = free(y) ? (!ground(y - 1) && ground(y - 2) && free(y - 1) ? y - 1 : y) : free(y + 1) ? y + 1 : null;
    if (ny === null) { toast('Too steep. Dig a path or fill it in.'); sound.no(); paint = null; return; }
    const e = tryPlace('belt', nx, ny, nz, d); if (!e) { paint = null; return; }
    aim(paint.e, d); G.dir = d; paint = { x: nx, y: ny, z: nz, e };
    if (!isBelt) sound.link();
  }
}
function droneTap(h, dragging) {
  if (!h) return;
  const t = G.tool;
  if (!t) { if (!dragging && h.e) openPanel(h.e); return; }
  if (t === 'dig' && bro.lent('digger')) { if (!dragging) { toast(`${bro.name} has your digger`); sound.no(); } return; }
  if (t === 'dig') { if (h.e && h.e.t !== 'ship') removeEnt(h.e); else if (!dragging && h.b && HARD[h.b]) digBlock(h.x, h.y, h.z, h.b); else if (!dragging && h.b) toast('Too hard to dig'); return; }
  if (!dragging && swapIn(t, h.e)) return;
  if (h.e && !BUILD[t].block) { if (!dragging) { if (h.e.t === t && TURNS.has(t)) { aim(h.e, (h.e.d + 1) & 3); sound.link(); } else openPanel(h.e); } return; }
  tryPlace(t, h.e ? h.x : h.px, h.e ? h.y + 1 : h.py, h.e ? h.z : h.pz, G.dir, dragging);
}

// Dropping a machine on a belt swaps it in, facing the same way, so a line can be upgraded in place.
function swapIn(t, b) {
  if (t === 'belt' || !TURNS.has(t) || !b || b.t !== 'belt') return false;
  if (!afford(BUILD[t].cost)) { toast('Not enough material'); sound.no(); return true; }
  const { x, y, z, d } = b; removeEnt(b); tryPlace(t, x, y, z, d); return true;
}

// ---- Little effects --------------------------------------------------------------------------
function spark(x, y, z, c, v, s) { if (parts.length < 260) parts.push({ x, y, z, c, s, vx: (Math.random() - .5) * v * 2, vy: Math.random() * v * 1.6, vz: (Math.random() - .5) * v * 2, t: .5 + Math.random() * .4 }); }
function burst(x, y, z, c, n) { for (let i = 0; i < n; i++) spark(x + (Math.random() - .5) * .7, y + (Math.random() - .5) * .7, z + (Math.random() - .5) * .7, c, 2, .13); }

// Puffs of smoke, steam and dust.
function puff(x, y, z, s, life, a, c, vx = 0, vy = .5, vz = 0) { if (puffs.length < 110) puffs.push({ x, y, z, s, t: 0, life, a, c, vx: vx + (Math.random() - .5) * .3, vy, vz: vz + (Math.random() - .5) * .3 }); }

function doScan() {
  if (scan && scan.r < 60) return;
  if (bro.lent('scanner')) { toast(`${bro.name} has your scanner`); sound.no(); return; }
  scanFrom(P.x, P.z); G.flags.scanned = 1;
}
function scanFrom(sx, sz) {
  scan = { x: sx, z: sz, r: 1, life: 1 }; sound.scan();
  const best = {};
  for (const p of world.patches) { if (!ORE_ITEM[world.get(p.x, p.y - 1, p.z)]) continue; const d = Math.hypot(delta(p.x - P.x), delta(p.z - P.z)); if (d < 62 && (!best[p.kind] || d < best[p.kind].d)) best[p.kind] = { d, p }; }
  marks = Object.values(best).map(({ d, p }) => ({ x: p.x + .5, y: p.y + 1.4, z: p.z + .5, d, k: ORE_ITEM[p.kind], name: ITEMS[ORE_ITEM[p.kind]].name, until: G.t + 25 }));
  world.relics.forEach(r => { if (!r.got) marks.push({ x: r.x, y: r.y + 3, z: r.z, d: Math.hypot(delta(r.x - P.x), delta(r.z - P.z)), name: 'Relic', until: G.t + 25 }); });
}
function toggleDrone() {
  if (cine || G.mode === 'title') return;
  if (G.mode === 'walk' && bro.lent('drone')) { toast(`${bro.name} has the drone`); sound.no(); return; }
  closePanel(); paint = null; act.dig = false;
  if (G.mode === 'walk') { bro.seen.drone = -99; setTimeout(() => bro.notice('drone', .7, 30), 2500); G.mode = 'drone'; D.x = D.z = 0; D.y = P.y; G.flags.drone = 1; if (document.pointerLockElement) document.exitPointerLock(); }
  else { G.mode = 'walk'; lock(); }
  sound.drone(); syncUI();
}

// ---- The little brother ---------------------------------------------------------------------------
const broEnt = { t: 'bro' };
const bro = new Brother({
  P, world: () => world, time: () => G.t, busy: () => G.mode === 'drone', paused: () => !!panelFor || !!cine || !$('menu').hidden,
  solid, at: (x, y, z) => sim.at(x, y, z), belt: e => { const v = G.perks.has('belts') ? 2.9 : 1.8; return [DIRS[e.d][0] * v, DIRS[e.d][1] * v]; },
  voice: (t, calm) => sound.babble(t, calm, clamp(1.15 - Math.hypot(delta(bro.x - P.x), delta(bro.z - P.z)) / 22, .15, 1)),
  patter: d => sound.patter(1 - d / 9), ui: () => { sayText = ''; panelSig = ''; syncUI(); },
  bump: (x, z) => { P.vx += x * 1.7; P.vz += z * 1.7; const c = Math.cos(P.yaw), q = Math.sin(P.yaw); kick.v += (x * c + z * q >= 0 ? 1 : -1) * (1.1 + Math.abs(x * c + z * q) * .22); kick.p = .35 + Math.random() * .3; sound.bump(); if (digging) digging = null; },
  // Height of whatever he is standing on, as it is drawn.
  floor: (x, y, z) => { const X = Math.floor(x), Z = Math.floor(z); for (let Y = Math.floor(y + .7); Y >= Math.floor(y - 1.2); Y--) { const e = sim.at(X, Y, Z); if (!e) continue; if (e.t !== 'belt') return Y < y - .4 ? Y + 1 : null; const c = Math.cos(e.d * HALF), q = Math.sin(e.d * HALF), l = clamp((x - X - .5) * c + (z - Z - .5) * q, -.5, .5); return Y + .18 + (e.ramp > 0 ? l + .5 : e.ramp < 0 ? .5 - l : 0); } return world.drawn(x, y, z); },
  scrape: (x, y, z) => { burst(x, y + .05, z, [...R.pal.slice(9, 12)], 4); if (Math.hypot(delta(x - P.x), delta(z - P.z)) < 16) sound.dig(); }, gotRock: () => { give('rock', 1); G.flags.rocks = f('rocks') + 1; sound.pop(); },
  advice, order: n => raid.yell(n), threat: () => raid.al, beast: () => raid.beast,
  jet: (x, y, z) => { if (Math.random() < .7) spark(x, y, z, [1, .7, .3], .8, .08); if (Math.random() < .25) puff(x, y - .1, z, .22, .8, .3, [.95, .93, .9]); },
  boop: (x, z) => { if (!scan || scan.r > 25) scanFrom(x, z); }, digAt: (x, y, z, b) => { const c = [...R.pal.slice(b * 3, b * 3 + 3)]; world.set(x, y, z, 0); burst(x + .5, y + .6, z + .5, c, 10); sound.crack(); },
  canLend: t => t === 'digger' ? f('dug') > 3 : t === 'scanner' ? f('scanned') : t === 'drone' ? f('drone') && G.mode === 'walk' : G.mode === 'walk',
  lent: t => { toast(`${bro.name} borrowed your ${TOOLS[t].name}`); digging = null; }, returned: (t, found, early) => { for (const k in found) give(k, found[k]); if (t === 'jetpack' && !early) P.fuel = 0; sound.link(); },
});
// What he comes up with when he is thinking clearly. All of it is true.
let lastAdvice = '';
function advice() {
  const out = [], n = need(), short = Object.keys(n).filter(left), stuck = sim.list.filter(e => e.why && BUILD[e.t]);
  if (ready()) out.push('The launch list is full. We can leave whenever you are ready.');
  else for (const k of short) out.push(`We still need ${left(k)} of ${ITEMS[k].name.toLowerCase()}. I would put everything into that.`);
  if (sim.ratio < .98) out.push(`Power is at ${Math.round(sim.ratio * 100)} percent, so every machine is running slow. Build another solar panel.`);
  if (stuck.length) { const e = stuck[(Math.random() * stuck.length) | 0]; out.push(`One ${BUILD[e.t].name.toLowerCase()} has stopped. ${e.why.replace(/\.$/, '')}.`); }
  const near = world.relics.filter(q => !q.got).map(q => Math.hypot(delta(q.x - P.x), delta(q.z - P.z))).sort((a, b) => a - b)[0]; if (near) out.push(`There is a relic about ${Math.round(near / 5) * 5} steps away. Scan and follow the violet light.`);
  if (!f('drone')) out.push('Building is easier from above. Send up the drone.');
  const l = out.filter(q => q !== lastAdvice); return lastAdvice = l[(Math.random() * l.length) | 0] || '';
}
function yell() { if (!bro.on || cine || G.mode === 'title' || panelFor && panelFor !== broEnt) return; if (yell.t > G.t) return; yell.t = G.t + .55; sound.shout(); toast(`${bro.name.toUpperCase()}!`); kick.p = Math.max(kick.p, .12); bro.yell(); }
function sendForRocks() { if (!bro.on || cine || G.mode === 'title') return; if (bro.loan) { toast(`${bro.name} is busy with your ${TOOLS[bro.loan].name}`); sound.no(); return; } if (bro.rocks()) sound.pop(); }
// The night shift. See night.js.
const raid = new Night({
  P, G, bro, world: () => world, sound, toast, puff, burst, spark, ui: () => { sayText = ''; panelSig = ''; syncUI(); }, enabled: () => SET.night,
  machines: () => sim.list.filter(e => /^(drill|smelter|assembler|solar|wind)$/.test(e.t)), has: e => sim.list.includes(e),
  goo: e => { burst(e.x + .5, e.y + 1, e.z + .5, [.35, .95, .62], 24); sound.splat(); toast(`Your ${BUILD[e.t].name.toLowerCase()} is covered in goo. It stops for a minute.`, true); },
  shove: (x, z) => { P.vx += x; P.vz += z; P.vy = 5.2; P.ground = false; kick.p = .7; kick.v += 2; sound.hit(); if (digging) digging = null; },
  rob: () => { const l = Object.keys(G.inv).filter(k => G.inv[k] > 0); if (!l.length) return; const k = l[(Math.random() * l.length) | 0], n = Math.min(4, G.inv[k]); G.inv[k] -= n; packDirty = true; toast(`It took ${list({ [k]: n })}`); },
  loot: (a, wins) => { G.flags.nights = wins; const n = 6 + Math.min(6, wins); give('crystal', n); toast(`It dropped ${list({ crystal: n })}`, true); },
  shake: v => { kick.p = Math.max(kick.p, .25 + v * .5); kick.v += (Math.random() < .5 ? -1 : 1) * v * 2.2; },
});
// Is he the thing you are looking at? Tested against an upright box around him.
function pickBro(dir, max) {
  if (!bro.on || cine || bro.mode === 'duty') return null; const bx = delta(bro.x - cam.C[0]) - cam.eye[0], bz = delta(bro.z - cam.C[2]) - cam.eye[2], h = Math.hypot(dir[0], dir[2]); if (h < .05) return null;
  const t = (bx * dir[0] + bz * dir[2]) / (h * h); if (t < .1 || t > max) return null; const off = Math.abs(bx * dir[2] - bz * dir[0]) / h, X = cam.eye[0] + dir[0] * t, Z = cam.eye[2] + dir[2] * t, y = cam.eye[1] + dir[1] * t + cam.bend * (X * X + Z * Z) - bro.y - bro.lift;
  return off < .34 && y > -.05 && y < 1.5 ? { e: broEnt, t } : null;
}
let sayText = '', sayW = 0, sayH = 0;
function drawSay() {
  const o = $('say'), on = bro.on && bro.text && !cine && G.mode !== 'title' && !panelFor; if (o.hidden === !!on) o.hidden = !on; if (!on) { sayText = ''; return; }
  const key = bro.text + (bro.asking || ''); if (key !== sayText) { sayText = key; $('sayText').textContent = bro.text; $('sayName').textContent = bro.mode === 'duty' ? `${bro.name}, on duty` : bro.name; $('sayFace').src = raid.beast ? ICON.beast : ICON.bro; $('sayBtns').hidden = !bro.asking; o.style.animation = 'none'; void o.offsetWidth; o.style.animation = ''; sayW = o.offsetWidth; sayH = o.offsetHeight; }
  const p = project(bro.x, bro.y + bro.lift + (raid.beast ? 3.3 : 1.62), bro.z), dock = $('dock').offsetHeight, tall = innerHeight > innerWidth, thumbs = touch && G.mode === 'walk', low = innerHeight - (thumbs && tall ? 384 : dock + 14) - sayH, side = 14; let x, y, off = !p || p[0] < -40 || p[0] > innerWidth + 40 || p[1] < 0 || p[1] > innerHeight;
  if (off !== o.classList.contains('off')) { o.classList.toggle('off', off); sayW = o.offsetWidth; sayH = o.offsetHeight; }
  if (off) { x = innerWidth > 760 ? innerWidth / 2 - sayW - 60 : side; y = low; } else { x = clamp(p[0] - sayW / 2, 10, innerWidth - sayW - (thumbs && !tall ? 180 : touch ? 10 : 80)); y = clamp(p[1] - sayH - 14, G.mode === 'walk' && innerWidth < 760 ? $('goal').offsetHeight + 24 : 60, low); }
  o.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
}
// You, as the drone sees you. Same skeleton as your brother, a size up.
const samRig = new Rig(), SAM = 1.24; let samAt = null;
function poseSam(dt) {
  if (G.m < .02) { samRig.reset(); samAt = null; return; } const v = samAt ? Math.hypot(delta(P.x - samAt[0]), delta(P.z - samAt[1])) / Math.max(dt, .001) : 0; samAt = [P.x, P.z]; R.models.sam.bones = samRig.m;
  samRig.update(dt, { x: P.x / SAM, y: P.y / SAM, z: P.z / SAM, a: P.yaw - HALF, v: Math.min(8, v) / SAM, ground: P.ground, floor: (x, y, z) => { const h = bro.api.floor(x * SAM, y * SAM, z * SAM); return h === null ? null : h / SAM; }, pose: 'rest', look: null });
}
// On the title screen he runs laps around the rocket.
const titleBro = { x: 0, y: 0, z: 0, a: 0, v: 3.4, ground: true, pose: 'cheer', look: null, talk: false, floor: (x, y, z) => world.drawn(x, y, z) };
function poseTitle(dt) {
  if (!bro.on || !world) return; const L = world.landing, q = -G.t * .92 + 1.2, r = 3.7 + Math.sin(G.t * .7) * .2, o = titleBro; o.x = L.x + .5 + Math.cos(q) * r; o.z = L.z + .5 + Math.sin(q) * r; o.y = L.y; o.a = q - Math.PI / 2; o.pose = G.t % 9 < 3 ? 'cheer' : 'rest'; bro.rig.update(dt, o);
}
let dutyN = -1;
function drawDuty() {
  const on = !!raid.al && !raid.beast && raid.al.k !== 'leave' && raid.al.k !== 'flung' && !panelFor && !cine, o = $('duty'); if (o.hidden === on) o.hidden = !on; if (!on) return;
  const n = raid.duty ? YELLS : Math.floor(raid.meter + .01); if (n !== dutyN) { dutyN = n; o.querySelectorAll('i').forEach((q, i) => q.classList.toggle('on', i < n)); $('dutyB').textContent = raid.duty ? 'Stand back' : `Yell at ${bro.name}`; }
}
function drawNight() {
  if (cine) return; const a = raid.al, u = raid.duty;
  if (a) { R.models.alien.bones = raid.ar.m; R.put('alien', a.x, a.y - (a.sink || 0), a.z, a.a + a.spin, 0, raid.size()); }
  if (raid.beast) { R.models.beast.bones = raid.br.m; R.put('beast', u.x, u.y, u.z, u.a, 0, raid.big()); }
  else if (u) { const p = [delta(u.x - cam.C[0]), u.y, delta(u.z - cam.C[2])], k = Math.min(1, u.t); R.beam(p, [p[0], p[1] + 26, p[2]], .35 + u.t * .35, [.5 * k, .3 * k, .1 * k], 1); R.beam([p[0], p[1] + .7, p[2]], [p[0], p[1] + .7, p[2]], 1.5 * k, [.3 * k, .17 * k, .05 * k]);
    for (let i = 0; i < 14; i++) { const q = i / 14, g = u.t * (7 + i % 3) + i * 2.4, h = (q + u.t * .9) % 1; R.put('mote', u.x + Math.cos(g) * (.75 - h * .3), u.y + bro.lift + h * 1.7, u.z + Math.sin(g) * (.75 - h * .3), 0, 0, .09 * Math.sin(h * Math.PI) * k, .6, 0, 1, .72, .25); } }
  if (raid.star) { const q = raid.star, k = Math.sin(Math.min(1, q.t / 1.2) * Math.PI), p = [delta(q.x - cam.C[0]), q.y, delta(q.z - cam.C[2])]; R.beam(p, p, 3.2 * k, [k, k, k]); }
  for (const e of sim.list) if (e.gum > 0) R.put('goo', e.x + .5, e.y + (e.t === 'solar' ? -.32 : e.t === 'wind' ? -.75 : .04), e.z + .5, e.d * HALF, 0, Math.min(1, e.gum / 3), 0, 0, 1, 1, 1, .8, true);
}
function drawBro() {
  if (!bro.on || cine && cine.k !== 'title' || raid.beast) return; const o = cine ? titleBro : bro, { x, z, a } = o, y = bro.rig.y, talk = !cine && bro.talkT > 0; R.bones = bro.rig.m;
  R.put('bro', x, y, z, a); R.put((talk && Math.sin(G.t * 23) > -.25) || (!cine && bro.munch > 0 && Math.sin(G.t * 11) > 0) ? 'broTalk' : !cine && (bro.calm || bro.mode === 'sulk') ? 'broFlat' : 'broSmile', x, y, z, a);
  R.put('broBowl', x, y, z, a, 0, 1, 0, 0, 1, 1, 1, .3, true); if (cine) return;
  if (bro.loan && bro.loan !== 'jetpack') { const h = bro.rig.hand[0], p = bro.rig.world(bro, [h[0] + .1, h[1] + .075, h[2]]); R.put('tool', ...p, a, 1, .8); }
  if (bro.carry) { const [h, l] = bro.rig.hand, p = bro.rig.world(bro, [(h[0] + l[0]) / 2 + (bro.offerT > 0 ? .06 : .035), (h[1] + l[1]) / 2 - (bro.offerT > 0 ? .0 : .06), (h[2] + l[2]) / 2]), c = R.pal; R.put('boulder', ...p, a + .6, 0, .2, 0, 0, c[9] * 1.15 + .03, c[10] * 1.15 + .03, c[11] * 1.15 + .03); }
}

// ---- Wildlife ------------------------------------------------------------------------------------
// Gliders circle overhead. Hoppers wander the grass and bolt when you come close.
let hoppers = [];
function seedLife() {
  hoppers = []; let q = world.seed % 9973 + 7; const rnd = () => (q = (q * 1103 + 377) % 9973) / 9973;
  for (let i = 0; i < 400 && hoppers.length < 16; i++) { const x = rnd() * W, z = rnd() * W, y = world.surface(Math.floor(x), Math.floor(z)); if (world.get(Math.floor(x), y - 1, Math.floor(z)) === B.TOP && !world.get(Math.floor(x), y, Math.floor(z))) hoppers.push({ x, y, z, a: rnd() * 6.28, t: rnd() * 3, go: 0, h: rnd() * 6, s: .75 + rnd() * .5, tint: rnd() }); }
}
function updateLife(dt) {
  for (const o of hoppers) {
    const dx = delta(o.x - P.x), dz = delta(o.z - P.z), d = Math.hypot(dx, dz), scared = d < 4.5 && !cine;
    if (scared) { o.a = Math.atan2(dz, dx) + Math.sin(o.h) * .3; o.go = 1; o.t = .6; } else if ((o.t -= dt) < 0) { o.go = o.go ? 0 : 1; o.t = o.go ? 1 + Math.random() * 2 : 1.5 + Math.random() * 4; o.a += (Math.random() - .5) * 2.4; }
    if (o.go) { const v = (scared ? 4.2 : 1.3) * dt, nx = o.x + Math.cos(o.a) * v, nz = o.z + Math.sin(o.a) * v, X = Math.floor(nx), Z = Math.floor(nz), y = world.surface(X, Z), at = world.get(X, y, Z); o.h += dt * (scared ? 15 : 8);
      if (Math.abs(y - o.y) > 1.6 || at || sim.at(X, y, Z)) { o.a += 1.9; } else { o.x = wrap(nx); o.z = wrap(nz); o.y += (y - o.y) * Math.min(1, dt * 12); } }
    o.up = o.go ? Math.abs(Math.sin(o.h)) * .22 : 0;
  }
}
function drawLife() {
  const c = [...R.pal.slice(33, 36)], s = [...R.pal.slice(3, 6)];
  for (const o of hoppers) if (Math.hypot(delta(o.x - cam.C[0]), delta(o.z - cam.C[2])) < 46) { const t = mix(c, [.95, .9, .82], .35 + o.tint * .5); R.put('hopper', o.x, o.y + world.lift(o.x, Math.round(o.y), o.z) + o.up, o.z, o.a, o.go * .8, o.s, 0, 0, ...t); }
  for (let i = 0; i < 7; i++) { const a = G.t * .07 * (i % 2 ? 1 : .8) + i * .9, r = 24 + i * 5.5, x = 64 + Math.cos(a) * r + (i - 3) * 6, z = 64 + Math.sin(a) * r; R.put('ray', wrap(x), 47 + Math.sin(G.t * .3 + i * 2) * 2 + i * .7, wrap(z), a + Math.PI / 2, 0, 1.5 + (i % 3) * .5, 0, 0, ...mix(s, [1, 1, 1], .5)); }
  // Spores drifting in the air around you.
  if (G.m < .5) for (let i = 0; i < 34; i++) { const k = i * 7.31, B2 = 22, m = (v, o) => ((v - o) % B2 + B2 * 1.5) % B2 - B2 / 2, x = m(k * 3.7 + G.t * .35, cam.C[0]), y = m(k * 5.1 + G.t * .12 + Math.sin(G.t * .5 + k), cam.eye[1]) * .5, z = m(k * 9.3 + Math.sin(G.t * .3 + k) * 1.5, cam.C[2]); R.put('mote', wrap(cam.C[0] + x), cam.eye[1] + y, wrap(cam.C[2] + z), 0, 0, .035 + (i % 4) * .012, .4, 0, ...mix(c, [1, 1, .9], .5)); }
}

// ---- Launch and landing ------------------------------------------------------------------------
function launch() {
  if (!ready()) return;
  if (raid.duty) raid.stand(); raid.reset(); if (bro.loan) bro.giveBack(true); bro.asking = null; bro.mode = 'follow'; bro.text = ''; closePanel(); const r = sim.rates(); if (Object.keys(r).length) G.lines.push({ from: world.name, r });
  G.m = 0; G.tool = null; cine = { k: 'up', t: 0 }; G.mode = 'walk'; if (document.pointerLockElement) document.exitPointerLock(); sound.launch(); syncUI();
}
function cineCamera(dt, asp) {
  const L = world.landing, c = cine; c.t += dt;
  let y = 0;
  if (c.k === 'up') { y = Math.max(0, c.t - 1.4) ** 2.4 * 1.6; if (c.t > 5 && !c.next) { c.next = true; showWarp(); } }
  if (c.k === 'down') { const q = Math.max(0, 1 - c.t / 3.4); y = q * q * 70; if (c.t > 4.4) { cine = null; Object.assign(P, FACING); G.m = 0; syncUI(); save(); toast(`Landed on ${world.name}`); lock(true); return updateCamera(0); } }
  c.y = y; c.flame = c.k === 'up' ? (c.t > .6 ? 1 : 0) : c.k === 'down' && c.t < 3.3 ? 1 : 0;
  const a = c.k === 'title' ? .75 + G.t * .035 : 1.15 + c.t * .09, far = c.k === 'title' ? (asp < .8 ? 17 : 13.5) : 13;
  cam.C = [L.x + .5, 0, L.z + .5];
  const ex = Math.cos(a) * far, ez = Math.sin(a) * far, ey = Math.max(world.surface(Math.floor(L.x + ex), Math.floor(L.z + ez)) + 1.4, L.y + (c.k === 'title' ? 3.4 : 2.2));
  cam.eye = [ex, ey, ez]; const look = [0, L.y + (c.k === 'title' ? (asp < .8 ? 6 : 4.2) : 3 + Math.min(y, 60) * .8), 0];
  cam.f = norm(look.map((v, i) => v - cam.eye[i])); cam.u = [0, 1, 0]; cam.fov = asp < .8 ? 1.15 : .85; cam.bend = .003; D.y = L.y;
  if (c.k === 'title' && asp > 1.1) { const r = norm(cross(cam.f, cam.u)); cam.f = norm(cam.f.map((v, i) => v - r[i] * .3)); }
}
function showWarp() {
  const o = $('warp'); $('warpName').textContent = 'Leaving ' + world.name; $('warpText').textContent = ''; o.hidden = false; requestAnimationFrame(() => o.classList.add('on'));
  setTimeout(() => {
    const seed = (Math.imul(world.seed + 7919, 2654435761) ^ (G.n * 977)) >>> 0; G.dropT = 45; G.tod = .1;
    startWorld(seed, G.n + 1); cine = { k: 'hold', t: 0 };
    $('warpName').textContent = world.name; $('warpText').textContent = world.traits.join('. ') + '.';
    const l = G.lines.at(-1); $('warpLine').textContent = l ? `${l.from} will keep sending ${list(l.r)} every minute.` : '';
    setTimeout(() => { o.classList.remove('on'); cine = { k: 'down', t: 0 }; sound.launch(3); setTimeout(() => { o.hidden = true; }, 900); }, 3800);
  }, 900);
}
const list = r => { const a = Object.keys(r).map(k => `${r[k]} ${r[k] > 1 && ITEMS[k].many || ITEMS[k].name.toLowerCase()}`); return a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a.at(-1) : a[0]; };

// ---- Interface -----------------------------------------------------------------------------------
// What you just picked up, in the corner. Repeats add up instead of stacking.
const got = new Map();
function feed(k, n) {
  if (G.mode === 'title' || cine || !ICON[k]) return; let q = got.get(k);
  if (!q) { q = { n: 0, el: el('div', 'glass') }; q.el.append(icon(k), el('span')); $('feed').append(q.el); got.set(k, q); if (got.size > 5) drop(got.keys().next().value); }
  q.n += n; q.t = 2.6; q.el.lastChild.textContent = `+${q.n} ${q.n > 1 && ITEMS[k].many ? ITEMS[k].many : ITEMS[k].name.toLowerCase()}`; q.el.classList.remove('go');
}
function drop(k) { const q = got.get(k); got.delete(k); q.el.remove(); }
function toast(t, long) { const o = $('toast'); o.textContent = t; o.classList.add('on'); toastT = long ? 6 : 2.4; }
const icon = k => { const i = new Image(); i.src = ICON[k]; i.alt = ''; i.draggable = false; return i; };
const GROUPS = { belt: 1, solar: 1, lamp: 1 };   // a divider goes in front of these
function buildHotbar() {
  const bar = $('hot'); bar.replaceChildren(); let n = 0;
  const mk = (t, name) => { const b = el('button'); b.type = 'button'; b.dataset.t = t; b.setAttribute('aria-label', name); b.append(icon(t === 'rock' ? 'rockB' : t), el('span', '', name)); if (n < 10) b.append(el('u', '', String(++n % 10))); b.append(el('i')); if (t === 'dig') b.lastChild.hidden = true; b.onclick = () => choose(t); bar.append(b); };
  mk('dig', 'Dig'); for (const t in BUILD) if (unlocked(t)) { if (GROUPS[t]) bar.append(el('hr')); mk(t, BUILD[t].short || BUILD[t].name); }
  packDirty = true; syncUI();
}
function choose(t) { G.tool = G.tool === t ? null : t; if (G.tool === 'dig' && G.mode === 'walk' && !touch) { G.tool = null; toast('Hold the left mouse button to dig'); } sound.tick(); syncUI(); const b = document.querySelector(`#hot [data-t="${t}"]`); b?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); }
function rotate() { G.dir = (G.dir + 1) & 3; sound.tick(); const h = G.mode === 'drone' ? hover : look; if (h?.e && TURNS.has(h.e.t) && (!G.tool || h.e.t === G.tool)) aim(h.e, (h.e.d + 1) & 3); }

function syncUI() {
  const play = G.mode !== 'title' && !cine, dr = G.mode === 'drone', b = document.body;
  b.classList.toggle('play', play); b.classList.toggle('drone', play && dr); b.classList.toggle('walk', play && !dr);
  document.querySelectorAll('#hot button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.t === G.tool)));
  $('bDrone').setAttribute('aria-pressed', String(dr)); $('bDrone').setAttribute('aria-label', dr ? 'Back to walking' : 'Drone view');
  const s = G.tool && BUILD[G.tool], tip = $('tip'); tip.hidden = !G.tool;
  if (G.tool) { tip.replaceChildren(el('b', '', s ? s.name : 'Dig'), el('span', '', s ? s.info : 'Tap a machine to take it back, or the ground to dig')); if (s) for (const k in s.cost) { const c = el('span', 'cost' + ((G.inv[k] || 0) < s.cost[k] ? ' short' : '')); c.append(icon(k), String(s.cost[k])); tip.append(c); } }
  $('bPlace').hidden = !G.tool || G.tool === 'dig'; $('bTurn').hidden = !G.tool || !TURNS.has(G.tool);
  $('bDig').classList.toggle('lent', bro.lent('digger')); $('bScan').classList.toggle('lent', bro.lent('scanner')); $('bDrone').classList.toggle('lent', bro.lent('drone'));
}
function refreshPack() {
  packDirty = false; const p = $('pack'); p.replaceChildren();
  for (const k in ITEMS) if (G.inv[k]) { const c = el('span'); c.title = ITEMS[k].name; c.append(icon(k), String(G.inv[k])); p.append(c); }
  document.querySelectorAll('#hot button').forEach(b => { const s = BUILD[b.dataset.t]; if (!s) return; const n = Math.min(...Object.keys(s.cost).map(k => Math.floor((G.inv[k] || 0) / s.cost[k]))); b.lastChild.textContent = n > 99 ? '99' : n; b.classList.toggle('none', !n); });
  const L = $('load'); L.replaceChildren(); const nd = need();
  for (const k in nd) { const h = Math.min(nd[k], G.hold[k] || 0), r = el('div', h >= nd[k] ? 'full' : ''), bar = el('div', 'bar'), i = el('i'); i.style.width = h / nd[k] * 100 + '%'; bar.append(i); r.append(icon(k), el('span', '', ITEMS[k].name), bar, el('span', '', `${h}/${nd[k]}`)); L.append(r); }
}
let uiT = 0, goalKey = '', ringV = -1;
function refreshHud(dt) {
  if ((toastT -= dt) < 0) $('toast').classList.remove('on');
  if (packDirty) { refreshPack(); syncUI(); }
  for (const [k, q] of got) { q.t -= dt; if (q.t < .4) q.el.classList.add('go'); if (q.t <= 0) drop(k); }
  // Digging ring and fuel, every frame so they feel attached to your hand.
  const dp = digging ? Math.min(1, digging.t / digging.n) : 0; if (dp !== ringV) { ringV = dp; $('ring').setAttribute('stroke-dasharray', `${dp * 100} 100`); $('ring').setAttribute('opacity', dp > 0 ? 1 : 0); }
  const fu = P.fuel < .995; $('fuel').classList.toggle('on', fu); if (fu) { $('fuelBar').style.height = Math.max(0, P.fuel) * 100 + '%'; $('fuel').classList.toggle('dry', P.fuel < .25); }
  drawCompass();
  if ((uiT -= dt) > 0) return; uiT = .2;
  if (G.n === 0) for (let i = 8; i >= G.step; i--) if (GOALS[i].ok()) { G.step = i + 1; sound.good(); break; }   // skipping ahead is fine
  const g = goal(), k = g.t + G.n; if (k !== goalKey) { goalKey = k; $('goalT').textContent = g.t; $('goalH').textContent = g.h(); $('goal').classList.remove('pulse'); void $('goal').offsetWidth; $('goal').classList.add('pulse'); }
  const nm = world.name; if (dayName !== nm) { dayName = nm; $('planet').textContent = nm; }
  $('pw').textContent = `${Math.round(sim.use)} of ${Math.round(sim.gen)}`; $('pwBar').style.width = clamp(sim.use / Math.max(1, sim.gen), 0, 1) * 100 + '%'; $('power').classList.toggle('low', sim.ratio < .98);
  if (panelFor) fillPanel();
  const sa = G.tod < .66 ? G.tod / .66 : (G.tod - .66) / .34, dot = $('sunDot'), an = Math.PI * (1 - sa); dot.setAttribute('cx', 22 + Math.cos(an) * 19); dot.setAttribute('cy', 17 - Math.sin(an) * 14.5); dot.setAttribute('fill', G.tod < .66 ? '#ffc53d' : '#b9c4ff');
  const h = $('hint'), e = G.mode === 'walk' && !panelFor && (broLook ? broEnt : look?.e); h.hidden = !e; $('bUse').hidden = !e; $('cross').classList.toggle('use', !!e);
  if (e) $('hintT').textContent = e === broEnt ? bro.name : (e.t === 'ship' ? 'Ship' : BUILD[e.t].name) + (e.why ? '. ' + e.why : '');
  if (sim.sunlight < .05) bro.notice('night', .3, 200); if (sim.ratio < .9) bro.notice('slow', .06, 90);
}
// Compass strip. North is the way you face when you land.
let comp = null;
function drawCompass() {
  const box = $('compass'); if (G.mode !== 'walk' || touch && innerWidth < 1041 || innerWidth < 1041) return;
  if (!comp) { comp = []; for (let i = 0; i < 24; i++) { const n = { 0: 'N', 6: 'E', 12: 'S', 18: 'W' }[i], e = el('span', n ? (i ? '' : 'n') : 't', n || ''); box.append(e); comp.push([e, i / 24 * Math.PI * 2]); } comp.pins = new Map(); }
  const w = box.clientWidth, place = (e, a) => { let d = a - P.yaw; d -= Math.PI * 2 * Math.round(d / (Math.PI * 2)); const x = d / 1.25 * w / 2; e.style.transform = `translate(calc(-50% + ${x.toFixed(1)}px),-50%)`; e.style.opacity = Math.abs(x) > w / 2 - 6 ? 0 : 1 - Math.max(0, Math.abs(x) / (w / 2) - .7) * 2.4; };
  for (const [e, a] of comp) place(e, a);
  const L = world.landing, pins = [{ id: 'ship', x: L.x + .5, z: L.z + .5, k: 'ship' }]; if (bro.on) pins.push({ id: 'bro', x: bro.x, z: bro.z, k: 'bro' }); if (raid.al && raid.al.k !== 'flung') pins.push({ id: 'alien', x: raid.al.x, z: raid.al.z, k: 'alien' }); for (const m of marks) if (m.until > G.t) pins.push({ id: m.name + m.x, x: m.x, z: m.z, k: m.k || 'relic' });
  const live = new Set(); for (const p of pins) { live.add(p.id); let e = comp.pins.get(p.id); if (!e) { e = el('span'); e.append(icon(p.k)); box.append(e); comp.pins.set(p.id, e); } place(e, Math.atan2(delta(p.x - P.x), -delta(p.z - P.z))); }
  for (const [id, e] of comp.pins) if (!live.has(id)) { e.remove(); comp.pins.delete(id); }
}
function drawMarks() {
  const box = $('marks'), L = world.landing, goalH = $('goal').offsetHeight, goalW = $('goal').offsetWidth, all = marks.filter(m => m.until > G.t);
  const ds = Math.hypot(delta(L.x - P.x), delta(L.z - P.z)); if (ds > 15 && !cine && G.mode !== 'title') all.push({ x: L.x + .5, y: L.y + 9, z: L.z + .5, name: 'Ship' });
  while (box.children.length < all.length) box.append(el('div')); while (box.children.length > all.length) box.lastChild.remove();
  all.forEach((m, i) => {
    const e = box.children[i], p = project(m.x, m.y, m.z), d = Math.round(Math.hypot(delta(m.x - P.x), delta(m.z - P.z)));
    if (!p || p[0] < 20 || p[0] > innerWidth - 20 || p[1] < 78 || p[1] < goalH + 44 && p[0] < goalW + 60) { e.style.opacity = 0; return; }
    e.style.opacity = 1; e.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px) translate(-50%,-100%)`; const t = `${m.name} ${d} m`; if (e.textContent !== t) e.textContent = t;
  });
}

// ---- Machine panel -----------------------------------------------------------------------------
let panelSig = '';
function openPanel(e) { if (e === broEnt) { bro.a = Math.atan2(delta(P.z - bro.z), delta(P.x - bro.x)); } panelFor = e; panelSig = ''; $('panel').hidden = false; if (document.pointerLockElement) document.exitPointerLock(); fillPanel(); sound.tick(); }
function closePanel() { if (!panelFor) return; panelFor = null; $('panel').hidden = true; }
const row = (k, a, b) => { const r = el('div', 'item'); r.append(icon(k), el('span', '', ITEMS[k].name), el('b', '', b === undefined ? a : `${a} of ${b}`)); return r; };
const btn = (t, fn, main) => { const b = el('button', main ? 'main' : '', t); b.type = 'button'; b.onclick = () => { fn(); panelSig = ''; if (panelFor) fillPanel(); }; return b; };
function fillBro() {
  const sig = JSON.stringify([bro.loan, bro.asking, bro.mode, bro.calm, bro.quiet > 0, G.inv.fiber > 0, bro.text, bro.name]); if (sig === panelSig) return; panelSig = sig;
  $('panelT').textContent = bro.name; $('panelI').src = ICON.bro; $('panelS').textContent = bro.mode === 'fetch' ? 'Out looking for a rock' : bro.calm ? 'Thinking clearly. It will not last.' : bro.loan ? `Has your ${TOOLS[bro.loan].name}` : bro.quiet > 0 ? 'Chewing. Enjoy the quiet.' : bro.mode === 'wait' ? 'Waiting by the ship, for now' : 'Eight years old. Full of questions.'; $('panelS').className = bro.loan ? 'bad' : bro.quiet > 0 ? 'good' : '';
  const out = [], foot = []; if (bro.text) out.push(el('p', '', `\u201c${bro.text}\u201d`));
  if (bro.asking) foot.push(btn('Fine, be careful', () => bro.answer(true), true), btn('No', () => bro.answer(false)));
  else if (bro.loan) foot.push(btn('Give it back', () => { bro.giveBack(true); closePanel(); lock(); }, true));
  else if (bro.mode === 'fetch') foot.push(btn('Come back', () => bro.come(), true));
  else foot.push(btn('Go find rocks', () => { bro.rocks(); sound.pop(); closePanel(); lock(); }, true), btn('Because I said so', () => bro.why()));
  if (!bro.asking) foot.push(btn('Yell at him', () => yell()));
  if (!bro.loan) { const b = btn(G.inv.fiber ? 'Give him a snack (1 fiber)' : 'Snack (needs fiber)', () => { G.inv.fiber--; packDirty = true; bro.snack(); sound.good(); }); b.disabled = !G.inv.fiber || bro.quiet > 0; foot.push(b); foot.push(bro.mode === 'wait' ? btn('Come with me', () => bro.come()) : btn('Wait by the ship', () => { bro.hold(); closePanel(); lock(); })); }
  if (!bro.loan) out.push(el('p', 'quiet', 'A snack buys about a minute of silence. Cut down plants for fiber. Yell a few times and he may start making sense.')); $('panelBody').replaceChildren(...out); $('panelF').replaceChildren(...foot);
}
function fillPanel() {
  if (panelFor === broEnt) return fillBro();
  const e = panelFor, body = $('panelBody'), sig = JSON.stringify([e.on, e.why, e.n, e.ins, e.has, e.r, e.d, e.buf?.length, G.hold, G.inv.iron, sim.ratio < .98, e.t === 'ship' ? sim.rates() : 0, e.p === undefined ? 0 : Math.round(e.p * 25)]);
  if (sig === panelSig) return; panelSig = sig;
  $('panelT').textContent = e.t === 'ship' ? 'Ship' : BUILD[e.t].name; $('panelI').src = ICON[e.t]; const out = [], foot = [], state = (t, c) => { $('panelS').textContent = t; $('panelS').className = c; };
  if (e.t === 'ship') {
    const nd = need(); state(ready() ? 'Ready to launch' : 'Waiting for parts', ready() ? 'good' : ''); out.push(el('p', '', ready() ? 'Everything is aboard. The factory you leave here keeps running.' : 'Belt these parts in to launch. Anything extra goes to your pack.'));
    for (const k in nd) out.push(row(k, Math.min(nd[k], G.hold[k] || 0), nd[k]));
    const r = sim.rates(); if (Object.keys(r).length) out.push(el('p', 'quiet', `Arriving by belt each minute: ${list(r)}. This is what ${world.name} will send after you leave.`));
    if (Object.keys(nd).some(k => left(k) && G.inv[k])) foot.push(btn('Load from pack', () => { for (const k in nd) { const n = Math.min(left(k), G.inv[k] || 0); G.hold[k] = (G.hold[k] || 0) + n; G.inv[k] -= n; } packDirty = true; sound.good(); }));
    const b = btn('Launch', launch, true); b.disabled = !ready(); foot.push(b);
  } else {
    const st = e.why || (e.t === 'solar' ? (sim.sunlight > .05 ? `Making ${(6 * world.sun * sim.sunlight).toFixed(1)} power` : 'Waiting for sunrise') : e.rock ? 'Digging rock' : e.t === 'wind' ? `Making ${sim.windAt(e.y).toFixed(1)} power at this height` : BUILD[e.t].power ? (sim.ratio < .98 ? `Working at ${Math.round(sim.ratio * 100)}%, not enough power` : 'Working') : BUILD[e.t].info + '.');
    state(st, e.why ? 'bad' : BUILD[e.t].power && sim.ratio < .98 ? 'bad' : e.on || e.t === 'crate' || e.t === 'belt' ? 'good' : '');
    if (BUILD[e.t].power) { const w = el('div', 'work'), i = el('i'); i.style.width = clamp(e.p || 0, 0, 1) * 100 + '%'; w.append(i); out.push(w); }
    if (e.t === 'assembler') {
      const g = el('div', 'recipes'); for (const r in RECIPES) { if (r === 'cell' && G.n === 0) continue; const b = el('button'); b.type = 'button'; b.setAttribute('aria-pressed', String(e.r === r)); b.append(icon(r), el('b', '', ITEMS[r].name), el('span', '', Object.keys(RECIPES[r].in).map(k => `${RECIPES[r].in[k]} ${ITEMS[k].name.toLowerCase()}`).join(' + ')));
        b.onclick = () => { if (e.r !== r) { for (const k in e.ins) give(k, e.ins[k]); e.ins = {}; e.r = r; e.p = 0; sound.link(); } panelSig = ''; fillPanel(); }; g.append(b); } out.push(g);
      for (const k in RECIPES[e.r].in) out.push(row(k, e.ins[k] || 0, RECIPES[e.r].in[k]));
      if (Object.keys(RECIPES[e.r].in).some(k => G.inv[k])) foot.push(btn('Fill from pack', () => { for (const k in RECIPES[e.r].in) while (G.inv[k] > 0 && sim.accept(e, k, e.d)) { G.inv[k]--; packDirty = true; } sound.place(); }));
    }
    if (e.t === 'smelter') { if (e.n) out.push(row(e.k, e.n)); if (G.inv.ironOre || G.inv.copperOre) foot.push(btn('Add ore from pack', () => { for (const k of ['ironOre', 'copperOre']) while (G.inv[k] > 0 && sim.accept(e, k, e.d)) { G.inv[k]--; packDirty = true; } sound.place(); })); }
    if (e.t === 'crate') { const ks = Object.keys(e.has); if (!ks.length) out.push(el('p', 'quiet', 'Empty')); ks.forEach(k => out.push(row(k, e.has[k]))); if (ks.length) foot.push(btn('Take everything', () => { for (const k of ks) give(k, e.has[k]); e.has = {}; sound.good(); }, true)); }
    if (e.buf?.length && e.t !== 'splitter') foot.push(btn(`Take ${e.buf.length} finished`, () => { e.buf.forEach(k => give(k)); e.buf = []; sound.place(); }));
    if (TURNS.has(e.t)) foot.push(btn('Turn', () => { aim(e, (e.d + 1) & 3); sound.link(); })); foot.push(btn('Remove', () => removeEnt(e)));
  }
  body.replaceChildren(...out); $('panelF').replaceChildren(...foot);
}

// ---- Settings, kept apart from the saved game ------------------------------------------------------
const SET = { q: 'auto', look: 100, sound: true, night: true };
function applySettings() {
  R.post = SET.q !== 'light'; R.shadows = SET.q !== 'light'; R.scale = SET.q === 'light' ? .75 : 1; R.coverR = SET.q === 'light' ? 26 : touch && SET.q !== 'high' ? 42 : 50; slow = .016; sound.set(SET.sound);
  document.querySelectorAll('#sQ button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.q === SET.q))); $('sLook').value = SET.look; $('sSound').checked = SET.sound; $('sNight').checked = SET.night; $('sBro').checked = bro.on; $('sName').value = bro.name; $('broRow').hidden = !bro.on;
  try { localStorage.setItem('overburden-set', JSON.stringify(SET)); } catch { /* fine without */ }
}
function openMenu() { applySettingsView(); $('menu').hidden = $('shade').hidden = false; act.dig = false; save(); }
function applySettingsView() { $('sBro').checked = bro.on; $('sName').value = bro.name; $('broRow').hidden = !bro.on; }
function closeMenu() { $('menu').hidden = $('shade').hidden = true; delete $('mNew').dataset.sure; $('mNew').textContent = 'Start over'; save(); lock(true); }

// ---- Controls ----------------------------------------------------------------------------------
let noLock = false;
function lock(soft) { if (touch || noLock || G.mode !== 'walk' || panelFor || cine) return; try { const p = $('c').requestPointerLock?.(); p?.catch?.(() => { if (!soft) { noLock = true; toast(`Drag to look. Hold ${keyName('dig')} to dig, press ${keyName('build')} to build.`, true); } }); } catch { noLock = true; } }
function setupInput() {
  const c = $('c');
  addEventListener('keydown', e => {
    if (G.mode === 'title' || /^(INPUT|SELECT)$/.test(e.target.tagName)) return; if (!$('menu').hidden) { if (e.code === 'Escape' || e.code === CTRL.menu) closeMenu(); return; }
    if (bro.asking && (e.code === CTRL.yes || e.code === CTRL.no)) { bro.answer(e.code === CTRL.yes); return; } if (e.code === CTRL.menu) { if (document.pointerLockElement) document.exitPointerLock(); openMenu(); return; }
    if (e.repeat) { if (['Space', 'Tab'].includes(e.code)) e.preventDefault(); return; }
    keys[e.code] = true; if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
    if (e.code === CTRL.drone || e.code === 'Tab') toggleDrone(); if (e.code === CTRL.yell && !e.repeat) yell(); if (e.code === CTRL.rocks && !e.repeat) sendForRocks();
    if (e.code === CTRL.scan) doScan(); if (e.code === CTRL.turn) rotate(); if (e.code === CTRL.dig) act.dig = true; if (e.code === CTRL.build) placeLook();
    if (e.code === CTRL.use) { if (panelFor) { closePanel(); lock(); } else { const h = G.mode === 'drone' ? hover : broLook || look; if (h?.e) openPanel(h.e); } }
    if (e.code === 'Escape' || e.code === CTRL.back) { if (panelFor) closePanel(); else if (G.tool) { G.tool = null; paint = null; syncUI(); } }
    if (/^Digit\d$/.test(e.code)) { const b = document.querySelectorAll('#hot button')[(+e.code[5] + 9) % 10]; if (b) choose(b.dataset.t); }
  });
  addEventListener('keyup', e => { keys[e.code] = false; if (e.code === CTRL.dig) { act.dig = false; act.warned = 0; } });
  // Esc frees the mouse, so treat that as pause.
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && G.mode === 'walk' && !panelFor && !cine && document.hasFocus()) { if ($('menu').hidden) openMenu(); } });
  document.addEventListener('pointerlockerror', () => { if (!noLock) { noLock = true; toast(`Drag to look. Hold ${keyName('dig')} to dig, press ${keyName('build')} to build.`, true); } });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; act.dig = act.jump = false; });
  c.addEventListener('contextmenu', e => e.preventDefault());
  const ptr = new Map(); let pinch = null;
  c.addEventListener('pointerdown', e => {
    sound.wake(); if (G.mode === 'title' || cine) return; if (panelFor) { closePanel(); if (e.pointerType === 'mouse') lock(); return; }
    const p = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, b: e.button, moved: false, type: e.pointerType, t: performance.now(), role: null }; ptr.set(e.pointerId, p); try { c.setPointerCapture(e.pointerId); } catch { /* synthetic event */ }
    if (G.mode === 'walk') {
      if (e.pointerType === 'mouse') { if (document.pointerLockElement === c) { if (e.button === 0) act.dig = true; if (e.button === 2) placeLook(); } else lock(); p.role = 'look'; }
      else { const L = e.clientX < innerWidth * .42 && ![...ptr.values()].some(q => q.role === 'stick'); p.role = L ? 'stick' : 'look'; if (L) { const s = $('stick'); s.style.left = e.clientX + 'px'; s.style.top = e.clientY + 'px'; s.classList.add('on'); } }
    } else {
      if (ptr.size === 2) { paint = null; for (const q of ptr.values()) q.moved = true; const [a, b] = ptr.values(); pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: D.dist }; return; }
      hover = pick(screenRay(e.clientX, e.clientY), 110, true);
      if (e.button === 0 && G.tool === 'belt') paintStart(hover); else if (e.button === 0 && G.tool && e.pointerType === 'mouse') { droneTap(hover); p.role = 'brush'; p.last = hover && idx(hover.x, hover.y, hover.z); }
    }
  });
  c.addEventListener('pointermove', e => {
    if (document.pointerLockElement === c) { const k = .000023 * SET.look; P.yaw += clamp(e.movementX, -160, 160) * k; P.pitch = clamp(P.pitch - clamp(e.movementY, -160, 160) * k, -1.5, 1.5); return; }
    const p = ptr.get(e.pointerId); if (!p) { if (G.mode === 'drone') hover = pick(screenRay(e.clientX, e.clientY), 110, true); return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; if (Math.hypot(p.x - p.sx, p.y - p.sy) > 9) p.moved = true;
    if (G.mode === 'walk') {
      if (p.role === 'stick') { let x = (p.x - p.sx) / 52, y = (p.y - p.sy) / 52; const l = Math.hypot(x, y); stick.run = l > 1.25; if (l > 1) { x /= l; y /= l; } stick.x = x; stick.y = y; $('nub').style.transform = `translate(${x * 34}px,${y * 34}px)`; }
      else { const k = (p.type === 'mouse' ? .000036 : .000062) * SET.look; P.yaw += dx * k; P.pitch = clamp(P.pitch - dy * k, -1.5, 1.5); }
      return;
    }
    const pan = () => { const k = D.dist * Math.tan(cam.fov / 2) * 2 / innerHeight; D.x -= dx * k; D.z -= dy * k * 1.15; limitDrone(); };
    if (ptr.size >= 2) { const [a, b] = ptr.values(); if (pinch) D.dist = clamp(pinch.z * pinch.d / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), 9, 36); const k = D.dist * Math.tan(cam.fov / 2) / innerHeight; D.x -= dx * k; D.z -= dy * k * 1.15; limitDrone(); return; }
    hover = pick(screenRay(e.clientX, e.clientY), 110, true);
    if (p.b === 2 || p.b === 1) return pan();
    if (paint) return paintMove(hover);
    if (p.role === 'brush' || (G.tool === 'dig' && p.type !== 'mouse')) { const id = hover && idx(hover.x, hover.y, hover.z); if (hover && id !== p.last) { p.last = id; droneTap(hover, true); } return; }
    if (p.moved && G.tool !== 'belt') pan();
  });
  const up = e => {
    const p = ptr.get(e.pointerId); if (!p) return; ptr.delete(e.pointerId); if (ptr.size < 2) pinch = null;
    if (p.role === 'stick') { stick.x = stick.y = 0; stick.run = false; $('stick').classList.remove('on'); $('nub').style.transform = ''; }
    if (e.pointerType === 'mouse' && G.mode === 'walk') { act.dig = false; act.warned = 0; }
    if (e.type === 'pointercancel') { paint = null; return; }
    if (G.mode === 'walk' && p.role === 'look' && p.type !== 'mouse' && !p.moved && performance.now() - p.t < 300) { const ray = screenRay(e.clientX, e.clientY), h = pickBro(ray, REACH) || pick(ray, REACH + 1); if (h?.e) openPanel(h.e); }
    if (G.mode === 'drone') { if (paint) { paint = null; save(); } else if (!p.moved && p.role !== 'brush' && p.b === 0 && G.tool !== 'belt') { const q = !G.tool && pickBro(screenRay(e.clientX, e.clientY), 90); q ? openPanel(broEnt) : droneTap(hover); } else if (!p.moved && p.b === 2 && G.tool) { G.tool = null; syncUI(); } }
  };
  c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
  c.addEventListener('wheel', e => { e.preventDefault(); if (G.mode === 'drone') D.dist = clamp(D.dist * Math.exp(e.deltaY * .0012), 9, 36); else if (G.mode === 'walk') { const bs = [...document.querySelectorAll('#hot button')].map(b => b.dataset.t).slice(1); const i = bs.indexOf(G.tool); choose(bs[(i + (e.deltaY > 0 ? 1 : -1) + bs.length) % bs.length]); } }, { passive: false });
  const hold = (id, on, off) => { const b = $(id); b.addEventListener('pointerdown', e => { e.preventDefault(); sound.wake(); try { b.setPointerCapture(e.pointerId); } catch { /* synthetic */ } b.classList.add('down'); on(); }); for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, () => { b.classList.remove('down'); off?.(); }); b.addEventListener('contextmenu', e => e.preventDefault()); };
  hold('bDig', () => { act.dig = true; }, () => { act.dig = false; act.warned = 0; }); hold('bJump', () => { act.jump = true; }, () => { act.jump = false; });
  hold('bPlace', placeLook); hold('bTurn', rotate); hold('bUse', () => { if (broLook) openPanel(broEnt); else if (look?.e) openPanel(look.e); });
  $('sayYes').onclick = () => bro.answer(true); $('sayNo').onclick = () => bro.answer(false);
  $('bDrone').onclick = toggleDrone; $('bScan').onclick = doScan; $('panelX').onclick = () => { closePanel(); lock(); };
  $('bMenu').onclick = () => { if (document.pointerLockElement) document.exitPointerLock(); openMenu(); }; $('mBack').onclick = $('shade').onclick = closeMenu;
  $('sQ').onclick = e => { const q = e.target.dataset?.q; if (q) { SET.q = q; applySettings(); } }; $('sLook').oninput = e => { SET.look = +e.target.value; applySettings(); }; $('sSound').onchange = e => { SET.sound = e.target.checked; applySettings(); };
  $('sNight').onchange = e => { SET.night = e.target.checked; applySettings(); if (!SET.night && raid.al && !raid.duty) raid.leave(); };
  $('duty').onclick = () => yell();
  $('sBro').onchange = e => { bro.on = e.target.checked; if (bro.on) { bro.reset(wrap(P.x - 1.5), P.y + .1, wrap(P.z + 1)); bro.fly = 1; } else { bro.loan = bro.asking = null; bro.text = ''; } $('broRow').hidden = !bro.on; syncUI(); save(); };
  $('sName').oninput = e => { bro.name = e.target.value.trim() || 'Tater'; }; $('sName').onchange = () => save();
  $('mNew').onclick = () => { if ($('mNew').dataset.sure) { newGame(); buildHotbar(); G.mode = 'walk'; G.m = 0; G.tool = null; syncUI(); closeMenu(); } else { $('mNew').dataset.sure = 1; $('mNew').textContent = 'Erase this game? Press again'; } };
  $('goal').onclick = () => $('goal').classList.toggle('small');
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); }); addEventListener('pagehide', save);
}
function limitDrone() { const l = Math.hypot(D.x, D.z); if (l > RANGE) { D.x *= RANGE / l; D.z *= RANGE / l; } }

// ---- Frame -------------------------------------------------------------------------------------
function wish() {
  const on = (a, b) => keys[CTRL[a]] || keys[b] ? 1 : 0, x = on('right', 'ArrowRight') - on('left', 'ArrowLeft') + stick.x, y = on('down', 'ArrowDown') - on('up', 'ArrowUp') + stick.y;
  const l = Math.max(1, Math.hypot(x, y)); return [x / l, y / l];
}
function update(dt) {
  G.t += dt; if (G.mode === 'title') { poseTitle(dt); updateLife(dt); updateCamera(dt); return; }
  if (!cine || cine.k !== 'hold') G.tod = (G.tod + dt / DAY) % 1;
  for (let r = dt; r > 0; r -= 1 / 30) sim.step(Math.min(r, 1 / 30));
  if (!cine) {
    const [wx, wy] = panelFor ? [0, 0] : wish();
    if (G.mode === 'walk') { const s = Math.sin(P.yaw), c = Math.cos(P.yaw); movePlayer(dt, [wx * c - wy * s, wx * s + wy * c]); }
    else { movePlayer(dt, [0, 0]); const v = D.dist * 1.1 * dt; if (wx || wy) { D.x += wx * v; D.z += wy * v; limitDrone(); } }
    for (const r of world.relics) if (!r.got && Math.hypot(delta(r.x - P.x), delta(r.z - P.z)) < 1.9 && Math.abs(P.y - r.y) < 3) takeRelic(r);
    if (G.lines.length && (G.dropT -= dt) < 0) {
      G.dropT = 60; const sum = {}; for (const l of G.lines) for (const k in l.r) { for (let i = 0; i < l.r[k]; i++) sim.onShip(k); sum[k] = (sum[k] || 0) + l.r[k]; }
      toast(`Supply drop: ${list(sum)}`, true); sound.good(); const L = world.landing; burst(L.x + .5, L.y + 5, L.z + .5, [1, .8, .4], 26);
    }
  }
  if (!cine) { raid.update(dt); bro.update(dt); for (const o of hoppers) if (o.go && Math.hypot(delta(o.x - bro.x), delta(o.z - bro.z)) < 5) { bro.notice('hopper', .01, 120); break; } }
  updateLife(dt); updateCamera(dt); poseSam(dt);
  look = G.mode === 'walk' && !cine ? pick(cam.f, REACH) : null; broLook = G.mode === 'walk' && !cine ? pickBro(cam.f, 4.2) : null; if (broLook && look && look.t < broLook.t) broLook = null;
  updateDig(dt);
  if (scan) { scan.r += dt * 21; if (scan.r > 66) { scan.life -= dt * .06; if (scan.life <= 0) scan = null; } }
  for (const p of parts) { p.vy -= 9 * world.gravity * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.t -= dt; } parts = parts.filter(p => p.t > 0);
  for (const p of puffs) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy *= 1 - dt * .4; } puffs = puffs.filter(p => p.t < p.life);
  if ((smokeT -= dt) < 0) { smokeT = .22; for (const e of sim.list) { if (!e.on || puffs.length > 80 || Math.hypot(delta(e.x - cam.C[0]), delta(e.z - cam.C[2])) > 36) continue; const c = Math.cos(e.d * HALF), q = Math.sin(e.d * HALF);
    if (e.t === 'smelter' && Math.random() < .7) puff(e.x + .5 - .22 * c + .18 * q, e.y + 1.6, e.z + .5 - .22 * q - .18 * c, .26, 2.6, .42, [.5, .47, .5], .25, .85, .1); else if (e.t === 'drill' && Math.random() < .45) puff(e.x + .5 + (Math.random() - .5) * .7, e.y + .1, e.z + .5 + (Math.random() - .5) * .7, .2, 1.1, .3, [.62, .52, .5], 0, .35); else if (e.t === 'assembler' && Math.random() < .3) spark(e.x + .5, e.y + .62, e.z + .5, [1, .85, .4], .9, .035); } }
  refreshHud(dt); drawSay(); drawDuty();
}
function takeRelic(r) {
  r.got = true; bro.seen.relic = -99; setTimeout(() => bro.notice('relic', 1, 5), 900); sound.relic(); burst(r.x, r.y + 1.2, r.z, [.75, .4, 1], 40);
  const next = PERK_ORDER.find(p => !G.perks.has(p));
  if (next) { G.perks.add(next); showRelic(PERKS[next].name, PERKS[next].text); buildHotbar(); }
  else { give('iron', 40); give('copper', 40); give('crystal', 30); showRelic('Old cargo', '40 iron, 40 copper and 30 crystal, sealed and still good.'); }
  save();
}
let relicT; function showRelic(a, b) { const o = $('relic'); $('relicT').textContent = a; $('relicP').textContent = b; o.classList.add('on'); clearTimeout(relicT); relicT = setTimeout(() => o.classList.remove('on'), 6500); }

function frameState() {
  const p = R.P, tod = G.tod, a = tod < .66 ? tod / .66 * Math.PI : Math.PI + (tod - .66) / .34 * Math.PI, qa = Math.round(a * 700) / 700;
  const sun = norm([Math.cos(qa), Math.sin(qa), .42]), sy = sun[1], day = sstep(-.12, .22, sy), low = 1 - sstep(.02, .42, Math.abs(sy)), up = sy > 0;
  sim.sunlight = sstep(0, .3, sy);
  const sunC = up ? mix([2.5, 1.25, .62], [2.35, 2.2, 1.95], sstep(.03, .5, sy)).map(v => v * sstep(0, .1, sy) * (.72 + .28 * world.sun)) : [.3, .38, .66].map(v => v * sstep(0, .16, -sy));
  const nz = p.zen.map((v, i) => v * .03 + [.004, .012, .06][i]), nh = p.hor.map((v, i) => v * .035 + [.012, .034, .12][i]);
  const dusk = mix(p.hor, [1, .36, .16], .45), hor = mix(nh, mix(p.hor, dusk, low), day), zen = mix(nz, mix(p.zen, p.zen.map(v => v * .55), low), day);
  const gray = zen.reduce((q, v) => q + v, 0) / 3, ambS = mix([.1, .125, .23], mix(zen, [gray + .3, gray + .3, gray + .3], .55).map(v => v * 1.05), day), ambG = mix([.045, .05, .1], mix(hor, [.4, .35, .35], .5).map(v => v * .5), day);
  if ((lightT -= 1 / 60) < 0) {
    lightT = .5; lights = [];
    for (const [i, b] of world.edits) if (b === B.LAMP) lights.push([(i & 127) + .5, (i >> 14) + .5, ((i >> 7) & 127) + .5, 11, [1.5, 1.1, .62]]);
    for (const e of sim.list) if (e.t === 'smelter' && e.on) { const [x, z] = DIRS[e.d]; lights.push([e.x + .5 + x * .7, e.y + .6, e.z + .5 + z * .7, 5, [1.1, .42, .1]]); }
    for (const r of world.relics) if (!r.got) lights.push([r.x, r.y + 1.3, r.z, 9, [.9, .45, 1.5]]);
    const L = world.landing; for (const s of [2.4, -2.4]) lights.push([L.x + .5 + s, L.y + 1.4, L.z + .5, 7, [.55, .4, .2]]);
    lights.forEach(l => { l.d = Math.hypot(delta(l[0] - cam.C[0]), delta(l[2] - cam.C[2])); }); lights.sort((x, y) => x.d - y.d);
  }
  const PL = new Float32Array(32), PLC = new Float32Array(24); let n = 0;
  const night = 1 - day, glowK = .35 + .65 * night;
  const cover = G.mode === 'walk' && !cine ? 1 - world.light(Math.floor(P.x), Math.floor(P.y + 1.5), Math.floor(P.z)) / 15 : 0, torch = Math.max(night * .75, cover);
  cam.torch = (cam.torch || 0) + (torch - (cam.torch || 0)) * .06;
  if (G.mode === 'walk' && !cine && cam.torch > .05) { PL.set([cam.eye[0] + cam.f[0] * 1.2, cam.eye[1] + cam.f[1] * 1.2 + .3, cam.eye[2] + cam.f[2] * 1.2, 17], 0); PLC.set([1.25, 1.12, .9].map(v => v * cam.torch), 0); n = 1; }
  const spot = (x, y, z, rad, c) => { if (n < 8) { PL.set([delta(x - cam.C[0]), y, delta(z - cam.C[2]), rad], n * 4); PLC.set(c, n * 3); n++; } };
  if (!cine && raid.al) spot(raid.al.x, raid.al.y + 3.4, raid.al.z, 10, [.35, .75, .95].map(v => v * night)); if (!cine && raid.duty) spot(raid.duty.x + Math.cos(raid.duty.a + 1.2) * 2.4, raid.duty.y + 3, raid.duty.z + Math.sin(raid.duty.a + 1.2) * 2.4, 11, [1.35, .95, .5].map(v => v * Math.max(night, .2)));
  for (const l of lights) { if (n > 7) break; PL.set([delta(l[0] - cam.C[0]), l[1], delta(l[2] - cam.C[2]), l[3]], n * 4); PLC.set(l[4].map(v => v * glowK), n * 3); n++; }
  const m = cine ? .4 : G.m;
  return { t: G.t, eye: cam.eye, f: cam.f, u: cam.u, C: cam.C, fov: cam.fov, bend: cam.bend, light: up ? sun : norm([-sun[0], -sun[1], .42]), sunC, ambS, ambG, hor, zen, night,
    glow: up ? mix([1, .42, .14], [.55, .46, .34], sstep(.05, .5, sy)).map(v => v * sstep(-.02, .08, sy)) : [.05, .07, .13], fog: [26 + 8 * m, 60], shOn: Math.abs(sy) > .03, shExt: 34 + 8 * m, shY: cine ? world.landing.y : mix([P.y], [D.y], G.m)[0],
    giant: [-.62, .42, -.72], giantC: p.giant, cloud: mix(nh.map(v => v * 1.4), mix(p.cloud, hor, low * .6), day), beltV: G.perks.has('belts') ? 5.8 : 3.6,
    grid: G.mode === 'drone' && G.tool ? G.m : 0, cut: cine ? 0 : G.m, sel: selGlow, scan: scan ? [delta(scan.x - cam.C[0]), scan.r, delta(scan.z - cam.C[2]), scan.life] : [0, 0, 0, 0], nPL: n, PL, PLC,
    shade: .6 * day * (up ? 1 : .3), ridge: p.rock.map((v, i) => v * (ambS[i] * .8 + sunC[i] * .2) + hor[i] * .1), aur: p.cap,
    tool: G.mode === 'walk' && G.m < .05 && !cine && !bro.lent('digger') ? { x: Math.sin(P.bob) * .012 * P.walk, y: -Math.abs(Math.cos(P.bob)) * .014 * P.walk + (digging ? Math.sin(G.t * 60) * .004 : 0), z: digging ? .03 : 0, on: digging ? 1 : .2 } : null };
}
const HALF = Math.PI / 2, TINT = {}; let selGlow = null;
function drawThings() {
  const L = world.landing, near = e => Math.hypot(delta(e.x - cam.C[0]), delta(e.z - cam.C[2])) < 64;
  for (const e of sim.list) {
    if (!near(e)) continue;
    const x = e.x + .5, z = e.z + .5, a = e.d * HALF;
    if (e.t === 'belt') {
      R.put(e.turn < 0 ? 'beltL' : e.turn > 0 ? 'beltR' : 'belt', x, e.y, z, a, 1, 1, 0, e.ramp || 0);
      const c = Math.cos(a), s = Math.sin(a);
      for (const q of e.items) {
        let lx, lz, r = a;
        if (!q.s) { lx = q.t - .5; lz = 0; } else { const th = q.t * HALF; lx = .5 - .5 * Math.cos(th); lz = q.s * .5 - q.s * .5 * Math.sin(th); r = a - q.s * (HALF - th); }
        const h = e.ramp > 0 ? lx + .5 : e.ramp < 0 ? .5 - lx : 0, I = ITEMS[q.k], T = TINT[q.k] ||= rgb(I.color);
        R.put(I.shape, x + lx * c - lz * s, e.y + .18 + h, z + lx * s + lz * c, r, 0, 1, I.glow ? .5 : 0, 0, T[0], T[1], T[2]);
      }
    } else R.put(e.t, x, e.y, z, a, e.on ? 1 : 0);
  }
  for (const t of world.trees) if (!t.dead) { const x = delta(t.x - cam.C[0]) - cam.eye[0], z = delta(t.z - cam.C[2]) - cam.eye[2]; if (x * x + z * z < 4400 && (G.m > .3 || cine || x * cam.f[0] + z * cam.f[2] > -9)) R.put(t.model, t.x, t.y, t.z, t.rot, 0, t.s); }
  drawLife();
  R.put('flag', L.x + 3.3, L.y, L.z - 2.6, .3);
  const sy = cine?.y || 0;
  // While you build from above, the ship turns to glass so it never hides a belt.
  const glass = G.mode === 'drone' && G.tool && !cine; R.put('ship', L.x + .5, L.y + sy, L.z + .5, 0, 0, 1, 0, 0, 1, 1, 1, glass ? .3 : 1, !!glass);
  if (cine?.flame) { R.put('flame', L.x + .5, L.y + sy + .3, L.z + .5, 0, 1); if (sy < 16) for (let i = 0; i < 2; i++) { const q = Math.random() * 6.28, v = 2.5 + Math.random() * 3.5; puff(L.x + .5 + Math.cos(q), L.y + .3, L.z + .5 + Math.sin(q), .7, 2.2, .5, [.93, .88, .84], Math.cos(q) * v, .5, Math.sin(q) * v); } R.beam([0, L.y + sy - .6, 0], [0, L.y + sy - .6, 0], 5, [1, .55, .2]); }
  for (const r of world.relics) if (!r.got) {
    const x = delta(r.x - cam.C[0]), z = delta(r.z - cam.C[2]), d = Math.hypot(x, z), k = clamp(1.25 - d / 85, 0, 1) * clamp((d - 1) / 5, .15, 1);
    R.put('relic', r.x, r.y, r.z, 0, 1); R.beam([x, r.y, z], [x, r.y + 70, z], .55, [.62, .3, 1].map(v => v * k), 1); R.beam([x, r.y + 1.2, z], [x, r.y + 1.2, z], 2.2, [.35, .16, .6]);
  }
  const night = clamp(1 - sim.sunlight * 1.4, 0, 1);
  for (const l of lights) if (l.d < 55 && l[3] > 10) { const p = [delta(l[0] - cam.C[0]), l[1], delta(l[2] - cam.C[2])]; R.beam(p, p, 1.9, [.5, .36, .2].map(v => v * (.15 + night))); }
  drawBro(); drawNight();
  for (const p of puffs) { const q = p.t / p.life; R.put('puff', p.x, p.y, p.z, p.x * 9 + q, 0, p.s * (1 + q * 2.6), .05, 0, ...p.c, p.a * Math.sin(Math.min(1, q * 1.15 + .12) * Math.PI) ** .8, true); }
  if (G.m > .02 && !cine) R.put('sam', P.x, samRig.y * SAM, P.z, P.yaw - HALF, 0, SAM);
  for (const p of parts) R.put('pebble', p.x, p.y, p.z, p.t * 9, 0, p.s * 2.6 * Math.min(1, p.t * 3), .12, 0, ...p.c);

  selGlow = null;
  const h = G.mode === 'drone' ? hover : look; if (cine || panelFor || !h) return;
  if (G.mode === 'walk') {
    if (digging) { const o = [.27, -.27, .75], r = norm(cross(cam.f, cam.u)), u = cross(r, cam.f), a = [0, 1, 2].map(i => cam.eye[i] + r[i] * o[0] + u[i] * o[1] + cam.f[i] * o[2]); a[1] += cam.bend * (a[0] ** 2 + a[2] ** 2); R.beam(a, h.at, .05 + Math.random() * .025, [1, .62, .2]); R.beam(h.at, h.at, .5 + Math.random() * .15, [1, .5, .15]); }
    selGlow = !h.e && !flora(h.b) && !made(h.b) ? [delta(h.x + .5 - cam.C[0]), h.y + .5, delta(h.z + .5 - cam.C[2]), digging ? .7 + .6 * digging.t / digging.n : .55] : null;
    if ((h.e ? h.e.t !== 'ship' : made(h.b))) { const k = digging ? 1 - .5 * digging.t / digging.n : 1; R.put('frame', h.x + .5, h.y - .005 + (1 - k) / 2 * (h.e?.t === 'belt' ? .3 : 1), h.z + .5, 0, 0, 1.01 * k, 0, 0, 1, digging ? .6 : 1, digging ? .3 : 1, .8, true); }
  }
  if (G.tool && G.tool !== 'dig') {
    let x = h.px, y = h.py, z = h.pz;
    const swap = h.e?.t === 'belt' && G.tool !== 'belt' && TURNS.has(G.tool);
    if (h.e && !swap) { if (G.mode === 'drone') { R.put('frame', h.e.t === 'ship' ? L.x + .5 : h.x + .5, h.e.t === 'ship' ? L.y : h.y, h.e.t === 'ship' ? L.z + .5 : h.z + .5, 0, 0, h.e.t === 'ship' ? 3.04 : 1.04, 0, 0, 1, .75, .2, .9, true); return; } if (h.e.t !== 'belt') return; x = h.x; y = h.y + 1; z = h.z; }
    if (swap) { x = h.x; y = h.y; z = h.z; }
    const t = G.tool, bad = !swap && sim.canPlace(t, x, y, z) || !afford(BUILD[t].cost), c = bad ? [1, .25, .2] : [.75, 1, .8], blk = BUILD[t].block;
    const gd = (swap ? h.e.d : G.dir) * HALF; R.put(blk ? 'cube' : t, x + .5, y + (blk ? .5 : 0), z + .5, blk ? 0 : gd, .5, 1, .1, 0, ...c, .62, true);
    if (!blk && TURNS.has(t)) R.put('arrow', x + .5, y + 1.25, z + .5, gd, 0, 1, 0, 0, ...(bad ? [1, .3, .2] : [1, .75, .2]), .95, true);
  } else if (G.mode === 'drone') { if (!h.e && G.tool === 'dig' && !made(h.b)) selGlow = [delta(h.x + .5 - cam.C[0]), h.y + .5, delta(h.z + .5 - cam.C[2]), 1]; else if (h.e && h.e.t !== 'ship' || !h.e && G.tool === 'dig') R.put('frame', h.x + .5, h.y, h.z + .5, 0, 0, 1.03, 0, 0, ...(G.tool === 'dig' ? [1, .35, .25] : [1, 1, 1]), .9, true); }
}
let last = 0, slow = 0, saveT = 15;
function frame(now) {
  if (!window.__manual) requestAnimationFrame(frame);
  const raw = (now - last) / 1000, dt = Math.min(.05, raw || .016); last = now;
  if (!$('menu').hidden) return;
  update(dt); render();
  if (raw < .5 && !document.hidden) { slow = slow * .96 + raw * .04; if (slow > .027 && G.t > 4) { slow = .017; if (SET.q === 'auto') { if (R.scale > .72) R.scale *= .85; else if (R.post) R.post = false; else if (R.shadows) R.shadows = false; else if (R.scale > .5) R.scale *= .85; } } }
  if ((saveT -= dt) < 0) { saveT = 15; save(); }
}
function render() { R.remesh(4); drawThings(); R.draw(frameState()); drawMarks(); }

// ---- Start ---------------------------------------------------------------------------------------
function begin() { G.mode = 'walk'; cine = null; G.m = 0; $('title').hidden = true; buildHotbar(); syncUI(); sound.wake(); lock(true); save(); }
function boot() {
  try { R = new Renderer($('c')); } catch (e) { $('fail').hidden = false; $('fail').textContent = 'This game needs WebGL 2, which this browser has turned off or does not support.'; console.error(e); return; }
  const shapes = Object.keys(ITEMS).map(k => ({ key: k, model: ITEMS[k].shape, h: { chunk: .26, shard: .34, ingot: .12, plate: .08, chip: .08, cell: .24 }[ITEMS[k].shape], tint: rgb(ITEMS[k].color), zoom: ITEMS[k].shape === 'shard' ? .3 : .27 }));
  raid.ar.update(.01, { x: 0, y: 0, z: 0, a: 0, v: 0, pose: 'walk' }); raid.br.update(.01, { x: 0, y: 0, z: 0, a: 0, v: 0, ground: true, floor: () => 0, pose: 'rest', look: [1, 0, 0] }); R.models.alien.bones = raid.ar.m; R.models.beast.bones = raid.br.m;
  ICON = R.icons([...shapes, { key: 'ship', model: 'ship', h: 8, zoom: 6.4 }, { key: 'relic', model: 'relic', h: 2, zoom: 1.35 }, { key: 'bro', model: 'bro', h: 1.96, zoom: .56, face: true }, { key: 'alien', model: 'alien', h: 1.7, zoom: 1.2, face: true }, { key: 'beast', model: 'beast', h: 2.1, zoom: .5, face: true }, { key: 'dig', model: 'tool', h: .1, zoom: .56 }, ...Object.keys(BUILD).map(k => BUILD[k].block ? { key: k === 'rock' ? 'rockB' : k, model: k === 'rock' ? 'boulder' : 'cube', h: k === 'rock' ? .8 : 0, tint: rgb({ lamp: '#ffd98a', panel: '#f1efe8', rock: '#a08fa8' }[k]), zoom: 1.05 } : { key: k, model: k, h: k === 'wind' ? 3.6 : k === 'belt' ? .2 : 1, zoom: k === 'wind' ? 3 : 1.12 })]);
  const s = readSave();
  if (s) { try { loadGame(s); $('go').textContent = `Continue on ${world.name}`; $('fresh').hidden = false; } catch (e) { console.warn(e); newGame(); } } else newGame();
  $('sayFace').src = ICON.bro; try { Object.assign(SET, JSON.parse(localStorage.getItem('overburden-set')) || {}); } catch { /* defaults */ } applySettings();
  G.titleTod = G.tod; cine = { k: 'title', t: 0 };
  setupInput();
  $('go').onclick = begin; $('fresh').onclick = () => { newGame(); begin(); };
  document.querySelectorAll('[data-k]').forEach(k => { k.textContent = keyName(k.dataset.k); }); $('kMove').textContent = ['up', 'left', 'down', 'right'].map(keyName).join('');
  $('keys').hidden = touch; $('taps').hidden = !touch;
  $('go').disabled = false; syncUI();
  $('c').addEventListener('webglcontextlost', e => { e.preventDefault(); save(); }); $('c').addEventListener('webglcontextrestored', () => location.reload());
  Object.assign(window, { __g: { G, P, D, R, get sim() { return sim; }, get world() { return world; }, update, render, begin, toggleDrone, tryPlace, doScan, openPanel, launch, choose, give, need, pick, screenRay, project, get cine() { return cine; }, set hover(h) { hover = h; }, syncUI, takeRelic, paintStart, paintMove, setPaint(v) { paint = v; }, bro, night: raid, broEnt, SET, applySettings, get puffs() { return puffs; } } });
  requestAnimationFrame(t => { last = t; frame(t); });
}
boot();
