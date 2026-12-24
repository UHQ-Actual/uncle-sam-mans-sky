// The little brother. He is eight, he is always moving, and he means well. He follows you everywhere,
// stands too close, runs into you, asks questions and wants to borrow whatever you are holding.
// Yell at him enough and, for a short while, he is the most sensible person on the planet.
import { B, wrap, delta, flora, ground, made, ORE_ITEM } from './world.js';
import { Rig } from './tater.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const pick = l => l[(Math.random() * l.length) | 0];

// {grass}, {planet} and {me} are filled in. Each list is shuffled so he gets through all of it before repeating.
const LINES = {
  hello: ['Sam! Sam! Sam! ...Hi.', 'Are we there yet? Is THIS there?', 'I call the rocket. You can have the ground.'],
  ask: [
    'Why is the grass {grass}?', 'If we dig all the way down, do we fall out?', 'Do rocks know they\'re rocks?', 'What if the ground is just a really big turtle?',
    'How many is a million? Is it more than eleven?', 'Can I paint the rocket? I already started.', 'Who would win, a drill or a shark?', 'If I run fast enough, will I be tomorrow?',
    'If I eat iron do I get stronger? What if I already did?', 'Is it Tuesday on this planet?', 'What\'s a circuit? Is it like a circus?', 'Do belts get tired?',
    'What\'s under the ground? What\'s under THAT?', 'How come you get to be the boss?', 'What happens if I lick a crystal? Asking for later.', 'Can we live here? I already picked my room. It\'s that hill.',
    'What if gravity runs out?', 'Can worms have birthdays?', 'Do you think the sky is heavy?', 'If I yell, does space hear it?', 'What\'s that? What\'s that? What\'s THAT?',
    'Did we lock the front door?', 'Can I have a snack? Can I have two snacks?', 'Is {planet} a made up name? It sounds made up.', 'When do we get to the good planet?', 'Is that my shadow or somebody else\'s?',
    'If you\'re in space, are you still in trouble at home?', 'Can we get a dog? Can the dog have a rocket?', 'What does copper taste like? I know. Do you know?', 'Do clouds have owners?',
    'Would you rather be a rock or a different rock?', 'Why can\'t we just buy a hull plate?', 'Is the big planet looking at us?', 'Do aliens have bedtimes?', 'What if this is all somebody\'s yard?',
  ],
  tell: ['I counted all the stars. There\'s nine.', 'Smell my glove.', 'Guess what. Chicken butt.', 'When I\'m nine I\'m gonna be taller than you.', 'My foot is asleep. It\'s having a dream.', 'I can hold my breath for a hundred minutes.', 'I named that rock Greg.', 'I gotta pee. Never mind.', 'I\'m not touching you. I\'m not touching you.', 'I\'m being so good right now. Did you notice?', 'I met a bug. We\'re best friends now.', 'I pushed a button. Nothing happened. Yet.', 'You\'re my favorite brother, Sam.', 'I love it here. What\'s this place called?', 'I made a trap. I forgot where.', 'I\'m gonna give everybody on this planet a hug.'],
  zoom: ['ZOOMIES!', 'I can\'t stop! I don\'t want to stop!', 'My legs are doing it by themselves!', 'WOOOOO!', 'Time me! TIME ME!'],
  zoomed: ['Okay. I\'m calm. I\'m so calm.', 'Did I win?', 'Everything is spinny.'],
  dig: ['What are you digging?', 'Is it deep yet? How about now?', 'You missed a spot.', 'Are you looking for treasure? Is it mine if I saw it first?', 'Can I sit in the hole?'],
  build: ['What does that one do? What does it do now?', 'Can I push the button? Which one\'s the button?', 'I would\'ve put it over there.', 'Does it have a name? Can it be Kevin?'],
  smelter: ['Can we cook hot dogs in that?', 'Is that where lava comes from?'],
  slow: ['Why is everything slow? Is it nap time?', 'I didn\'t unplug anything. What does unplug mean?'],
  drone: ['Why are you just standing there?', 'Hello? Sam? Are you broken?', 'I can see you up there! Can you see me? What am I doing now?'],
  night: ['Who turned it off?', 'I\'m not scared. Are you scared? I\'m not scared.', 'What is the dark made of?'],
  hopper: ['Can we keep him? His name is Gary.', 'That one looked at me!', 'Do you think they have a little brother?'],
  belt: ['Wheeeee!', 'I\'m a hull plate! Ship me!'],
  low: ['I\'m so light! Did I shrink?', 'Watch me jump. Watch. Watch. Are you watching?'],
  relic: ['Ooh! What is it? Can I have it? Is it mine?', 'You touched it! You\'re not supposed to touch old stuff!'],
  bump: ['Oops.', 'Hey! You were in my way.', 'Why\'d you stop?', 'I was walking there.', 'Your back is hard.', 'Bonk.', 'Sorry. Not sorry. Okay, sorry.', 'I tripped. On you.'],
  stand: ['HEY. I was standing there.', 'You built it on my foot!'],
  fly: ['Wait up!', 'You forgot me!', 'Slow DOWN!'],
  why: ['But why?', 'Why though?', 'Because why?', 'That\'s not a real answer.', 'How come?', 'Says who?'],
  munch: ['Mmmf. Fanks, Sham.', 'Itsh crunshy.', 'Is thish a vegetable?'],
  quietDone: ['Okay I finished my snack. What did I miss?', 'I\'m hungry again. Also I have a question.'],
  wait: ['Fine. But I\'m counting to a hundred.', 'How long? Is it a long time or a grown up long time?'],
  bored: ['I got bored. What are we doing?', 'Ninety eight, ninety nine, I\'m back.'],
  no: ['Pleeease?', 'I\'ll be super careful.', 'You NEVER let me.', 'Just for one second. One hundred seconds.', 'I\'m telling the rocket.'],
  sulk: ['Fine. I didn\'t want it anyway.', 'You\'re not even good at it.', 'I\'m gonna tell on you when we get home.'],
  steal: ['You didn\'t say no, so that\'s yes.', 'I\'ll just take it then. Thanks!'],
  early: ['I wasn\'t DONE.', 'Aw. I was just getting good at it.', 'You always do this.'],
  fetch: ['ROCKS! I LOVE ROCKS!', 'On it! What\'s a rock?', 'I\'m gonna find the best one. Don\'t move!', 'Rock mission! Go go go!'],
  hunt: ['Not that one. Too rocky.', 'Is this a rock? No. Bug.', 'Come out, rocks!'],
  rock: ['I found one! His name is Greg.', 'Here! It\'s still warm.', 'This one looks like you, Sam.', 'Look! A rock! It was on the ground!', 'I licked it so I know it\'s good.', 'It took me forever. I ran past all the other rocks.', 'Ta-da! One rock. You\'re welcome.'],
  yell1: ['What? I didn\'t do it!', 'I\'m RIGHT HERE.', 'Why are we yelling? I love yelling!', 'Huh? Were you talking to me?'],
  yell2: ['Okay okay okay. I\'m listening. What?', 'I\'m focusing. Look at my focus face.', 'You\'re doing the voice. Dad does the voice.'],
  clear: ['...Understood, Sam.', '...Right. Sorry. I\'m with you.', '...Okay. I\'m here. What do you need?'],
  wise: ['We\'re a long way from home. We should look after each other.', 'I bump into you because then I know you\'re there.', 'It\'s a good planet. We should leave it better than we found it.'],
  unclear: ['...Do rocks have moms?', 'What were we talking about? Is it snacks?', 'Whoa. My brain itched. Anyway! Hi!'],
};
export const TOOLS = {
  digger:  { name: 'digger', ask: ['Can I borrow your digger?', 'Let me dig! Let me dig! I wanna dig!', 'Can I use the digger? I\'ll dig you a really good hole.'], take: ['Yesss! Stand back. No, further.', 'I\'m gonna dig to the other side.'], back: ['Here. It\'s sticky now.', 'It was like that when I got it.', 'I dug you some stuff. You\'re welcome.'] },
  scanner: { name: 'scanner', ask: ['Can I do the beepy thing?', 'Can I borrow your scanner? I like the boop.'], take: ['Boop!', 'I\'m gonna scan EVERYTHING.'], back: ['I booped it too much. It\'s warm.', 'It says you\'re made of meat.'] },
  jetpack: { name: 'jetpack', ask: ['Can I wear your jetpack? Just a little?', 'I wanna fly. Can I fly? It\'s my turn to fly.'], take: ['I\'M A BIRD!', 'Look how high I am! LOOK!'], back: ['I used it all. Was I not supposed to?', 'Space tastes like pennies.'] },
  drone:   { name: 'drone', ask: ['Can I drive the drone? I\'m a really good driver.', 'Is it my turn with the drone yet?'], take: ['Vroom!', 'I crashed it. Just kidding. Maybe.'], back: ['A bird tried to fight it. The bird won.', 'I put stickers on it. Under it. Don\'t look.'] },
};
const FETCH = 15; // seconds from "go find rocks" to a rock in your hand

