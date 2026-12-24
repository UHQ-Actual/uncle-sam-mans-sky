// The little brother. He is eight. He follows you everywhere, stands too close, runs into you,
// asks questions, and wants to borrow whatever you are holding.
import { W, B, wrap, delta, idx, flora, ground, made, ORE_ITEM } from './world.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const pick = l => l[(Math.random() * l.length) | 0];

const GRASS = { moss: 'green', ochre: 'orange', frost: 'white', crimson: 'red', lilac: 'purple', basalt: 'gray' };

// {grass} and {planet} are filled in. Each list is shuffled so he gets through all of it before repeating.
const LINES = {
  hello: ['Are we there yet?', 'Is this space? This looks like outside.', 'I call the rocket. You can have the ground.'],
  ask: [
    'Why is the grass {grass}?', 'If we dig all the way down, do we fall out?', 'Do rocks know they\'re rocks?', 'What if the ground is just a really big turtle?',
    'How many is a million? Is it more than eleven?', 'Is Uncle Sam our real uncle?', 'Why is the rocket wearing a hat? Is it cold?', 'Who would win, a drill or a shark?',
    'If I eat iron do I get stronger? What if I already did?', 'Is it Tuesday on this planet?', 'What\'s a circuit? Is it like a circus?', 'Do belts get tired?',
    'What\'s under the ground? What\'s under THAT?', 'How come you get to be the boss?', 'Are you mad? You look mad. Are you mad?', 'What happens if I lick a crystal? Asking for later.',
    'What if gravity runs out?', 'Can worms have birthdays?', 'Do you think the sky is heavy?', 'If I yell, does space hear it?', 'What\'s that? What\'s that? What\'s THAT?',
    'Did we lock the front door?', 'Can I have a snack? Can I have two snacks?', 'Why are you walking like that?', 'Is {planet} a made up name? It sounds made up.', 'When do we get to the good planet?',
    'If you\'re in space, are you still in trouble at home?', 'Can we get a dog? Can the dog have a rocket?', 'How do you spell your name? How do you spell mine?', 'What does copper taste like? I know. Do you know?',
    'Would you rather be a rock or a different rock?', 'Why can\'t we just buy a hull plate?', 'Is the big planet looking at us?', 'Do aliens have bedtimes?', 'What if this is all somebody\'s yard?',
  ],
  tell: ['I counted all the stars. There\'s nine.', 'Smell my glove.', 'Guess what. Chicken butt.', 'When I\'m nine I\'m gonna be taller than you.', 'My foot is asleep. It\'s having a dream.', 'I can hold my breath for a hundred minutes.', 'I named that rock Greg.', 'I gotta pee. Never mind.', 'I\'m not touching you. I\'m not touching you.', 'I\'m being so good right now. Did you notice?'],
  dig: ['What are you digging?', 'Is it deep yet? How about now?', 'You missed a spot.', 'Are you looking for treasure? Is it mine if I saw it first?', 'Can I sit in the hole?'],
  build: ['What does that one do? What does it do now?', 'Can I push the button? Which one\'s the button?', 'I would\'ve put it over there.', 'Does it have a name? Can it be Kevin?'],
  smelter: ['Can we cook hot dogs in that?', 'Is that where lava comes from?'],
  slow: ['Why is everything slow? Is it nap time?', 'I didn\'t unplug anything.'],
  drone: ['Why are you just standing there?', 'Hello? Are you broken?', 'I can see you up there! Can you see me? What am I doing now?'],
  night: ['Who turned it off?', 'I\'m not scared. Are you scared? I\'m not scared.', 'What is the dark made of?'],
  hopper: ['Can we keep him? His name is Gary.', 'That one looked at me!', 'Do you think they have a little brother?'],
  belt: ['Wheeeee!', 'I\'m a hull plate! Ship me!'],
  low: ['I\'m so light! Did I shrink?', 'Watch me jump. Watch. Watch. Are you watching?'],
  relic: ['Ooh! What is it? Can I have it? Is it mine?', 'You touched it! You\'re not supposed to touch old stuff!'],
  bump: ['Oops.', 'Hey! You were in my way.', 'Why\'d you stop?', 'I was walking there.', 'Your back is hard.', 'Bonk.', 'Sorry. Not sorry. Okay, sorry.', 'I tripped. On you.'],
  stand: ['HEY. I was standing there.', 'You built it on my foot!'],
  fly: ['Wait up!', 'You forgot me!', 'Slow DOWN!'],
  why: ['But why?', 'Why though?', 'Because why?', 'That\'s not a real answer.', 'How come?', 'Says who?'],
  munch: ['Mmmf. Fanks.', 'Itsh crunshy.', 'Is thish a vegetable?'],
  quietDone: ['Okay I finished my snack. What did I miss?', 'I\'m hungry again. Also I have a question.'],
  wait: ['Fine. But I\'m counting to a hundred.', 'How long? Is it a long time or a grown up long time?'],
  bored: ['I got bored. What are we doing?', 'Ninety eight, ninety nine, I\'m back.'],
  no: ['Pleeease?', 'I\'ll be super careful.', 'You NEVER let me.', 'Just for one second. One hundred seconds.', 'I\'m telling Uncle Sam.'],
  sulk: ['Fine. I didn\'t want it anyway.', 'You\'re not even good at it.', 'I\'m gonna tell on you when we get home.'],
  steal: ['You didn\'t say no, so that\'s yes.', 'I\'ll just take it then. Thanks!'],
  early: ['I wasn\'t DONE.', 'Aw. I was just getting good at it.', 'You always do this.'],
};
export const TOOLS = {
  digger:  { name: 'digger', ask: ['Can I borrow your digger?', 'Let me dig! Let me dig! I wanna dig!', 'Can I use the digger? I\'ll dig you a really good hole.'], take: ['Yesss! Stand back. No, further.', 'I\'m gonna dig to the other side.'], back: ['Here. It\'s sticky now.', 'It was like that when I got it.', 'I dug you some stuff. You\'re welcome.'] },
  scanner: { name: 'scanner', ask: ['Can I do the beepy thing?', 'Can I borrow your scanner? I like the boop.'], take: ['Boop!', 'I\'m gonna scan EVERYTHING.'], back: ['I booped it too much. It\'s warm.', 'It says you\'re made of meat.'] },
  jetpack: { name: 'jetpack', ask: ['Can I wear your jetpack? Just a little?', 'I wanna fly. Can I fly? It\'s my turn to fly.'], take: ['I\'M A BIRD!', 'Look how high I am! LOOK!'], back: ['I used it all. Was I not supposed to?', 'Space tastes like pennies.'] },
  drone:   { name: 'drone', ask: ['Can I drive the drone? I\'m a really good driver.', 'Is it my turn with the drone yet?'], take: ['Vroom!', 'I crashed it. Just kidding. Maybe.'], back: ['A bird tried to fight it. The bird won.', 'I put stickers on it. Under it. Don\'t look.'] },
};

