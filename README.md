# Uncle Sam Mans Sky

A sci-fi building adventure for the browser: part voxel digging, part factory automation, part planet hopping. Dig up a planet, turn it into a factory, and build your way to the next world. You play Sam. Your little brother is coming too.

![Title screen](docs/title.jpg)

## Play

There is nothing to install or build. The game is plain JavaScript modules, so it needs a web server instead of opening the file directly:

```
python -m http.server 8000
```

Then open http://localhost:8000. It needs a browser with WebGL 2, on a computer or a phone.

## How it works

1. **Dig** by hand for rock and ore.
2. **Send up the drone** and place drills, belts, smelters and assemblers from above. Dragging a belt from machine to machine turns everything to face the right way.
3. **Feed the ship.** Parts on the launch list fill the rocket. Anything extra goes to your pack.
4. **Launch** to a new generated planet with its own terrain, gravity, sun and wind.
5. **The factory you leave keeps running.** Whatever it was delivering arrives on every later planet, once a minute.

Three relics on each planet unlock new machines and upgrades.

![Building from the drone](docs/drone.jpg)

## The little brother

He is eight, he is called Tater, and he never stops moving. He walks too close, runs into you, asks questions without waiting for the answer, and wants to borrow your digger, scanner, jetpack and drone.

![Tater handing over a rock](docs/brother.jpg)

- Send him to find rocks and he comes back about 15 seconds later with a rock.
- Say yes to a loan and he runs off with your tool for a while. He sometimes comes back with rock and ore.
- Say no and he keeps asking. Say nothing and he may just take it.
- A snack made of fiber buys about a minute of quiet.
- Yell at him a few times and he thinks clearly for half a minute, with advice about your factory that is actually true.

You can rename him or leave him at home from the menu.

## After dark

Every night an alien walks in, covers your machines in goo and helps itself to your pack. Your digger only tickles it. Yell at Tater until he goes into Duty Mode, turns into a beast and sends it into orbit. The menu can switch the monster off.

![Duty Mode](docs/night.jpg)

## Controls

| Action | Keyboard and mouse | Touch |
| --- | --- | --- |
| Walk | E S D F | Left thumb |
| Look | Mouse | Right thumb |
| Jump, jetpack | Space, hold | Jump, hold |
| Dig | Left button | Dig |
| Build | Right button | Build |
| Turn a machine | T | Turn |
| Drone view | V | Drone button |
| Scan for ore | G | Scan button |
| Open a machine, talk to your brother | R | Tap it |
| Answer your brother | Y or N | Buttons |
| Yell at your brother | Q | From his panel, or the Duty Mode button at night |
| Send him for rocks | A | From his panel |
| Cancel, close | W or Esc | |
| Menu | M or Esc | Menu button |

All the keys are in one table, `CTRL`, near the top of `js/main.js`. The menu has a Light graphics setting for phones and older computers.

In the drone view, drag to lay belts. Pan with E S D F, a right-button drag or two fingers, and zoom with the wheel or a pinch.

## Code

| File | What it does |
| --- | --- |
| `js/world.js` | Planet generation, block storage, and turning blocks into smooth terrain. No graphics calls. |
| `js/sim.js` | The factory: belts, machines, recipes, power, deliveries. No graphics calls. |
| `js/brother.js` | The little brother: movement, moods, borrowing, errands, and everything he says. |
| `js/tater.js` | His body: the mesh, a 15-bone skeleton, and a walk that plants his feet on the drawn ground. |
| `js/night.js` | The night raid, Duty Mode and the fight. |
| `js/monsters.js` | The beast and the alien. |
| `js/models.js` | Every model, built in code. There are no asset files. |
| `js/render.js` | WebGL 2 renderer and shaders. |
| `js/audio.js` | Synthesised sound. |
| `js/main.js` | Game state, controls, camera and interface. |

`world.js` and `sim.js` have no browser dependencies, so they run under Node and could be ported to another engine on their own.

Two things worth knowing before changing them:

- The rules run on whole blocks. The smooth ground is only how it is drawn: each corner slides to the average of the surface around it, and stays on the grid under machines.
- Planets are generated from a seed, and saves store only what the player changed. Reordering the random calls in `world.js` would break existing saves.

## Tests

```
node tests/sim.test.mjs
```

Checks that planets generate the same way every time, that the world wraps without a seam, and that a small factory produces parts.
