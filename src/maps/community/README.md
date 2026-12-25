# Community maps

Put the file that the map designer exports here as `<name-of-the-map>.json` (small letters, digits, dashes; the name is the id of the map).
Its two pictures, `<name-of-the-map>.webp` (1600 x 900) and `<name-of-the-map>-s.webp` (480 x 270), go to `public/assets/maps/`.
“Put it into the game” in the designer saves all three with the right names.

Run `npm run gen` once. It writes `list.ts`, which brings every file of this folder into the menu. Nothing in it is edited by hand.

Before you open a pull request: the start looks good, the bot finishes every course, medals are set from its run, and the map budget in the designer is green.
