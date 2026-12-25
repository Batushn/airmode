# The 20 maps

One file per map: `src/maps/<id>.ts`, default export `MapDef`. `src/maps/index.ts` lists them in this order (metadata eagerly, the map itself with a dynamic import).
Every map needs: a strong first view from the spawn, one clear landmark visible from everywhere, a reason to fly low AND high, 1-3 courses with a calibrated author time (autopilot, then checked by hand), 4-8 named spots, bounds that feel natural, ambience, wind that fits, a thumbnail camera, and its own light and colour mood. No two maps may be confused in a thumbnail.

| # | id | EN / TR | Kind | Size | Sky | Idea |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `proving-ground` | Proving Ground / Deneme Sahası | training | 300 m | summer_field | Mown grass airfield with a purpose built training area for all lessons: painted hover boxes, cones, ring garden, gate lane, power loop bar, dive tower, landing pads, measured 100 m strip for tuning |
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

## Checking a map

- `npx vitest run tests/map-<id>.test.ts`: validates the map and flies its courses with the bot, without a browser.
- `node tools/qa.mjs <id>` (dev server running): loads the map in the real game, flies every course at two levels with collisions and wind, prints where the bot crashes, the reference time for the medals, triangles, draw calls and download. `--write` puts the medals into the map and the list.
- `node tools/bake-light.mjs <id>`: ships the bounce light of the map as a file. Run it after changing the map: until then the light is baked while the map loads.