export class Brother {
  // api: what he is allowed to touch in the game. See main.js.
  constructor(api) { this.api = api; this.name = 'Tater'; this.on = true; this.bags = {}; this.reset(); }

  reset(x = 0, y = 0, z = 0) {
    Object.assign(this, { x, y, z, vx: 0, vy: 0, vz: 0, a: 0, lift: 0, ground: true, walk: 0, mode: 'follow', loan: null, loanT: 0, text: '', textT: 0, asking: null, askT: 0, pleas: 0, qT: 4, bT: 38, bumpT: 14, bumpCool: 5, quiet: 0, waitT: 0, sulkT: 0, stuck: 0, side: 2.2, sideT: 0, jobT: 0, seen: {}, goal: null, first: true, poseT: 0 });
  }
  lent(t) { return this.on && this.loan === t; }

  line(k) {
    let b = this.bags[k]; if (!b || !b.length) b = this.bags[k] = LINES[k].map(v => [Math.random(), v]).sort((p, q) => p[0] - q[0]).map(v => v[1]);
    const w = this.api.world(); return b.pop().replace('{grass}', GRASS[w.pal.key] || 'like that').replace('{planet}', w.name.split(' ')[0]);
  }
  say(t, hold) { this.text = t; this.textT = hold || clamp(1.7 + t.length * .055, 2.2, 5.5); this.talkT = Math.min(2.4, t.length * .055); this.api.voice(t); }
  // Something happened nearby. He has thoughts about it, sometimes.
  notice(k, chance = .35, gap = 40) {
    if (!this.on || this.quiet > 0 || this.asking || this.textT > 0 || this.mode === 'wait') return;
    const now = this.api.time(); if (now - (this.seen[k] ?? -99) < gap || Math.random() > chance) return; this.seen[k] = now; this.say(this.line(k)); this.qT = Math.max(this.qT, 7);
  }