export class Brother {
  // api: what he is allowed to touch in the game. See main.js.
  constructor(api) { this.api = api; this.name = 'Tater'; this.on = true; this.bags = {}; this.rig = new Rig(); this.reset(); }

  reset(x = 0, y = 0, z = 0) {
    Object.assign(this, { x, y, z, vx: 0, vy: 0, vz: 0, a: 0, lift: 0, ground: true, mode: 'follow', loan: null, loanT: 0, text: '', textT: 0, talkT: 0, asking: null, askT: 0, pleas: 0, qT: 4, bT: 38, bumpT: 14, bumpCool: 5, quiet: 0, waitT: 0, sulkT: 0, stuck: 0, side: 2.2, sideT: 0, jobT: 0, seen: {}, goal: null, first: true, moving: false, fly: 0, charge: 0,
      zoomT: 26, zoomA: 0, hopT: 5, fetch: null, carry: false, offerT: 0, focus: 0, clear: 0, adviceT: 0, px: x, pz: z });
    this.rig.reset();
  }
  lent(t) { return this.on && this.loan === t; }
  get calm() { return this.clear > 0; }

  line(k) {
    let b = this.bags[k]; if (!b || !b.length) b = this.bags[k] = LINES[k].map(v => [Math.random(), v]).sort((p, q) => p[0] - q[0]).map(v => v[1]);
    const w = this.api.world(); return b.pop().replace('{grass}', w.pal.grass || 'like that').replace('{planet}', w.name.split(' ')[0]).replace('{me}', this.name);
  }
  say(t, hold) { this.text = t; this.textT = hold || clamp(1.7 + t.length * .055, 2.2, 5.5); this.talkT = Math.min(2.4, t.length * .055); this.api.voice(t, this.mode === 'duty' ? 2 : this.calm); }
  // Something happened nearby. He has thoughts about it, sometimes.
  notice(k, chance = .35, gap = 40) {
    if (!this.on || this.calm || this.quiet > 0 || this.asking || this.textT > 0 || this.mode !== 'follow' && this.mode !== 'zoom' && this.mode !== 'play' && this.mode !== 'sulk') return;
    const now = this.api.time(); if (now - (this.seen[k] ?? -99) < gap || Math.random() > chance) return; this.seen[k] = now; this.say(this.line(k)); this.qT = Math.max(this.qT, 7);
  }

