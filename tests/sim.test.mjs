// Runs under plain Node: node tests/sim.test.mjs
import assert from 'node:assert/strict';
import { World, B } from '../js/world.js';
import { Sim } from '../js/sim.js';

// The same seed always gives the same planet.
const w = new World(4, 0), again = new World(4, 0);
assert.deepEqual(Buffer.from(w.blocks), Buffer.from(again.blocks));
assert.equal(w.relics.length, 3);
console.log('ok  planets are repeatable');

// Crossing the wrap-around edge looks like any other step.
let seam = 0, mid = 0;
for (let z = 0; z < 128; z++) { seam += Math.abs(w.surface(127, z) - w.surface(0, z)); mid += Math.abs(w.surface(30, z) - w.surface(31, z)); }
assert.ok(seam / 128 < mid / 128 + 1, 'visible seam');
console.log('ok  the world wraps without a seam');

// Drill, corner, ramp up and down, smelter, assembler, crate.
const s = new Sim(w, new Set());
for (let x = 50; x <= 70; x++) for (let z = 80; z <= 90; z++) { for (let y = 20; y < 50; y++) w.set(x, y, z, 0); w.set(x, 20, z, B.ROCK); }
for (let y = 14; y <= 20; y++) for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) w.set(52 + a, y, 82 + c, B.IRON);
s.add('drill', 52, 21, 82, 0); s.add('belt', 53, 21, 82, 0); s.add('belt', 54, 21, 82, 1); s.add('belt', 54, 21, 83, 0);
w.set(55, 21, 83, B.ROCK); s.add('belt', 55, 22, 83, 0); s.add('belt', 56, 21, 83, 0);
s.add('smelter', 57, 21, 83, 0); s.add('belt', 58, 21, 83, 0); s.add('assembler', 59, 21, 83, 0); s.add('crate', 60, 21, 83, 0);
for (let i = 0; i < 30 * 120; i++) s.step(1 / 30);
assert.ok(s.made.hull > 30, `made only ${s.made.hull} hull plates in two minutes`);
assert.equal(s.list.at(-1).has.hull, s.made.hull);
console.log(`ok  a small factory works (${s.made.hull} hull plates in two minutes)`);