  // ---- Borrowing ----
  beg(t) { this.asking = t; this.askT = 11; this.pleas = 0; this.mode = 'follow'; this.say(pick(TOOLS[t].ask), 11); this.api.ui(); }
  answer(yes) {
    const t = this.asking; if (!t) return;
    if (yes) return this.lend(t);
    if (++this.pleas < 1 + Math.random() * 2.4) { this.askT = 9; this.say(this.line('no'), 9); return; }
    this.asking = null; this.bT = 34 + Math.random() * 30; this.mode = 'sulk'; this.sulkT = 7; this.say(this.line('sulk')); this.api.ui();
  }
  lend(t) {
    this.asking = null; this.loan = t; this.loanT = 19 + Math.random() * 8; this.mode = 'play'; this.jobT = 1.2; this.jobs = 0; this.goal = null; this.found = {}; this.say(pick(TOOLS[t].take)); this.api.lent(t); this.api.ui();
  }
  giveBack(early) {
    const t = this.loan; if (!t) return; this.loan = null; this.mode = 'follow'; this.bT = 42 + Math.random() * 40; this.say(early ? this.line('early') : pick(TOOLS[t].back));
    this.api.returned(t, this.found, early); this.api.ui();
  }
  snack() { this.quiet = 75; this.asking = null; this.munch = 6; this.say(this.line('munch')); this.api.ui(); }
  hold() { this.mode = 'wait'; this.waitT = 55 + Math.random() * 30; this.asking = null; this.say(this.line('wait')); this.api.ui(); }
  come() { this.mode = 'follow'; this.say('Finally!'); }
  why() { this.say(this.line('why')); }

  // ---- Moving ----
  blocked(x, y, z) { const r = .21; for (const a of [-r, r]) for (const c of [-r, r]) for (const h of [.02, .6, 1.12]) if (this.api.solid(x + a, y + h, z + c)) return true; return false; }

  update(dt) {
    if (!this.on) return;
    const { P } = this.api, w = this.api.world(), busy = this.api.busy(), dx = delta(P.x - this.x), dz = delta(P.z - this.z), dy = P.y - this.y, d = Math.hypot(dx, dz) || .01;
    this.textT -= dt; this.talkT -= dt; this.poseT -= dt; if (this.textT <= 0 && !this.asking) this.text = '';
    if (this.munch > 0) this.munch -= dt;
    if (this.quiet > 0 && (this.quiet -= dt) <= 0) this.say(this.line('quietDone'));
    if (this.mode === 'wait' && (this.waitT -= dt) <= 0) { this.mode = 'follow'; this.say(this.line('bored')); }
    if (this.mode === 'sulk' && (this.sulkT -= dt) <= 0) this.mode = 'follow';
    if (this.asking && (this.askT -= dt) <= 0) { // silence counts as whatever he wants it to
      if (Math.random() < .45) { const t = this.asking; this.lend(t); this.say(this.line('steal')); } else { this.asking = null; this.bT = 25 + Math.random() * 20; this.text = ''; this.api.ui(); }
    }
    if (this.mode === 'follow' && this.quiet <= 0 && !this.asking && !this.api.paused()) {
      if ((this.qT -= dt) <= 0 && this.textT <= 0) { this.qT = 9 + Math.random() * 10; const k = this.first ? 'hello' : w.gravity < .6 && Math.random() < .15 ? 'low' : busy && Math.random() < .4 ? 'drone' : Math.random() < .78 ? 'ask' : 'tell'; this.first = false; this.say(this.line(k)); }
      if ((this.bT -= dt) <= 0 && this.textT <= 0) { this.bT = 50; const t = Object.keys(TOOLS).filter(t => this.api.canLend(t)); if (t.length) this.beg(pick(t)); }
    }

    // Where does he want to be? Much too close, mostly.
    let tx = 0, tz = 0, sp = 0; this.bumpCool -= dt;
    if (this.mode === 'play') this.play(dt, w, P);
    const L = w.landing, g = this.mode === 'wait' ? { x: L.x + 3.2, z: L.z + 1.5 } : this.mode === 'play' ? this.goal : null;
    if (g) { tx = delta(g.x - this.x); tz = delta(g.z - this.z); const q = Math.hypot(tx, tz); sp = q > .35 ? Math.min(4.6, q * 4) : 0; }
    else if (this.mode === 'sulk') { const far = d < 3.2; tx = far ? -dx : 0; tz = far ? -dz : 0; sp = far ? 2.2 : 0; }
    else if (this.mode === 'follow') {
      if ((this.sideT -= dt) <= 0) { this.sideT = 2.5 + Math.random() * 4; this.side += (Math.random() - .5) * 3; }
      if (!busy && this.quiet <= 0 && (this.bumpT -= dt) <= 0) { this.charge = 1.5; this.bumpT = 11 + Math.random() * 14; }
      this.charge = Math.max(0, (this.charge || 0) - dt);
      const r = this.charge > 0 ? 0 : busy ? 1.9 : .74, lead = this.charge > 0 ? 0 : .0; tx = dx + Math.cos(this.side + (busy ? this.api.time() * 1.1 : 0)) * r + P.vx * lead; tz = dz + Math.sin(this.side + (busy ? this.api.time() * 1.1 : 0)) * r;
      const q = Math.hypot(tx, tz); sp = this.charge > 0 ? 6.8 : q > 5 ? 8.6 : q > .3 ? clamp(q * 4.5, 1.4, 6.2) : 0;
    }
    const q = Math.hypot(tx, tz) || 1, k = Math.min(1, dt * (this.ground ? 6.5 : 2)); this.vx += (tx / q * sp - this.vx) * k; this.vz += (tz / q * sp - this.vz) * k;

    if (this.fly > 0) this.flying(dt, dx, dy, dz, d); else this.step(dt, w, d);
    if (this.mode === 'follow') { this.stuck = d > 3.5 && Math.hypot(this.x - (this.px ?? this.x), this.z - (this.pz ?? this.z)) < dt * 1.1 ? this.stuck + dt : Math.max(0, this.stuck - dt); if (this.stuck > 1.4 || d > 13 || (d < 4 && Math.abs(dy) > 5 && this.ground)) { this.stuck = 0; this.fly = 6; this.notice('fly', .7, 28); } }
    this.px = this.x; this.pz = this.z;
    this.contact(dt, P, busy);

    const v = Math.hypot(this.vx, this.vz), want = v > .7 && this.mode !== 'sulk' ? Math.atan2(this.vz, this.vx) : this.mode === 'sulk' && v < .7 ? Math.atan2(-dz, -dx) : Math.atan2(dz, dx); let t = want - this.a; t -= Math.PI * 2 * Math.round(t / (Math.PI * 2)); this.a += t * Math.min(1, dt * 11);
    this.walk += ((this.ground ? Math.min(1, v / 3.5) : .3) - this.walk) * Math.min(1, dt * 10);
    if (this.ground && v > 1 && d < 9 && (this.pat = (this.pat || 0) + v * dt) > 1.25) { this.pat = 0; this.api.patter(d); }
  }