  // ---- Borrowing ----
  beg(t) { this.asking = t; this.askT = 11; this.pleas = 0; this.mode = 'follow'; this.say(pick(TOOLS[t].ask), 11); this.api.ui(); }
  answer(yes) {
    const t = this.asking; if (!t) return;
    if (yes) return this.lend(t);
    if (++this.pleas < 1 + Math.random() * 2.4) { this.askT = 9; this.say(this.line('no'), 9); return; }
    this.asking = null; this.bT = 34 + Math.random() * 30; this.mode = 'sulk'; this.sulkT = 6; this.say(this.line('sulk')); this.api.ui();
  }
  lend(t) {
    this.asking = null; this.loan = t; this.loanT = 19 + Math.random() * 8; this.mode = 'play'; this.jobT = 1.2; this.jobs = 0; this.goal = null; this.found = {}; this.say(pick(TOOLS[t].take)); this.api.lent(t); this.api.ui();
  }
  giveBack(early) {
    const t = this.loan; if (!t) return; this.loan = null; this.mode = 'follow'; this.bT = 42 + Math.random() * 40; this.say(early ? this.line('early') : pick(TOOLS[t].back));
    this.api.returned(t, this.found, early); this.api.ui();
  }
  snack() { this.quiet = 75; this.asking = null; this.munch = 6; this.say(this.line('munch')); this.api.ui(); }
  hold() { this.drop(); this.mode = 'wait'; this.waitT = 55 + Math.random() * 30; this.asking = null; this.say(this.line('wait')); this.api.ui(); }
  come() { this.drop(); this.mode = 'follow'; this.say('Finally!'); this.api.ui(); }
  why() { this.say(this.line('why')); }
  drop() { this.fetch = null; this.carry = false; this.offerT = 0; }

