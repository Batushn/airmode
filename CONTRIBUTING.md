# Contributing

Bug reports, maps, drone presets, translations and code are welcome. English or Turkish, both are fine. Translations live in `src/locales/<lang>.json`, keyed by the English text; a native speaker fixing a wording there is very welcome.

**Something flies wrong?** Attach a blackbox log (Results or Pause > Blackbox > Export) and the drone code from the workshop. Say what a real quad does
in the same situation. A link to a measurement beats an opinion.

**Maps.** Build it in the map designer and choose “Put it into the game”: it saves the map and its pictures and tells you where they go (`src/maps/community/`, then `npm run gen`). Open a pull request, or an issue with the file. A map in the game needs a strong first view,
one landmark that is visible from everywhere, and at least one course that the bot can finish.

**Code.**

1. Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): conventions, module borders and budgets.
2. `npm run gen && npm run sim && npm run dev`. Every module has a page under `/dev/` that shows it alone.
3. Parameters live in `schema/params.mjs`. Never edit the generated tables.
4. The physics crates have no dependencies, no `std::time` and no randomness outside `am_core::Rng`: the same input must give the same flight.
5. `npm run sim:test`, `npx tsc --noEmit` and `npm test` have to pass.
6. A change of the physics comes with a test against a published measurement, and with an update of [docs/PHYSICS.md](docs/PHYSICS.md).

**Assets.** CC0 only, added through `tools/assets/catalog.mjs`. No real brands, logos or trademarks.

By contributing you agree that your work is published under GPL-3.0-or-later.
