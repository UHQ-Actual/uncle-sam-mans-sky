// Every sound is synthesised. Nothing plays until the first tap or click.
let ac, out, on = true, pad;
const now = () => ac.currentTime;
function tone(f, d, o = {}) {
  if (!ac || !on) return; const t = now() + (o.at || 0), g = ac.createGain(), s = ac.createOscillator();
  s.type = o.type || 'triangle'; s.frequency.setValueAtTime(f, t); if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t + d);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(o.v || .1, t + (o.a || .005)); g.gain.exponentialRampToValueAtTime(.0005, t + d); s.connect(g).connect(out); s.start(t); s.stop(t + d + .05);
}
let nb;
function noise(d, f, v, o = {}) {
  if (!ac || !on) return; nb ||= (() => { const b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), a = b.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; return b; })();
  const t = now(), s = ac.createBufferSource(), q = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = nb; s.loop = true; q.type = o.type || 'bandpass'; q.frequency.setValueAtTime(f, t); if (o.to) q.frequency.exponentialRampToValueAtTime(o.to, t + d); q.Q.value = o.q || 1;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + (o.a || .004)); g.gain.exponentialRampToValueAtTime(.0005, t + d); s.connect(q).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + d + .05);
}
function startPad() {
  // Slow two-note drift, quiet enough to forget about.
  const chords = [[110, 164.8, 246.9], [98, 146.8, 220], [130.8, 196, 293.7], [87.3, 130.8, 220]]; let i = 0;
  const play = () => { if (ac && on && !document.hidden) for (const f of chords[i++ % 4]) { tone(f, 11, { type: 'sine', v: .022, a: 4 }); tone(f * 2.003, 9, { type: 'sine', v: .007, a: 4 }); } }; play(); pad = setInterval(play, 9000);
}
export const sound = {
  wake() { if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createGain(); out.gain.value = on ? .7 : 0; out.connect(ac.destination); startPad(); } catch { return; } } if (ac.state === 'suspended') ac.resume().catch(() => {}); },
  set(v) { on = v; if (out) out.gain.value = on ? .7 : 0; },
  dig() { noise(.07, 900 + Math.random() * 700, .07, { q: 3 }); }, crack() { noise(.16, 500, .2, { to: 160 }); tone(150, .1, { to: 70, v: .12 }); },
  place() { tone(300, .07, { to: 190, v: .12, type: 'square' }); noise(.05, 2200, .05); }, pop() { tone(260, .09, { to: 520, v: .09 }); },
  link() { tone(520, .08, { v: .08 }); tone(780, .1, { v: .08, at: .06 }); }, tick() { tone(900, .03, { v: .04 }); }, no() { tone(170, .12, { type: 'square', v: .05, to: 130 }); },
  good() { [523, 659, 784].forEach((f, i) => tone(f, .22, { v: .07, at: i * .08 })); }, relic() { [392, 523, 659, 880, 1047].forEach((f, i) => tone(f, .9, { v: .06, at: i * .11, type: 'sine' })); },
  scan() { tone(300, 1.1, { to: 1500, v: .06, type: 'sine' }); noise(1.2, 400, .05, { to: 4000 }); }, drone() { tone(210, .3, { to: 520, v: .05, type: 'sawtooth' }); },
  jump() { noise(.08, 500, .05); }, land() { noise(.12, 180, .22, { type: 'lowpass' }); }, step() { noise(.05, 380 + Math.random() * 150, .035); }, launch(d = 5.5) { noise(d, 90, .55, { type: 'lowpass', a: .8, to: 420 }); },
};
// A small voice made of buzzes. Questions go up at the end, and everything is a question.
sound.babble = (text, calm, vol = 1) => {
  if (!ac || !on) return; const n = Math.min(13, Math.max(1, (text.match(/[aeiouy]+/gi) || []).length)), base = calm === 2 ? 112 : calm ? 235 : 395 + Math.random() * 40, q = /\?/.test(text), yell = /!|[A-Z]{3}/.test(text);
  for (let i = 0; i < n; i++) {
    const t = now() + i * (calm ? .15 : .098) + Math.random() * .012, d = .078, f = base * (1 + Math.sin(i * 2.3 + text.length) * .13 + (q && i > n - 3 ? .16 + (i - n + 3) * .12 : 0)) * (yell ? 1.18 : 1), s = ac.createOscillator(), b = ac.createBiquadFilter(), g = ac.createGain();
    s.type = 'sawtooth'; s.frequency.setValueAtTime(f * .94, t); s.frequency.linearRampToValueAtTime(f * 1.05, t + d); b.type = 'bandpass'; b.Q.value = 3.2; b.frequency.setValueAtTime(900 + Math.random() * 500, t); b.frequency.linearRampToValueAtTime(1500 + Math.random() * 900, t + d);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.1 * vol, t + .014); g.gain.linearRampToValueAtTime(0, t + d); s.connect(b).connect(g).connect(out); s.start(t); s.stop(t + d + .02);
  }
};
sound.bump = () => { noise(.1, 260, .3, { type: 'lowpass' }); tone(170, .12, { to: 95, v: .16 }); };
sound.patter = v => noise(.035, 950 + Math.random() * 350, .035 * v, { q: 2 });
// You, at the top of your lungs.
sound.shout = () => { for (const [f, v] of [[210, .09], [316, .05], [423, .03]]) { tone(f * 1.25, .16, { to: f * 1.5, v, type: 'sawtooth', a: .02 }); tone(f * 1.45, .34, { to: f, v, type: 'sawtooth', at: .17, a: .02 }); } };
// After dark.
sound.growl = (v = 1) => { tone(74, .9, { to: 46, v: .2 * v, type: 'sawtooth', a: .08 }); tone(111, .7, { to: 60, v: .09 * v, type: 'square', a: .1 }); noise(.8, 210, .2 * v, { to: 90, type: 'lowpass', a: .1 }); };
sound.roar = (v = 1) => { tone(150, 1.1, { to: 58, v: .24 * v, type: 'sawtooth', a: .05 }); tone(98, 1.2, { to: 40, v: .2 * v, type: 'sawtooth', a: .05 }); noise(1.1, 700, .3 * v, { to: 160, a: .05, q: .7 }); };
sound.powerUp = () => { tone(110, 1.7, { to: 880, v: .1, type: 'sawtooth', a: .2 }); tone(165, 1.7, { to: 1320, v: .06, type: 'triangle', a: .2 }); noise(1.7, 300, .1, { to: 5000, a: .6 }); };
sound.hit = big => { noise(big ? .34 : .16, big ? 130 : 260, big ? .75 : .42, { type: 'lowpass' }); tone(big ? 120 : 190, big ? .3 : .14, { to: big ? 34 : 70, v: big ? .34 : .2 }); };
sound.stomp = d => { const v = Math.max(0, 1 - d / 34); noise(.16, 100, .4 * v, { type: 'lowpass' }); tone(80, .16, { to: 38, v: .18 * v }); };
sound.chomp = d => { const v = Math.max(.1, 1 - d / 30); noise(.09, 1100, .16 * v, { to: 400 }); tone(140, .08, { to: 80, v: .1 * v, type: 'square' }); };
sound.splat = () => { noise(.3, 900, .24, { to: 200, q: 2 }); tone(320, .22, { to: 90, v: .12, type: 'sine' }); };
sound.whoosh = () => noise(1.3, 500, .3, { to: 3600, a: .1, q: .8 });
sound.ding = () => { tone(2093, 1.1, { v: .07, type: 'sine' }); tone(3136, .9, { v: .05, type: 'sine', at: .05 }); };