  // ---- Orders ----
  // Off he goes. He has to be back with a rock when the time is up, wherever you have wandered to.
  rocks() {
    if (!this.on || this.loan || this.mode === 'fetch' || this.mode === 'duty') return false; if (this.api.order(.6)) return true; // being told what to do helps, on a night like this
    this.asking = null; this.drop(); this.mode = 'fetch'; this.fetch = { t: 0, leg: 0, dug: 0 }; this.goal = this.spot(9, 13); this.say(this.line('fetch')); this.api.ui(); return true;
  }
  // Somewhere dry and walkable around you.
  spot(r0, r1) {
    const { P } = this.api, w = this.api.world(); let best = null, bs = 1e9;
    for (let i = 0; i < 14; i++) { const a = Math.random() * 6.283, r = r0 + Math.random() * (r1 - r0), x = wrap(P.x + Math.cos(a) * r), z = wrap(P.z + Math.sin(a) * r), X = Math.floor(x), Z = Math.floor(z), y = w.surface(X, Z), s = Math.abs(y - P.y) * 2 + (w.get(X, y, Z) === B.LIQ ? 60 : 0) + (made(w.get(X, y - 1, Z)) ? 12 : 0) + Math.random(); if (s < bs) { bs = s; best = { x, z }; } }
    return best;
  }
  // Shouting works, eventually.
  yell() {
    if (!this.on || this.mode === 'duty' || this.api.order(1)) return; this.focus = Math.min(3, this.focus + 1); this.qT = Math.max(this.qT, 6); this.asking = null; if (this.mode === 'zoom') this.mode = 'follow';
    if (this.calm) { this.say(this.api.advice() || this.line('wise'), 6.5); this.adviceT = 9; } else if (this.focus >= 2.6) { this.focus = 0; this.clear = 32; this.adviceT = 2.6; this.quiet = 0; if (this.mode === 'sulk') this.mode = 'follow'; this.say(this.line('clear')); } else if (this.textT < 1.5 || this.focus > 1) this.say(this.line(this.focus > 1.4 ? 'yell2' : 'yell1'));
    this.api.ui();
  }

  // ---- Moving ----
  blocked(x, y, z) { const r = .21; for (const a of [-r, r]) for (const c of [-r, r]) for (const h of [.001, .6, 1.12]) if (this.api.solid(x + a, y + h, z + c)) return true; return false; }

