// What happens after dark. Something walks in out of the hills, gums up your machines and helps itself to
// your pack. Your digger only tickles it. Yell at your brother until he goes on duty.
import { wrap, delta } from './world.js';
import { AlienRig, beastRig } from './monsters.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), pick = l => l[(Math.random() * l.length) | 0], sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const YELLS = 5, BIG = 2.15, MON = 2.1;
const SAY = {
  spook: ['Sam. Sam. SAM. There\'s a THING.', 'Sam? That hill has eyes.', 'SAM! It\'s a big one! It\'s got legs AND legs!'],
  hide: ['I\'m not scared. I\'m hiding on purpose.', 'It can\'t see me if I can\'t see it.', 'You go talk to it. I\'ll guard this spot.', 'Is it a friend? It doesn\'t look like a friend.', 'Tell it we\'re closed!'],
  yell: [['WHAT?! I\'m BUSY being SCARED!', 'Don\'t yell, it\'ll HEAR us!'], ['I can\'t! I\'m EIGHT!', 'You do it! You\'re the big one!'], ['Okay. Okay. Stop yelling. I\'m thinking.', 'Wait. My hands feel weird.'], ['...Sam. Stand back.', '...I know what I have to do.']],
  duty: ['Duty Mode.', 'Tater. Reporting for duty.'],
  go: ['Step away from my brother.', 'This is a restricted planet.', 'You picked the wrong hill.'],
  fight: ['That was a verbal warning.', 'I have asked nicely. Once.', 'You will respect the rocket.', 'This one is for the smelter.', 'Bedtime. Yours.'],
  win: ['Sector secure.', 'Threat removed. Carry on, Sam.', 'It will not be back tonight.'],
  after: ['...What happened? Why are my arms tired?', 'Did we win? Did I miss it? Was there snacks?', 'Why\'s everybody looking at me? Hi Sam!', 'I had the best dream. I was so TALL.'],
};

export class Night {
  // api: see main.js.
  constructor(api) { this.api = api; this.ar = new AlienRig(); this.br = beastRig(); this.reset(); }
  reset() { this.al = null; this.duty = null; this.meter = 0; this.done = false; this.star = null; this.wins = this.wins || 0; }
  get active() { return !!this.al; }
  get beast() { return !!this.duty && this.duty.k !== 'rise'; }

  update(dt) {
    const { bro, P, G } = this.api, w = this.api.world(), tod = G.tod;
    if (tod < .6) { if (this.done && !this.al) this.done = false; }
    if (!this.al && !this.done && !this.duty && tod > .7 && tod < .9 && bro.on && this.api.enabled()) this.arrive(w);
    if (this.star && (this.star.t += dt) > 1.6) this.star = null;
    if (this.al) this.alien(dt, w);
    if (this.duty) this.onDuty(dt, w); else this.meter = Math.max(0, this.meter - dt * .12);
  }

  // ---- The alien ----
  arrive(w) {
    const { P, bro } = this.api; let best = null, bs = 1e9; for (let i = 0; i < 16; i++) { const a = Math.random() * 6.283, r = 27 + Math.random() * 7, x = wrap(P.x + Math.cos(a) * r), z = wrap(P.z + Math.sin(a) * r), y = w.surface(Math.floor(x), Math.floor(z)), s = Math.abs(y - P.y) + (y < w.sea + 2 ? 20 : 0); if (s < bs) { bs = s; best = [x, y, z]; } }
    this.done = true; this.meter = 0; this.lv = this.wins; this.al = { x: best[0], y: best[1], z: best[2], a: 0, v: 0, k: 'come', t: 0, hp: 100, cool: 3, ate: 0, spin: 0, s: 0, age: 0, target: null }; this.ar.reset();
    bro.drop(); if (bro.loan) bro.giveBack(true); bro.asking = null; bro.quiet = 0; bro.clear = 0; bro.mode = 'hide'; this.hideT = 5; this.api.toast('Something is coming out of the dark'); this.api.sound.growl(); bro.say(pick(SAY.spook)); this.api.ui();
  }
  leave(msg) { const a = this.al; if (!a) return; a.k = 'leave'; a.t = 0; if (msg) this.api.toast(msg); }
  gone() { const { bro } = this.api; this.al = null; if (!this.duty && bro.mode === 'hide') { bro.mode = 'follow'; bro.zoomT = 6; } this.meter = 0; this.api.ui(); }

