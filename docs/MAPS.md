# The 20 maps

<!-- pace: removed before the release -->
## Before you start: claim and pace (read this first, it overrides the brief you got)

- **Claim.** Look at `.cache/maps/<id>.claim`. No file: write `in progress` into it and build the map. `in progress`: another designer is on it, do nothing and return the word `taken` at once. `done`: it is built; act as a fresh pair of eyes for at most 15 minutes: one load with 6 views, one bot flight, fix the two or three worst things, return a short report. When your own map is finished write `done` into the claim.
- **Pace.** The release is this morning, all maps must exist by 07:00. Finish a map in about 40 minutes: plan well on paper, at most 6 page loads, pictures at 1280x720 with 6 to 8 views each, `--quality 80`. Every load costs a minute of the whole machine, so check geometry, courses and budgets in node or vitest first. Working and good looking beats perfect; no long parameter studies.
- **Fly it without a browser first**: the headless bot (see `src/game/bot-flight.ts`, how `tests/game-autopilot.test.ts` and other maps use it) finds broken courses in seconds.
- **Last check in the real game**: `nohup node tools/qa.mjs <id> > .cache/qa/<id>.log 2>&1 &` (2 to 5 minutes, one browser slot; then read the log). It flies every course at two levels with collisions and wind, prints where the bot crashes, the reference time for the medals, triangles, draw calls and download, and leaves pictures `.cache/qa/<id>.jpg` and `<id>-chase.jpg`. Level 0.6 must finish without a crash on every course; 0.85 may crash. `--write` puts the medals into your map and the list. Use it instead of checks of your own.
- **Do not bake light offline** and do not copy the bake scripts of red-canyon or whoop-house: after all maps are finished the lead ships the light of every map with `tools/bake-light.mjs`. The CPU is needed for the browsers.
- One vitest run at a time per person, only your own test file (`npx vitest run tests/map-<id>.test.ts`), and never the whole suite.
- Download: up to 45 MB is fine for now. Another engineer brings all maps down at once (smaller mips, shared textures), so do not spend time on it.
- Do not regenerate or re-encode assets, use what `public/assets/manifest.json` has.
- Default drones of race courses: `race-5`, freestyle `vanta-5-freestyle`, whoop maps `whoop-65` or `whoop-75`. Their thrust is being corrected (about 10 to 15 % less for 5 inch), so leave some margin and write the bot call you used into your report; medals are recalculated for all maps at the end.

One file per map: `src/maps/<id>.ts`, default export `MapDef`. `src/maps/index.ts` lists them in this order (metadata eagerly, the map itself with a dynamic import).
Every map needs: a strong first view from the spawn, one clear landmark visible from everywhere, a reason to fly low AND high, 1-3 courses with a calibrated author time (autopilot, then checked by hand), 4-8 named spots, bounds that feel natural, ambience, wind that fits, a thumbnail camera, and its own light and colour mood. No two maps may be confused in a thumbnail.