  update(dt) {
    if (!this.on) return;
    const { P } = this.api, w = this.api.world(), busy = this.api.busy(), dx = delta(P.x - this.x), dz = delta(P.z - this.z), dy = P.y - this.y, d = Math.hypot(dx, dz) || .01, x0 = this.x, z0 = this.z;
    this.textT -= dt; this.talkT -= dt; if (this.textT <= 0 && !this.asking) this.text = '';
    if (this.mode === 'duty') { if (!this.api.beast()) this.animate(dt, P, d); return; }
    this.focus = Math.max(0, this.focus - dt * .09);
    if (this.munch > 0) this.munch -= dt;
    if (this.quiet > 0 && (this.quiet -= dt) <= 0) this.say(this.line('quietDone'));
    if (this.mode === 'wait' && (this.waitT -= dt) <= 0) { this.mode = 'follow'; this.say(this.line('bored')); }
    if (this.mode === 'sulk' && (this.sulkT -= dt) <= 0) this.mode = 'follow';
    if (this.calm) { if ((this.clear -= dt) <= 0) { this.clear = 0; this.zoomT = 4; this.say(this.line('unclear')); this.api.ui(); } else if ((this.adviceT -= dt) <= 0 && this.textT <= 0) { this.adviceT = 11; this.say(this.api.advice() || this.line('wise'), 6.5); } }
    if (this.asking && (this.askT -= dt) <= 0) { // silence counts as whatever he wants it to
      if (Math.random() < .45) { const t = this.asking; this.lend(t); this.say(this.line('steal')); } else { this.asking = null; this.bT = 25 + Math.random() * 20; this.text = ''; this.api.ui(); }
    }
    const free = this.mode === 'follow' && !this.calm && !this.asking && !this.api.paused();
    if (free && this.quiet <= 0) {
      if ((this.qT -= dt) <= 0 && this.textT <= 0) { this.qT = 9 + Math.random() * 10; const k = this.first ? 'hello' : w.gravity < .6 && Math.random() < .15 ? 'low' : busy && Math.random() < .4 ? 'drone' : Math.random() < .7 ? 'ask' : 'tell'; this.first = false; this.say(this.line(k)); }
      if ((this.bT -= dt) <= 0 && this.textT <= 0) { this.bT = 50; const t = Object.keys(TOOLS).filter(t => this.api.canLend(t)); if (t.length) this.beg(pick(t)); }
    }
    // Too much energy: laps around you, and hopping on the spot.
    if (free && (this.zoomT -= dt) <= 0 && d < 5 && this.ground) { this.zoomT = 24 + Math.random() * 26; this.mode = 'zoom'; this.jobT = 4 + Math.random() * 2.5; this.zoomA = Math.atan2(-dz, -dx); this.zoomD = Math.random() < .5 ? 1 : -1; if (this.textT <= 0 && this.quiet <= 0) this.say(this.line('zoom')); }
    if (this.mode === 'zoom' && (this.jobT -= dt) <= 0) { this.mode = 'follow'; this.hopT = 4; if (this.textT <= 0 && this.quiet <= 0 && Math.random() < .5) this.say(this.line('zoomed')); }
    if (free && this.ground && !this.moving && (this.hopT -= dt) <= 0) { this.hopT = Math.random() < .55 ? .55 : 3 + Math.random() * 7; this.vy = 3.6 * Math.sqrt(w.gravity / .8); this.ground = false; }

    // Where does he want to be? Much too close, mostly.
    let tx = 0, tz = 0, sp = 0; this.bumpCool -= dt; this.charge = Math.max(0, this.charge - dt);
    if (this.mode === 'play') this.play(dt, w, P); else if (this.mode === 'fetch') this.search(dt, w, d);
    const L = w.landing, g = this.mode === 'wait' ? { x: L.x + 3.2, z: L.z + 1.5 } : this.mode === 'play' || this.mode === 'fetch' ? this.goal : null;
    if (g) { tx = delta(g.x - this.x); tz = delta(g.z - this.z); const q = Math.hypot(tx, tz); this.moving = q > (this.moving ? .3 : .6); sp = this.moving ? Math.min(this.mode === 'fetch' ? 6.4 : 4.6, q * 4) : 0; }
    else if (this.mode === 'fetch' || this.asking && !busy) { // stand where you can see him
      const r = this.fetch ? 2.05 : 1.45, near = d < 4; tx = dx + (near ? Math.sin(P.yaw) * r : 0); tz = dz - (near ? Math.cos(P.yaw) * r : 0); const q = Math.hypot(tx, tz); this.moving = q > (this.moving ? .3 : .75); sp = !this.moving ? 0 : this.fetch ? clamp(q / Math.max(.35, FETCH - 1.4 - this.fetch.t), 2.6, 8.6) : clamp(q * 3.6, 1.2, 6.2);
    }
    else if (this.mode === 'zoom') { this.zoomA += this.zoomD * dt * 2.7; const r = 2.3; tx = dx + Math.cos(this.zoomA) * r; tz = dz + Math.sin(this.zoomA) * r; sp = clamp(Math.hypot(tx, tz) * 6, 3, 8.2); this.moving = true; }
    else if (this.mode === 'hide') { // you, between him and it
      const t = this.api.threat(), ax = t ? delta(P.x - t.x) : 1, az = t ? delta(P.z - t.z) : 0, l = Math.hypot(ax, az) || 1; tx = dx + ax / l * .85; tz = dz + az / l * .85; const q = Math.hypot(tx, tz); this.moving = q > (this.moving ? .15 : .45); sp = !this.moving ? 0 : q > 5 ? 8.6 : clamp(q * 5, 1.6, 7.4);
    }
    else if (this.mode === 'sulk') { const far = d < 3.2; tx = far ? -dx : 0; tz = far ? -dz : 0; sp = far ? 2.2 : 0; this.moving = far; }
    else {
      if ((this.sideT -= dt) <= 0) { this.sideT = 2.5 + Math.random() * 4; this.side += (Math.random() - .5) * 3; }
      if (free && !busy && this.quiet <= 0 && (this.bumpT -= dt) <= 0) { this.charge = 1.5; this.bumpT = 11 + Math.random() * 14; }
      const r = this.calm ? 1.9 : this.charge > 0 ? 0 : busy ? 1.9 : .78, a = this.side + (busy && !this.calm ? this.api.time() * 1.1 : 0); tx = dx + Math.cos(a) * r; tz = dz + Math.sin(a) * r;
      // Start and stop at different distances, so he does not dither on the spot.
      const q = Math.hypot(tx, tz); this.moving = this.charge > 0 || q > (this.moving ? .2 : .62); sp = !this.moving ? 0 : this.charge > 0 ? 6.8 : q > 5 ? 8.6 : clamp(q * 3.6, 1.2, 6.2);
    }
    const q = Math.hypot(tx, tz) || 1, k = 1 - Math.exp(-dt * (this.ground ? 8 : 2)); this.vx += (tx / q * sp - this.vx) * k; this.vz += (tz / q * sp - this.vz) * k;

    if (this.fly > 0) this.flying(dt, dx, dy, dz, d); else this.step(dt, w, d);
    const moved = Math.hypot(delta(this.x - x0), delta(this.z - z0));
    if (this.mode === 'follow' || this.mode === 'zoom' || this.mode === 'hide') { this.stuck = d > 3.5 && moved < dt * 1.1 ? this.stuck + dt : Math.max(0, this.stuck - dt); if (this.stuck > 1.4 || d > 13 || (d < 4 && Math.abs(dy) > 5 && this.ground)) { this.stuck = 0; this.fly = 6; this.notice('fly', .7, 28); } }
    this.contact(dt, P, busy);

    // Facing: where he is going, or whoever he is bothering.
    const v = Math.hypot(this.vx, this.vz), sulk = this.mode === 'sulk', home = this.mode === 'fetch' && this.goal, want = v > (this.byV ? .5 : .95) ? (this.byV = true, Math.atan2(this.vz, this.vx)) : (this.byV = false, home ? this.a : sulk ? Math.atan2(-dz, -dx) : Math.atan2(dz, dx)); let t = want - this.a; t -= Math.PI * 2 * Math.round(t / (Math.PI * 2)); this.a += t * (1 - Math.exp(-dt * 10));
    if (this.ground && v > 1 && d < 9 && (this.pat = (this.pat || 0) + v * dt) > 1.05) { this.pat = 0; this.api.patter(d); }
    this.animate(dt, P, d);
  }
  // Hand the result to the skeleton, and take back the height he is drawn at.
  animate(dt, P, d) {
    const v = dt > 0 ? Math.min(9, Math.hypot(delta(this.x - this.px), delta(this.z - this.pz)) / dt) : 0; this.px = this.x; this.pz = this.z; if (dt > 0) this.vs = (this.vs || 0) + (v - (this.vs || 0)) * Math.min(1, dt * 18);
    const away = d > 11 || this.mode === 'sulk' || (this.mode === 'fetch' && this.goal) || (this.mode === 'zoom'); this.air = this.ground ? 0 : (this.air || 0) + dt;
    this.rig.update(dt, { x: this.x, y: this.y, z: this.z, a: this.a, v: this.vs, ground: this.ground || (this.air < .07 && this.vy <= 0), floor: this.api.floor, pose: this.pose(), talk: this.talkT > 0, tilt: this.asking || (this.text.endsWith('?') && this.talkT > -1) ? .22 : 0, look: away ? null : [delta(P.x - this.x), P.y + 1.5 - this.y - .9, delta(P.z - this.z)] });
    this.lift = this.rig.y - this.y;
  }