  step(dt, w, d) {
    const X = Math.floor(this.x), Z = Math.floor(this.z), wet = w.get(X, Math.floor(this.y + .4), Z) === B.LIQ, on = this.api.at(X, Math.floor(this.y + .05), Z); let bx = 0, bz = 0;
    if (on && on.t === 'belt' && this.ground) { [bx, bz] = this.api.belt(on); this.notice('belt', .02, 45); }
    this.vy = wet ? Math.min(this.vy + 9 * dt, 1.4) : this.vy - 21 * w.gravity * dt;
    for (const [ax, m] of [[0, (this.vx + bx) * dt], [1, (this.vz + bz) * dt]]) {
      const nx = this.x + (ax ? 0 : m), nz = this.z + (ax ? m : 0);
      if (!this.blocked(nx, this.y, nz)) { this.x = nx; this.z = nz; }
      else if ((this.ground || wet) && !this.blocked(nx, this.y + 1.02, nz)) { this.y = Math.floor(this.y + 1.02); this.lift -= 1; this.x = nx; this.z = nz; }
      else if (this.ground && d > 2 && Math.random() < dt * 4) this.vy = 7.6;
    }
    if (this.ground && this.vy <= 0 && !this.blocked(this.x, this.y - .06, this.z) && this.blocked(this.x, this.y - 1.06, this.z)) { this.y -= 1; this.lift += 1; }
    let m = this.vy * dt; this.ground = false;
    while (m) { const s = clamp(m, -.4, .4); m -= s; if (!this.blocked(this.x, this.y + s, this.z)) { this.y += s; continue; } if (s < 0) { this.y = Math.floor(this.y + 1e-4 + (this.y % 1 > .98 ? .02 : 0)); this.ground = true; } this.vy = 0; break; }
    if (this.y < 1) this.y = w.surface(X, Z);
    this.x = wrap(this.x); this.z = wrap(this.z);
    const l = this.ground && !(on && on.t === 'belt') ? w.lift(this.x, Math.round(this.y), this.z) : 0; this.lift += (l - this.lift) * Math.min(1, dt * (this.ground ? 14 : 5));
  }
  // His own little jetpack, for when legs are not enough.
  flying(dt, dx, dy, dz, d) {
    this.fly -= dt; const up = d > 2.2 ? 3.2 : -.2, v = clamp(d * 2.2, 3, 17); this.vx = dx / d * v; this.vz = dz / d * v; this.x = wrap(this.x + this.vx * dt); this.z = wrap(this.z + this.vz * dt); this.y += clamp((dy + up) * 3, -9, 13) * dt; this.vy = 0; this.ground = false; this.lift *= .9; this.api.jet(this.x - Math.cos(this.a) * .22, this.y + .3, this.z - Math.sin(this.a) * .22);
    if (d < 1.5 && dy + up > -.6 && !this.blocked(this.x, this.y, this.z)) this.fly = 0;
    if (this.fly <= 0) { this.fly = 0; if (this.blocked(this.x, this.y, this.z)) { const { P } = this.api; this.x = P.x; this.z = P.z; this.y = P.y + .02; } }
  }
  // Walking into you, and being walked into.
  contact(dt, P, busy) {
    const dx = delta(P.x - this.x), dz = delta(P.z - this.z), d = Math.hypot(dx, dz) || .01, gap = .56 - d; if (gap <= 0 || Math.abs(P.y - this.y) > 1.4 || this.fly > 0) return;
    const nx = dx / d, nz = dz / d, hit = (this.vx - P.vx) * nx + (this.vz - P.vz) * nz;
    if (!this.blocked(this.x - nx * gap, this.y, this.z - nz * gap)) { this.x = wrap(this.x - nx * gap); this.z = wrap(this.z - nz * gap); }
    if (busy || this.bumpCool > 0 || hit < 1.6 || this.mode === 'wait') { this.vx *= .8; this.vz *= .8; return; }
    this.bumpCool = 6.5; this.charge = 0; const f = clamp(hit * .75, 2.4, 5); this.api.bump(nx * f, nz * f); this.vx = -nx * 2.6; this.vz = -nz * 2.6; if (this.ground) this.vy = 3.2, this.ground = false;
    if (this.quiet <= 0 && !this.asking && this.textT < 1.5 && Math.random() < .75) { this.say(this.line('bump')); this.qT = Math.max(this.qT, 5); }
  }