  alien(dt, w) {
    const a = this.al, { P, G, bro } = this.api, dx = delta(P.x - a.x), dz = delta(P.z - a.z), d = Math.hypot(dx, dz) || .01; a.t += dt; a.age += dt; a.cool -= dt; a.s = Math.min(1, a.s + dt * 1.2); let pose = 'walk', want = null, sp = 0;
    if (bro.mode === 'hide' && !this.duty && bro.on) { if ((this.hideT -= dt) <= 0 && bro.textT <= 0) { this.hideT = 7 + Math.random() * 5; bro.say(pick(SAY.hide)); } }
    if (!bro.on && !this.duty) this.leave();
    if (a.k === 'flung') { // up, up and away
      a.vy -= 7 * dt; a.x = wrap(a.x + a.vx * dt); a.z = wrap(a.z + a.vz * dt); a.y += a.vy * dt; a.spin += dt * 11; a.s = Math.max(.02, 1 - a.t / 2.1); pose = 'flung'; if (Math.random() < .6) this.api.puff(a.x, a.y + 1, a.z, .5, 1, .6, [.9, .85, 1]);
      if (a.t > 2.1) { this.star = { x: a.x, y: a.y, z: a.z, t: 0 }; this.api.sound.ding(); this.gone(); return; }
    } else if (a.k === 'leave') { pose = 'walk'; a.sink = (a.sink || 0) + dt * 1.1; if (Math.random() < .5) this.api.puff(a.x + (Math.random() - .5) * 2, a.y + .2, a.z + (Math.random() - .5) * 2, .5, 1.1, .5, [.55, .45, .5]); if (a.sink > 3.6) { this.gone(); return; } }
    else if (this.beast) { want = [this.duty.x, this.duty.z]; pose = a.k === 'hurt' && a.t < .34 ? 'hurt' : a.k === 'swat' && a.t < .4 ? 'swat' : a.k === 'roar' ? 'roar' : 'walk'; }
    else if (this.duty) { want = [bro.x, bro.z]; pose = 'roar'; }
    else {
      if (G.tod < .6 || a.age > 150) { this.leave('It got bored and dug itself a way home'); return; }
      // Nearest working machine, then the next, then whatever is in your pockets.
      if (a.k === 'come' && (!a.target || a.target.gum > 0 || !this.api.has(a.target))) { a.target = null; let bd = 46; if (a.ate < 4) for (const e of this.api.machines()) { if (e.gum > 0) continue; const q = Math.hypot(delta(e.x + .5 - a.x), delta(e.z + .5 - a.z)); if (q < bd) { bd = q; a.target = e; } } }
      if (a.k === 'zapped') { pose = 'hurt'; if (a.t > .35) { a.k = 'come'; a.t = 0; } want = [P.x, P.z]; }
      else if (a.k === 'swat') { pose = 'swat'; want = [P.x, P.z]; if (a.t > .22 && !a.hit) { a.hit = true; if (d < 3.4) { this.api.shove(dx / d * 7.5, dz / d * 7.5); this.api.rob(); } } if (a.t > .7) { a.k = 'come'; a.t = 0; } }
      else if (a.k === 'chew') { const e = a.target; pose = 'chew'; want = [e.x + .5, e.z + .5]; if (Math.random() < dt * 9) this.api.spark(e.x + .5, e.y + 1, e.z + .5, [.35, .9, .6], 1.4, .09); if (Math.random() < dt * 4) this.api.sound.chomp(d); if (!this.api.has(e)) { a.k = 'come'; a.target = null; } else if (a.t > 4) { e.gum = 60; a.ate++; a.k = 'come'; a.t = 0; a.target = null; this.api.goo(e); } }
      else { const t = a.target ? [a.target.x + .5, a.target.z + .5] : [P.x, P.z], q = Math.hypot(delta(t[0] - a.x), delta(t[1] - a.z)); want = t; sp = 3.1; if (a.target && q < 2.1) { a.k = 'chew'; a.t = 0; } if (!a.target && q < 2.4) sp = 0; }
      if ((a.k === 'come' || a.k === 'chew') && d < 2.7 && a.cool <= 0 && Math.abs(P.y - a.y) < 3) { a.k = 'swat'; a.t = 0; a.hit = false; a.cool = 5; this.api.sound.growl(.6); }
    }
    if (want) { const X = delta(want[0] - a.x), Z = delta(want[1] - a.z), q = Math.hypot(X, Z) || .01; let t = Math.atan2(Z, X) - a.a; t -= Math.PI * 2 * Math.round(t / (Math.PI * 2)); a.a += t * (1 - Math.exp(-dt * 5)); a.v += (sp - a.v) * (1 - Math.exp(-dt * 6)); const m = a.v * dt; a.x = wrap(a.x + X / q * m); a.z = wrap(a.z + Z / q * m); } else a.v *= 1 - Math.min(1, dt * 6);
    if (a.push) { a.x = wrap(a.x + a.push[0] * dt); a.z = wrap(a.z + a.push[1] * dt); a.push = a.push.map(v => v * Math.exp(-dt * 6)); }
    if (a.k !== 'flung') { const h = w.drawn(a.x, a.y + .2, a.z, 2.6, 5) ?? w.surface(Math.floor(a.x), Math.floor(a.z)), y = Math.max(h, w.sea + .1); a.y += clamp(y - a.y, -dt * 9, dt * 9); }
    const s = this.size(); this.ar.update(dt, { x: a.x / s, y: a.y / s, z: a.z / s, a: a.a, v: a.v / s, pose, floor: a.k === 'flung' ? null : (x, y, z) => { const h = w.drawn(x * s, y * s, z * s, 2.4, 3); return h === null ? null : h / s; } });
  }
  size() { return MON * (.96 + Math.min(6, this.lv || 0) * .03) * (this.al ? Math.max(.02, this.al.s) : 1); }
  // Your digger. It notices, that is about all.
  zap(dt, eye, f) {
    const a = this.al; if (!a || a.k === 'flung' || a.k === 'leave' || a.s < .6) return false; const o = [delta(a.x - eye[0]), a.y + 1.6 - eye[1], delta(a.z - eye[2])], t = o[0] * f[0] + o[1] * f[1] + o[2] * f[2]; if (t < 0 || t > 9.5) return false; if (Math.hypot(...o.map((v, i) => v - f[i] * t)) > 1.35) return false;
    this.zapT = (this.zapT || 0) - dt; if (this.zapT < 0) { this.zapT = .11; const h = f.map((v, i) => eye[i] + v * (t - 1)); this.api.spark(...h, [.6, 1, .9], 2.4, .1); this.api.sound.dig(); a.hp -= this.beast ? .8 : 0; if (!this.duty && a.k !== 'swat' && Math.random() < .12) { a.k = 'zapped'; a.t = 0; } if (!a.told) { a.told = true; this.api.toast(`Your digger only tickles it. Yell at ${this.api.bro.name}!`, true); } } return true;
  }