  step(dt, w, d) {
    const X = Math.floor(this.x), Z = Math.floor(this.z), wet = w.get(X, Math.floor(this.y + .4), Z) === B.LIQ, on = this.api.at(X, Math.floor(this.y + .05), Z); let bx = 0, bz = 0;
    if (on && on.t === 'belt' && this.ground) { [bx, bz] = this.api.belt(on); this.notice('belt', .02, 45); }
    this.vy = wet ? Math.min(this.vy + 9 * dt, 1.4) : this.vy - 21 * w.gravity * dt; const was = this.ground;
    for (const [ax, m] of [[0, (this.vx + bx) * dt], [1, (this.vz + bz) * dt]]) {
      const nx = this.x + (ax ? 0 : m), nz = this.z + (ax ? m : 0);
      if (!this.blocked(nx, this.y, nz)) { this.x = nx; this.z = nz; }
      else if ((was || wet) && !this.blocked(nx, this.y + 1.02, nz)) { this.y = Math.floor(this.y + 1.02); this.x = nx; this.z = nz; }
      else if (was && d > 2 && Math.random() < dt * 4) this.vy = 7.6;
    }
    // Walking down a step keeps him on the ground instead of dropping off it.
    if (was && this.vy <= 0 && !this.blocked(this.x, this.y - .06, this.z) && this.blocked(this.x, this.y - 1.06, this.z)) this.y = Math.round(this.y) - 1;
    let m = this.vy * dt; this.ground = false;
    while (m) { const s = clamp(m, -.4, .4); m -= s; if (!this.blocked(this.x, this.y + s, this.z)) { this.y += s; continue; } if (s < 0) { this.y = Math.floor(this.y + .01); this.ground = true; } this.vy = 0; break; }
    if (!this.ground && this.vy <= 0 && this.blocked(this.x, this.y - .03, this.z)) { this.y = Math.round(this.y); this.ground = true; this.vy = 0; }
    if (this.y < 1) this.y = w.surface(X, Z);
    this.x = wrap(this.x); this.z = wrap(this.z);
  }
  // His own little jetpack, for when legs are not enough.
  flying(dt, dx, dy, dz, d) {
    this.fly -= dt; const up = d > 2.2 ? 3.2 : -.2, v = clamp(d * 2.2, 3, 17); this.vx = dx / d * v; this.vz = dz / d * v; this.x = wrap(this.x + this.vx * dt); this.z = wrap(this.z + this.vz * dt); this.y += clamp((dy + up) * 3, -9, 13) * dt; this.vy = 0; this.ground = false; this.api.jet(this.x - Math.cos(this.a) * .2, this.y + .38, this.z - Math.sin(this.a) * .2);
    if (d < (this.fetch ? 2.4 : 1.5) && dy + up > -.6 && !this.blocked(this.x, this.y, this.z)) this.fly = 0;
    if (this.fly <= 0) { this.fly = 0; if (this.blocked(this.x, this.y, this.z)) { const { P } = this.api; this.x = P.x; this.z = P.z; this.y = P.y + .02; } }
  }
  // Walking into you, and being walked into.
  contact(dt, P, busy) {
    const dx = delta(P.x - this.x), dz = delta(P.z - this.z), d = Math.hypot(dx, dz) || .01, gap = .6 - d; if (gap <= 0 || Math.abs(P.y - this.y) > 1.4 || this.fly > 0) return;
    const nx = dx / d, nz = dz / d, hit = (this.vx - P.vx) * nx + (this.vz - P.vz) * nz, s = Math.min(gap, .02 + dt * 7);
    if (!this.blocked(this.x - nx * s, this.y, this.z - nz * s)) { this.x = wrap(this.x - nx * s); this.z = wrap(this.z - nz * s); }
    if (busy || this.bumpCool > 0 || hit < 1.6 || this.mode === 'wait' || this.mode === 'fetch' || this.mode === 'hide' || this.calm) { const in1 = Math.max(0, this.vx * nx + this.vz * nz); this.vx -= nx * in1; this.vz -= nz * in1; return; }
    this.bumpCool = 6.5; this.charge = 0; const f = clamp(hit * .75, 2.4, 5); this.api.bump(nx * f, nz * f); this.vx = -nx * 2.6; this.vz = -nz * 2.6; if (this.ground) this.vy = 3.2, this.ground = false;
    if (this.quiet <= 0 && !this.asking && this.textT < 1.5 && Math.random() < .75) { this.say(this.line('bump')); this.qT = Math.max(this.qT, 5); }
  }