| # | id | EN / TR | Kind | Size | Sky | Idea |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `proving-ground` | Proving Ground / Deneme Sahası | training | 300 m | clear_morning | Mown grass airfield with a purpose built training area for all lessons: painted hover boxes, cones, ring garden, gate lane, power loop bar, dive tower, landing pads, measured 100 m strip for tuning |
| 2 | `meadow-gp` | Meadow GP / Çayır GP | race | 250 m | noon_clouds | Club race day on a summer meadow: 5x5 gates, flags, pilot tents, nets, wind sock, parked vans, tree line |
| 3 | `bando-9` | Bando 9 / Bando 9 | freestyle | 250 m | overcast | Derelict three-storey concrete factory with open window rows, lift shaft, collapsed slab, chimney, overgrown yard, puddles |
| 4 | `container-port` | Container Port / Konteyner Limanı | freestyle | 500 m | industrial_sunset | Canyon streets between container stacks, two ship-to-shore cranes to dive, quay with ship, wet asphalt |
| 5 | `pine-run` | Pine Run / Çam Koşusu | race | 350 m | misty | Dense pine forest, sun shafts in haze, single-track trail with small wooden gates, logs, stream, clearing with a cabin |
| 6 | `alpine-dive` | Alpine Dive / Alp Dalışı | cinematic | 1600 m | high_clouds | Snow-capped ridge with 500 m of vertical, couloirs to surf, alpine hut, cable car pylons, frozen tarn; terrain hugging dives |
| 7 | `red-canyon` | Red Canyon / Kızıl Kanyon | freestyle | 900 m | desert | Sandstone canyon with arches, slot section, mesa top, river bed, old railway trestle bridge across |
| 8 | `night-circuit` | Night Circuit / Gece Pisti | race | 180 m | night | Stadium under floodlights, LED gates, truss arches, stands with crowd, big screen, dark sky; the esports track |
| 9 | `warehouse-12` | Warehouse 12 / Depo 12 | indoor | 110 m | overcast (skylights) | Racking aisles, mezzanine, conveyor, loading docks, forklift, skylight beams, tape gates |
| 10 | `highrise-site` | High-rise Site / Gökdelen Şantiyesi | freestyle | 250 m | golden_hour | Bare concrete skeleton of a 14-storey tower with scaffolding, tower crane, formwork, hoarding, city skyline behind |
| 11 | `lighthouse-cape` | Lighthouse Cape / Fener Burnu | cinematic | 900 m | sunset | Grass-topped sea cliffs, lighthouse, surf, sea stack with a hole, stone walls, fishing hut |
| 12 | `iron-bridge` | Iron Bridge / Demir Köprü | freestyle | 900 m | dawn | Long suspension bridge over a foggy strait: cable surfing, tower gaps, under-deck truss, ferry below |
| 13 | `parkade` | Parkade / Kat Otoparkı | freestyle | 160 m | dusk | Five-level parking garage with ramps, light wells and rooftop, neon signs across the street, wet floor reflections |
| 14 | `skate-plaza` | Skate Plaza / Kaykay Meydanı | freestyle | 180 m | summer_field | Concrete skatepark with bowls and half-pipes, basketball court, graffiti walls, plane trees, tramway arches |
| 15 | `wind-farm` | Wind Farm / Rüzgâr Çiftliği | cinematic | 1400 m | golden_hour | Rolling wheat hills with turning turbines (time the blade gap), farmhouse, hay bales, gravel roads |
| 16 | `quarry` | Quarry / Taş Ocağı | freestyle | 500 m | clear_morning | Terraced limestone pit with a turquoise pool, conveyors, crusher building, excavators, dump trucks |
| 17 | `whoop-house` | Whoop House / Whoop Evi | indoor | 16 m | indoor_day | Furnished two-storey flat for tiny whoops: living room, kitchen, stairs, bedroom, bathroom, gaps under chairs and through shelves, whoop gates |
| 18 | `office-hours` | After Hours / Mesai Sonrası | indoor | 32 m | indoor_night | Open-plan office at night: cubicles, meeting box of glass, server room with LEDs, ceiling void, printers, whoop race |
| 19 | `rooftops` | Rooftops / Çatılar | freestyle | 500 m | night (blue hour dusk_2 variant if better) | Downtown roofs, helipad, billboards, AC units, water tanks, 90 m street canyon dives, traffic lights below |
| 20 | `cold-towers` | Cold Towers / Soğuk Kuleler | freestyle | 700 m | snow | Abandoned power station in snow: three cooling towers to dive through, turbine hall, pipe bridges, coal conveyor, rail yard |

Course conventions: 5 inch race gates 1.5-2.1 m, freestyle gaps 1.5-4 m, whoop gaps 0.3-0.7 m, whoop maps are built at real scale. Lap length 20-45 s for 5 inch, 12-25 s for whoops.
