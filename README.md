# Uncle Sam Mans Sky

A sci-fi building adventure for the browser: part voxel digging, part factory automation, part planet hopping. Dig up a planet, turn it into a factory, and build your way to the next world in a rocket that wears a top hat.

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

## Controls

| Action | Keyboard and mouse | Touch |
| --- | --- | --- |
| Walk | WASD | Left thumb |
| Look | Mouse | Right thumb |
| Jump, jetpack | Space, hold | Jump, hold |
| Dig | Left button | Dig |
| Build | Right button | Build |
| Turn a machine | R | Turn |
| Drone view | V | Drone button |
| Scan for ore | F | Scan button |
| Open a machine | E | Tap it |

In the drone view, drag to lay belts. Pan with WASD, a right-button drag or two fingers, and zoom with the wheel or a pinch.

## Code

| File | What it does |
| --- | --- |
| `js/world.js` | Planet generation, block storage, and turning blocks into smooth terrain. No graphics calls. |
| `js/sim.js` | The factory: belts, machines, recipes, power, deliveries. No graphics calls. |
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