  // Rock hunting: run out, poke about in two places, come back with one.
  search(dt, w, d) {
    const f = this.fetch; f.t += dt;
    if (this.offerT > 0) { this.goal = null; this.moving = false; if ((this.offerT -= dt) <= 0) { this.carry = false; this.fetch = null; this.mode = 'follow'; this.qT = 8; this.api.gotRock(); this.api.ui(); } return; }
    if (this.goal) {
      const q = Math.hypot(delta(this.goal.x - this.x), delta(this.goal.z - this.z)); this.stuck = this.moving && Math.hypot(this.vx, this.vz) > 1 && this.vs < .7 ? this.stuck + dt : 0; if (this.stuck > .8) { this.stuck = 0; this.goal = this.spot(6, 11); }
      if (q < .6) { f.dug += dt; if ((f.puff = (f.puff || 0) - dt) < 0) { f.puff = .4; this.api.scrape(this.x + Math.cos(this.a) * .42, this.y + this.lift, this.z + Math.sin(this.a) * .42); } if (f.dug > (f.leg ? 2.2 : 1.6)) { f.dug = 0; if (f.leg) { this.carry = true; this.goal = null; } else { f.leg = 1; const g = this.goal, a = Math.random() * 6.283; this.goal = { x: wrap(g.x + Math.cos(a) * 3.5), z: wrap(g.z + Math.sin(a) * 3.5) }; if (d < 26 && this.textT <= 0) this.say(this.line('hunt')); } } }
      if (f.t > FETCH - 1.2 - Math.min(4.5, d / 7)) { this.carry = true; this.goal = null; } // time to head home
    } else {
      if (d < 2.7 && !this.moving && Math.abs(this.api.P.y - this.y) < 2 && f.t > FETCH - 2.4 || f.t > FETCH - .4 && d < 2.9 && !this.fly) { this.fly = 0; this.offerT = Math.max(1, FETCH - f.t); this.say(this.line('rock')); }
      else if (d > 3 && d > (FETCH - .9 - f.t) * 7.5 && !this.fly) this.fly = 5; // running late
    }
  }
  digging() { return this.mode === 'fetch' && this.goal && this.fetch.dug > 0 && !this.moving; }

