# Galle Fort 3D

Walk Galle Fort, Sri Lanka, in the browser: **https://manoj1995madushanka.github.io/galle-fort-3d/**

![Galle Fort from the air, with landmark names](docs/screenshot.jpg)

The streets, buildings, ramparts, bastions and coastline come from OpenStreetMap; the stories, passport and guided walk are for people planning a visit.

## Run it

```sh
npm install
npm run dev
```

`npm test` runs the checks, `npm run build` makes the site in `dist/`. Every push to `main` is tested and published to GitHub Pages.

## What is in it

- A guided walk of 21 stops, each with a short story, a tip and a source, and a passport to stamp.
- Walking, running and flying, by keyboard, mouse or touch.
- A map with sights and places to eat, stay and shop. Pick one and it walks you there.
- Morning, midday, sunset and night, with the sun in its real direction. The clock tower shows the time in Galle.
- Postcards made from whatever you are looking at.
- Links straight to a place and time, such as `?at=lighthouse&time=sunset`.

Everything in the 3D view and every sound is made in code. There are no models, photos or recordings to download.

## How true is it?

Street lines, walls and building outlines are from the map. Most building heights are missing there and are guessed, as are colours, windows and doors. The landmarks are modelled by hand and the ground is shaped by hand.

## Where things are

| Folder | What it does |
| --- | --- |
| `src/content` | The stops, their stories and the street names |
| `src/world` | Terrain, walls, houses, landmarks, sky, sea, plants, route finding |
| `src/play` | Moving about, the trail, passport, sound, postcards |
| `src/ui` | Panels, map, stamps, labels, styles |

## The map

`data/galle-fort.osm.json` is an OpenStreetMap export with contributor names removed. `npm run world` turns it into local metres in `public/world/layout/` (+x is east, -z is north, 1 unit is 1 metre). To pull a fresh map, run `node scripts/fetch-galle-fort.mjs` with no arguments.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the Open Database Licence.

## Licence

The code is under the [MIT licence](LICENSE). The map data in `data/` and `public/world/` is not: it belongs to OpenStreetMap contributors and stays under the [Open Database Licence](https://opendatacommons.org/licenses/odbl/1-0/).
