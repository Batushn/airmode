<h1 align="center">AIRMODE</h1>

<p align="center">
An open-source acro FPV drone simulator that runs in the browser.<br>
Rust and WebAssembly for the physics, WebGL2 for the picture. No install, no account.
</p>

<p align="center">
<a href="https://batushn.github.io/airmode/"><b>Fly now</b></a> ·
<a href="README.tr.md">Türkçe</a> ·
<a href="docs/PHYSICS.md">How real is the physics?</a> ·
<a href="CONTRIBUTING.md">Contribute</a>
</p>

![AIRMODE](docs/img/hero.jpg)

<table>
<tr>
<td width="50%"><img src="docs/img/gap-loop.gif" alt="Power loop through a sea arch, Lighthouse Cape" width="100%"><br><sub>Power loop through a sea arch, Lighthouse Cape</sub></td>
<td width="50%"><img src="docs/img/canyon-dive.gif" alt="Dive between the towers, Rooftops" width="100%"><br><sub>Dive between the towers, Rooftops</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/img/power-loop.gif" alt="Power loop through a ring, Iron Bridge" width="100%"><br><sub>Power loop through a ring, Iron Bridge</sub></td>
<td width="50%"><img src="docs/img/race.gif" alt="Racing the pack, Night Circuit" width="100%"><br><sub>Racing the pack, Night Circuit</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/img/slowmo-spin.gif" alt="Replay in slow motion, any camera" width="100%"><br><sub>Replay in slow motion, any camera</sub></td>
<td width="50%"><img src="docs/img/workshop.gif" alt="Build your quad in the workshop" width="100%"><br><sub>Build your quad in the workshop</sub></td>
</tr>
</table>

## What it is

AIRMODE is made for practice. The drone in it is a motor, propeller, battery and frame model checked against thrust-stand tables, and it is
flown by a port of the Betaflight control loop, so your rates, PIDs and filters do here what they do on the bench. Paste the `diff` of your real
quad, plug in your radio over USB, and work on the thing you crashed last weekend.

- **Physics**: 8 kHz loop, blade element propellers with inflow, propwash, vortex ring state, ground effect, battery sag, motor heat, prop damage.
  [docs/PHYSICS.md](docs/PHYSICS.md) lists every model, its source and where it misses the measured data.
- **Flight controller**: Betaflight 2026.12 rates, PID, feedforward, I-term relax, dynamic notch, RPM filter, TPA, airmode, turtle mode, launch
  control, failsafe, angle, horizon, altitude and position hold. Compared value by value with the original C code.
- **Workshop**: build a quad from frames, motors, props, packs, ESCs, cameras and antennas. Weight, inertia, thrust, hover time and compatibility are
  computed, not made up. 14 ready builds from a 27 g whoop to a 10 inch lifter.
- **Tuning**: every value a tuner expects, live in flight, with a step response bench, CLI import and export, and a blackbox viewer with spectrum and
  advice.
- **Training**: 59 lessons from the first hover to matty flips, with a demonstration that shows the sticks, and feedback that says what went wrong. A short plan for every day and a stick exercise for the radio on your desk.
- **29 maps**: race tracks, bandos, a port, a canyon, mountains, a whoop house at real scale, six real places in Türkiye (İzmir Clock Tower, Ephesus, Galata Tower, Cappadocia, Pamukkale and Sümela) and three more in Europe: Strasbourg, Lisbon and Cascais.
- **Online**: open a room, send the link or let everybody see it in the list, and race or fly freely with up to 8 pilots, on your own maps too. No
  account and no game server: the browsers connect to each other.
- **Map designer**: terrain, objects, courses, light and weather. Share a map as a link or a file.
- **Race, freestyle, ghosts, replays**, OSD layout editor, in 12 languages: English, German, Spanish, French, Italian, Polish, Portuguese, Turkish, Russian, Japanese, Korean and Chinese.

![The 29 maps](docs/img/maps.jpg)

![Building and tuning a drone](docs/img/workshop.jpg)

## Controls

| | |
| --- | --- |
| **Radio** | Connect it over USB as a joystick (EdgeTX, OpenTX and most toy radios) and follow the calibration. This is how it is meant to be flown. |
| **Gamepad** | Works after a one-minute setup. |
| **Keyboard** | For looking around. `W A S D` throttle and yaw, arrows pitch and roll, `Space` arm, `R` reset, `Esc` menu. In Angle the throttle returns to hover when you let go, in Acro it stays where you left it, as on a radio. |
| **Phone** | Two touch sticks. Held sideways the flight takes the whole screen (Android); on an iPhone, add AIRMODE to the home screen for that. |

Chromium based browsers have the lowest input latency. A dedicated GPU is good to have, the *low* preset is made for integrated ones.