  // What he does with your things.
  play(dt, w, P) {
    if ((this.loanT -= dt) <= 0) return this.giveBack();
    if (!this.goal || Math.hypot(delta(this.goal.x - this.x), delta(this.goal.z - this.z)) < .6 && this.jobT > 1.6) { const a = Math.random() * 6.28, r = 2.5 + Math.random() * 3.5; this.goal = { x: wrap(P.x + Math.cos(a) * r), z: wrap(P.z + Math.sin(a) * r) }; }
    this.jobT -= dt;
    if (this.loan === 'jetpack') { this.vy += (21 * w.gravity + Math.sin(this.api.time() * 2.3) * 14 + (P.y + 3.2 - this.y) * 5) * dt; this.vy = clamp(this.vy, -5, 6); this.ground = false; this.api.jet(this.x - Math.cos(this.a) * .2, this.y + .38, this.z - Math.sin(this.a) * .2); }
    if (this.jobT > 0) return;
    if (this.loan === 'scanner' && this.jobs < 4) { this.jobs++; this.jobT = 4.2; this.api.boop(this.x, this.z, this.jobs === 1); }
    else if (this.loan === 'digger') { this.jobT = .75; const x = Math.floor(this.x + Math.cos(this.a) * .8), z = Math.floor(this.z + Math.sin(this.a) * .8), y = w.surface(x, z) - 1, b = w.get(x, y, z);
      // Never under machines, never your ore, never the landing pad, and he gets bored of a hole.
      const near = [-1, 0, 1].some(i => [-1, 0, 1].some(j => [0, 1, 2].some(k => this.api.at(x + i, y + k, z + j)))), L = w.landing; if (this.jobs < 7 && Math.abs(y + 1 - this.y) < 2 && ground(b) && !made(b) && !ORE_ITEM[b] && !near && Math.hypot(delta(x - L.x), delta(z - L.z)) > 5 && y > 3 && !flora(w.get(x, y + 1, z))) { this.jobs++; this.api.digAt(x, y, z, b); this.found.rock = (this.found.rock || 0) + 2; if (Math.random() < .3) { const k = pick(['ironOre', 'copperOre', 'crystal']); this.found[k] = (this.found[k] || 0) + 2; } this.goal = null; } }
    else if (this.loan === 'drone') { this.jobT = 5; this.found.fiber = (this.found.fiber || 0) + 1; }
    else this.jobT = 3;
  }

  // What his arms are doing. The names are the poses in tater.js.
  pose() {
    return this.offerT > 0 ? 'offer' : this.carry ? 'carry' : this.digging() ? 'dig' : this.fly > 0 || this.loan === 'jetpack' ? 'bird' : this.asking || this.mode === 'hide' ? 'beg' : this.loan ? 'hold' : this.mode === 'zoom' ? 'cheer' : this.mode === 'sulk' ? 'sulk' : this.api.busy() && this.mode === 'follow' && !this.calm ? 'wave' : 'rest';
  }
  save() { return { on: this.on, name: this.name }; }
}
