# Galle Fort 3D

Walk Galle Fort, Sri Lanka, in the browser. The streets, buildings, ramparts, bastions and coastline come from OpenStreetMap; the stories, passport and guided walk are for people planning a visit.

## Run it

```sh
npm install
npm run dev
```

`npm test` runs the checks, `npm run build` makes the site in `dist/`.

## The map

`data/galle-fort.osm.json` is an OpenStreetMap export with contributor names removed. `npm run world` turns it into local metres in `public/world/layout/` (+x is east, -z is north, 1 unit is 1 metre). To pull a fresh map, run `node scripts/fetch-galle-fort.mjs` with no arguments.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the Open Database Licence.