  // What he does with your things.
  play(dt, w, P) {
    if ((this.loanT -= dt) <= 0) return this.giveBack();
    if (!this.goal || Math.hypot(delta(this.goal.x - this.x), delta(this.goal.z - this.z)) < .5 && this.jobT > 1.6) { const a = Math.random() * 6.28, r = 2.5 + Math.random() * 3.5; this.goal = { x: wrap(P.x + Math.cos(a) * r), z: wrap(P.z + Math.sin(a) * r) }; }
    this.jobT -= dt;
    if (this.loan === 'jetpack') { this.vy += (21 * w.gravity + Math.sin(this.api.time() * 2.3) * 14 + (P.y + 3.2 - this.y) * 5) * dt; this.vy = clamp(this.vy, -5, 6); this.ground = false; this.api.jet(this.x, this.y + .3, this.z); }
    if (this.jobT > 0) return;
    if (this.loan === 'scanner' && this.jobs < 4) { this.jobs++; this.jobT = 4.2; this.api.boop(this.x, this.z, this.jobs === 1); }
    else if (this.loan === 'digger') { this.jobT = .75; const x = Math.floor(this.x + Math.cos(this.a) * .8), z = Math.floor(this.z + Math.sin(this.a) * .8), y = w.surface(x, z) - 1, b = w.get(x, y, z);
      // Never under machines, never your ore, never the landing pad, and he gets bored of a hole.
      const near = [-1, 0, 1].some(i => [-1, 0, 1].some(j => [0, 1, 2].some(k => this.api.at(x + i, y + k, z + j)))), L = w.landing; if (this.jobs < 7 && Math.abs(y + 1 - this.y) < 2 && ground(b) && !made(b) && !ORE_ITEM[b] && !near && Math.hypot(delta(x - L.x), delta(z - L.z)) > 5 && y > 3 && !flora(w.get(x, y + 1, z))) { this.jobs++; this.api.digAt(x, y, z, b); this.found.rock = (this.found.rock || 0) + 2; if (Math.random() < .3) { const k = pick(['ironOre', 'copperOre', 'crystal']); this.found[k] = (this.found[k] || 0) + 2; } this.goal = null; } }
    else if (this.loan === 'drone') { this.jobT = 5; this.found.fiber = (this.found.fiber || 0) + 1; }
    else this.jobT = 3;
  }

  // pose: 0 none, 1 begging, 2 waving, 3 holding something out
  pose() { return this.asking ? 1 : this.loan && this.loan !== 'jetpack' ? 3 : this.api.busy() && this.mode === 'follow' ? 2 : 0; }
  save() { return { on: this.on, name: this.name }; }
}