### Frame rate on weaker machines

- **FSR 1.** Below 100 % resolution the scene, its effects and the goggles are drawn smaller and enlarged with AMD's FSR 1 (edge adaptive
  upscaling, then sharpening). Settings, Graphics, *Enlarging* switches back to a plain stretch.
- **Automatic resolution** lowers that size within a second when the target frame rate is missed. Eight seconds below 20 fps lower the
  preset by one step, and the game says so.
- **Phones and tablets** are recognised and get their own presets: at most 1 to 2.8 million pixels, 60 to 80 % of them drawn, no MSAA,
  60 fps at most, 30 in the menus. The screen stays on while flying.
- **When the graphics driver crashes** the page reloads with one step less. When the browser has blocked the graphics card, the start
  screen explains why and offers a *safe mode* with the lowest settings (`?safe=1`) and a text to copy for a report.

- **Even frames.** The eye adaptation measures the picture without making the page wait for the graphics card, and draws that have
  nothing in view are left out before three.js prepares them. Same picture, fewer late frames on a busy card, maps load faster.

DLSS cannot work in a browser: it needs NVIDIA's driver library, which no web page can reach.

## Flying with others

*Online* in the menu shows the open rooms and opens your own. The host picks the map and starts, everybody flies in the own browser, so the sticks
feel the same as alone. Worth knowing:

- The room lives in the browser of the host. It closes when the host leaves, and the host's connection should be the best one.
- The browsers talk to each other directly. The host and the pilots in a room can see each other's IP address, as in any peer to peer game. Only
  open or join rooms with that in mind.
- Finding each other goes through public Nostr relays. Addresses are sent encrypted. A listed room shows its name, map and code to everybody.
- There is no relay for the traffic itself, so some mobile and company networks cannot connect to each other. Another host usually helps.
- Drones do not collide, and times are taken as each browser reports them.

## Anonymous statistics

The site at batushn.github.io counts how the game is used, to see what to improve: which maps and modes are flown and for how long, crashes and
race times, frame rate and graphics settings next to the name of the graphics chip, which controllers connect, how long maps take to load and
which errors happen. It never sends your pilot name, room codes, your own maps or drones, or anything stored in the browser to recognise you
again. The server ([Aptabase](https://aptabase.com), run by the project) reads the country from the request and does not keep the IP address.

Switch it off under *Settings, Data*. It is off by itself when the browser sends Global Privacy Control or Do Not Track, and builds of your own
send nothing: the server is only set in the deploy workflow (`STATS_HOST` and `STATS_KEY` secrets). The code is in
[src/game/stats.ts](src/game/stats.ts).

Found a bug or have an idea? The *Feedback* button on the main screen and in the pause menu sends it without an account, with the technical
details shown before they go, or opens a prefilled [GitHub issue](https://github.com/Batushn/airmode/issues/new/choose) if you want an answer.

## Build it yourself

Needs Node 22 or newer and Rust with the `wasm32-unknown-unknown` target.

```
npm ci
npm run gen     # tables shared by Rust and TypeScript
npm run sim     # physics to public/airmode_sim.wasm
npm run dev
```

`npm test` runs the TypeScript tests, `npm run sim:test` the physics tests, `npm run build` writes the site to `dist/`.

| Folder | |
| --- | --- |
| `sim/` | Rust workspace: flight controller, vehicle, collision and light baking, terrain, WebAssembly interface |
| `schema/params.mjs` | Every parameter of the simulation, the source of the generated tables |
| `src/` | Engine, world, workshop, game, editor and interface |
| `dev/` | Viewer pages for single parts of the game |
| `docs/` | [Architecture](docs/ARCHITECTURE.md), [physics](docs/PHYSICS.md), [assets](docs/ASSETS.md), [maps](docs/MAPS.md) |

## Limits worth knowing

A simulator is a model. AIRMODE does not claim to be identical to your quad. Against 104 rows of published thrust-stand tables the RMS error is
3.4 % for rpm, 8.7 % for current and 7.2 % for thrust, and the worst thrust row is 24 % off. Frames do not flex, wakes do not know walls, and whoops
fly a little too long at part throttle. [docs/PHYSICS.md](docs/PHYSICS.md) says so in detail. Report what feels wrong with a blackbox log, that is the
most useful bug report there is.

## Licence and credits

Code: [GPL-3.0-or-later](LICENSE). The flight controller is derived from [Betaflight](https://github.com/betaflight/betaflight) and its
contributors. Textures, skies and scanned models are CC0 from [Poly Haven](https://polyhaven.com), listed in [docs/ASSETS.md](docs/ASSETS.md).
AIRMODE is not affiliated with Betaflight or with any manufacturer. Brands inside the game are invented.