  // ---- Duty Mode ----
  // Every yell counts, and so does any other order. Returns true if this one was for the alien.
  yell(n = 1) {
    const { bro } = this.api; if (!this.al || this.duty || this.al.k === 'leave' || !bro.on) return false; const was = this.meter; this.meter = Math.min(YELLS, this.meter + n);
    if (this.meter >= YELLS - .35) { this.rise(); return true; } const i = clamp(Math.floor(this.meter) - 1, 0, 3); if (Math.floor(was) !== Math.floor(this.meter) || bro.textT <= 0) bro.say(pick(SAY.yell[i])); this.hideT = 6; this.api.ui(); return true;
  }
  rise() { const { bro } = this.api; bro.mode = 'duty'; bro.fly = 0; bro.vx = bro.vz = 0; this.meter = YELLS; this.duty = { k: 'rise', t: 0, x: bro.x, y: bro.y, z: bro.z, a: bro.a, v: 0, s: .4, hits: 0 }; bro.say(SAY.duty[Math.random() * 2 | 0], 3); this.api.sound.powerUp(); this.api.ui(); }
  onDuty(dt, w) {
    const u = this.duty, a = this.al, { bro, P } = this.api; u.t += dt; let pose = 'guard', sp = 0, snap = 11; const to = a ? [delta(a.x - u.x), delta(a.z - u.z)] : [delta(P.x - u.x), delta(P.z - u.z)], q = Math.hypot(...to) || .01;
    let t = Math.atan2(to[1], to[0]) - u.a; t -= Math.PI * 2 * Math.round(t / (Math.PI * 2)); u.a += t * (1 - Math.exp(-dt * 8));
    if (u.k === 'rise') { // eyes shut, standing very straight, lights going round him
      bro.a = u.a;
      if (u.t > 1.7) { u.k = 'charge'; u.t = 0; u.y = bro.y + bro.lift; this.br.reset(); this.api.sound.roar(); this.api.shake(1); for (let i = 0; i < 26; i++) { const g = i / 26 * 6.283; this.api.puff(u.x + Math.cos(g) * .5, u.y + .3, u.z + Math.sin(g) * .5, .5, 1.1, .7, [1, .93, .8], Math.cos(g) * 5, .8, Math.sin(g) * 5); } this.api.burst(u.x, u.y + 1.4, u.z, [1, .7, .25], 40); bro.say(pick(SAY.go), 3); }
      else return;
    }
    u.s = Math.min(1, u.s + dt * 2.4);
    if (u.k === 'charge') { pose = u.t < .9 ? 'roar' : 'rest'; if (u.t > .9) sp = clamp(q * 2.2, 5, 11); if (!a || a.k === 'leave' && a.sink > 1) u.k = 'cheer', u.t = 0; else if (q < 3.2 && u.t > .9) { u.k = 'fight'; u.t = 0; u.beat = 0; a.k = 'roar'; a.t = 0; } }
    else if (u.k === 'fight' && a) { // rounds of left, right, take one, slam
      snap = 24; const beats = ['punchR', 'punchL', 'punchR', 'take', 'up', 'slam'], L = [.36, .36, .36, .75, .5, .55], b = beats[u.beat % 6]; pose = b === 'take' ? 'guard' : b; sp = q > 2.75 ? 6 : 0; const strike = (dmg, big) => { a.hp -= dmg / (1 + (this.lv || 0) * .12); a.k = 'hurt'; a.t = 0; a.push = [to[0] / q * (big ? 7 : 2.6), to[1] / q * (big ? 7 : 2.6)]; const X = u.x + to[0] * .62, Z = u.z + to[1] * .62, Y = a.y + 1.7; this.api.burst(X, Y, Z, big ? [1, .8, .3] : [1, .95, .7], big ? 26 : 10); this.api.sound.hit(big); this.api.shake(big ? .7 : .25); if (big) for (let i = 0; i < 14; i++) { const g = i / 14 * 6.283; this.api.puff(X, a.y + .2, Z, .4, .9, .6, [.8, .72, .66], Math.cos(g) * 4, .6, Math.sin(g) * 4); } };
      if (!u.done && u.t > (b === 'slam' ? .13 : .12)) { u.done = true; if (b.startsWith('punch')) strike(6.5); else if (b === 'slam') { strike(17, true); if (Math.random() < .6 && bro.textT <= 0) bro.say(pick(SAY.fight), 2.6); } else if (b === 'take') { a.k = 'swat'; a.t = 0; this.api.sound.growl(.5); u.push = [-to[0] / q * 3.4, -to[1] / q * 3.4]; } }
      if (u.t > L[u.beat % 6]) { u.t = 0; u.done = false; if (a.hp <= 0 && b === 'slam') { u.k = 'finish'; } else u.beat++; }
    } else if (u.k === 'finish') { // winds up, then sends it into orbit
      snap = 22; pose = u.t < .55 ? 'slam' : u.t < .95 ? 'up' : 'roar'; if (u.t > .62 && a && a.k !== 'flung') { a.k = 'flung'; a.t = 0; a.vx = to[0] / q * 11; a.vz = to[1] / q * 11; a.vy = 27; a.push = null; this.api.sound.hit(true); this.api.sound.whoosh(); this.api.shake(1); this.api.burst(a.x, a.y + 1.5, a.z, [1, .85, .4], 50); this.wins++; this.api.loot(a, this.wins); }
      if (u.t > 1.6) { u.k = 'cheer'; u.t = 0; bro.say(pick(SAY.win), 3.2); this.api.sound.roar(.6); }
    } else { pose = u.t < 1.6 ? 'roar' : 'salute'; if (u.t > 4) { this.stand(); return; } }
    u.v += (sp - u.v) * (1 - Math.exp(-dt * 9)); const m = u.v * dt; u.x = wrap(u.x + to[0] / q * m); u.z = wrap(u.z + to[1] / q * m); if (u.push) { u.x = wrap(u.x + u.push[0] * dt); u.z = wrap(u.z + u.push[1] * dt); u.push = u.push.map(v => v * Math.exp(-dt * 7)); }
    const h = w.drawn(u.x, u.y + .3, u.z, 2.6, 4) ?? w.surface(Math.floor(u.x), Math.floor(u.z)); u.y += clamp(Math.max(h, w.sea) - u.y, -dt * 12, dt * 12);
    const s = this.big(); this.br.update(dt, { x: u.x / s, y: u.y / s, z: u.z / s, a: u.a, v: u.v / s, ground: true, floor: (x, y, z) => { const g = w.drawn(x * s, y * s, z * s, 2, 3); return g === null ? null : g / s; }, pose, snap, look: [to[0], a ? .5 : 0, to[1]], talk: bro.talkT > 0 });
    if (u.v > 2 && (u.pat = (u.pat || 0) + u.v * dt) > 2.2) { u.pat = 0; this.api.sound.stomp(Math.hypot(delta(P.x - u.x), delta(P.z - u.z))); this.api.shake(.08); }
    bro.x = u.x; bro.y = u.y; bro.z = u.z; bro.lift = 0; bro.a = u.a; // so his voice and the compass follow him
  }
  big() { const s = this.duty.s; return BIG * (s < 1 ? .35 + .65 * s + Math.sin(s * Math.PI) * .22 : 1); }
  stand() { // back to normal, and none the wiser
    const { bro } = this.api, u = this.duty, w = this.api.world(); this.duty = null; this.meter = 0; for (let i = 0; i < 18; i++) { const g = i / 18 * 6.283; this.api.puff(u.x, u.y + 1, u.z, .6, 1, .6, [1, .95, .85], Math.cos(g) * 2.6, .7, Math.sin(g) * 2.6); } this.api.sound.pop();
    const y = Math.ceil(u.y - .5); bro.x = u.x; bro.z = u.z; bro.y = y; for (let i = 0; i < 6 && bro.blocked(bro.x, bro.y, bro.z); i++) bro.y++; bro.vy = 0; bro.px = bro.x; bro.pz = bro.z; bro.mode = 'follow'; bro.rig.reset(); bro.zoomT = 5; bro.qT = 12; bro.bT = Math.max(bro.bT, 30); bro.say(pick(SAY.after), 4.5); this.api.ui();
  }
}
