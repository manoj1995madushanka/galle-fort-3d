#!/usr/bin/env node
// Downloads Galle Fort from OpenStreetMap and converts it to local metres for Three.js.
//
//   node fetch-galle-fort.mjs                 download, then convert
//   node fetch-galle-fort.mjs path/map.json   convert a file you already have
//
// Needs Node 18+. No packages. Data (c) OpenStreetMap contributors, ODbL.

import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const BBOX = { west: 80.2128, south: 6.0228, east: 80.221, north: 6.0325 }
const ORIGIN = { lat: 6.0272, lon: 80.2169 } // becomes x=0, z=0
const OUT = 'public/world/layout'

// Three.js axes: +x is east, -z is north, 1 unit is 1 metre.
const M_LAT = 110574
const M_LON = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180)
const round = (n) => Math.round(n * 100) / 100
const project = ({ lat, lon }) => [
  round((lon - ORIGIN.lon) * M_LON),
  round(-(lat - ORIGIN.lat) * M_LAT),
]

async function load() {
  if (process.argv[2]) return JSON.parse(await readFile(process.argv[2], 'utf8'))
  const url = `https://api.openstreetmap.org/api/0.6/map.json?bbox=${BBOX.west},${BBOX.south},${BBOX.east},${BBOX.north}`
  const res = await fetch(url, { headers: { 'User-Agent': 'galle-fort-3d/1.0 (one-off map download)' } })
  if (!res.ok) throw new Error(`OpenStreetMap answered ${res.status}: ${await res.text()}`)
  return res.json()
}

const data = await load()
const nodes = new Map()
const ways = new Map()
const relations = []
for (const e of data.elements) {
  if (e.type === 'node') nodes.set(e.id, e)
  else if (e.type === 'way') ways.set(e.id, e)
  else if (e.type === 'relation') relations.push(e)
}

const coords = (ids) => ids.map((id) => nodes.get(id)).filter(Boolean).map(project)
const isClosed = (ids) => ids.length > 3 && ids[0] === ids[ids.length - 1]

// Join ways that share end nodes. keepDirection matters for coastlines.
function stitch(list, keepDirection = false) {
  const pool = list.map((ids) => [...ids])
  const done = []
  while (pool.length) {
    let line = pool.pop()
    let grew = true
    while (grew && !isClosed(line)) {
      grew = false
      for (let i = 0; i < pool.length; i++) {
        const c = pool[i]
        const head = line[0]
        const tail = line[line.length - 1]
        if (c[0] === tail) line = [...line, ...c.slice(1)]
        else if (c[c.length - 1] === head) line = [...c, ...line.slice(1)]
        else if (!keepDirection && c[c.length - 1] === tail) line = [...line, ...[...c].reverse().slice(1)]
        else if (!keepDirection && c[0] === head) line = [...[...c].reverse(), ...line.slice(1)]
        else continue
        pool.splice(i, 1)
        grew = true
        break
      }
    }
    done.push(line)
  }
  return done
}

function centre(points) {
  const n = points.length || 1
  return [round(points.reduce((a, p) => a + p[0], 0) / n), round(points.reduce((a, p) => a + p[1], 0) / n)]
}

// OSM allows "6.5 m", "3;4" and so on; take the first number or null.
const num = (v) => {
  const n = parseFloat(v)
  return Number.isFinite(n) ? n : null
}
const nameOf = (t) => t['name:en'] ?? t.name ?? null

// Every tagged feature, reduced to one shape.
const features = []
for (const n of nodes.values()) {
  if (n.tags) features.push({ id: `node/${n.id}`, tags: n.tags, kind: 'point', points: [project(n)], holes: [] })
}
for (const w of ways.values()) {
  if (!w.tags) continue
  const ids = w.nodes ?? []
  features.push({ id: `way/${w.id}`, tags: w.tags, kind: isClosed(ids) ? 'ring' : 'line', points: coords(ids), holes: [] })
}
let incomplete = 0
for (const r of relations) {
  if (r.tags?.type !== 'multipolygon') continue
  const part = (role) =>
    stitch(r.members.filter((m) => m.type === 'way' && (m.role || 'outer') === role && ways.has(m.ref)).map((m) => ways.get(m.ref).nodes))
  const outers = part('outer').filter(isClosed)
  if (!outers.length) incomplete++
  const inners = part('inner').filter(isClosed).map(coords)
  outers.forEach((ids, i) =>
    features.push({
      id: `relation/${r.id}${outers.length > 1 ? `#${i}` : ''}`,
      tags: r.tags,
      kind: 'ring',
      points: coords(ids),
      holes: outers.length === 1 ? inners : [],
    }),
  )
}

const rings = features.filter((f) => f.kind === 'ring')
const LEVEL_HEIGHT = 3.5

const buildings = rings
  .filter((f) => f.tags.building && f.tags.building !== 'no')
  .map((f) => {
    const levels = num(f.tags['building:levels'])
    const height = num(f.tags.height)
    return {
      id: f.id,
      name: nameOf(f.tags),
      type: f.tags.building,
      height: height ?? (levels ?? 1) * LEVEL_HEIGHT + 1,
      heightIsGuess: height === null && levels === null,
      roof: f.tags['roof:shape'] ?? null,
      footprint: f.points,
      holes: f.holes,
      tags: f.tags,
    }
  })

const ROAD_WIDTH = { primary: 9, secondary: 8, tertiary: 7, residential: 5, unclassified: 5, living_street: 4.5, service: 3.5, pedestrian: 4, footway: 1.8, path: 1.5, steps: 2 }
const roads = features
  .filter((f) => f.kind !== 'point' && f.tags.highway)
  .map((f) => ({
    id: f.id,
    name: nameOf(f.tags),
    type: f.tags.highway,
    width: num(f.tags.width) ?? ROAD_WIDTH[f.tags.highway] ?? 4,
    area: f.tags.area === 'yes',
    path: f.points,
  }))

const WALLS = /^(city_wall|wall|retaining_wall|fence|hedge|gate)$/
const isRampart = (t) => t.barrier === 'city_wall' || /^(citywalls|fort|castle|bastion|city_gate)$/.test(t.historic ?? '')
const walls = features
  .filter((f) => f.kind !== 'point' && (WALLS.test(f.tags.barrier ?? '') || isRampart(f.tags)))
  .map((f) => ({
    id: f.id,
    name: nameOf(f.tags),
    type: isRampart(f.tags) ? 'rampart' : f.tags.barrier,
    height: num(f.tags.height),
    closed: f.kind === 'ring',
    path: f.points,
    tags: f.tags,
  }))

const areas = rings
  .filter((f) => !f.tags.building && (f.tags.landuse || f.tags.leisure || f.tags.natural || f.tags.amenity === 'parking'))
  .filter((f) => f.tags.natural !== 'coastline')
  .map((f) => ({
    id: f.id,
    name: nameOf(f.tags),
    type: f.tags.landuse ?? f.tags.leisure ?? f.tags.natural ?? f.tags.amenity,
    outline: f.points,
    holes: f.holes,
  }))

const coastline = stitch([...ways.values()].filter((w) => w.tags?.natural === 'coastline').map((w) => w.nodes), true).map((ids) => ({
  closed: isClosed(ids),
  path: coords(ids),
}))

const trees = features.filter((f) => f.kind === 'point' && f.tags.natural === 'tree').map((f) => f.points[0])

const POI_KEYS = ['historic', 'tourism', 'amenity', 'shop', 'man_made', 'office', 'leisure', 'natural']
const pois = features
  .filter((f) => nameOf(f.tags) && POI_KEYS.some((k) => f.tags[k]))
  .map((f) => {
    const key = POI_KEYS.find((k) => f.tags[k])
    return { id: f.id, name: nameOf(f.tags), nameSi: f.tags['name:si'] ?? null, category: key, type: f.tags[key], position: centre(f.points), tags: f.tags }
  })

const world = {
  name: 'Galle Fort',
  origin: ORIGIN,
  bbox: BBOX,
  axes: '+x east, -z north, 1 unit = 1 metre',
  attribution: '© OpenStreetMap contributors',
  licence: 'https://www.openstreetmap.org/copyright',
}

await mkdir(OUT, { recursive: true })
const layers = { buildings, roads, walls, areas, coastline, trees, pois }
await writeFile(join(OUT, '..', 'world.json'), JSON.stringify(world, null, 2))
for (const [name, value] of Object.entries(layers)) {
  await writeFile(join(OUT, `${name}.json`), JSON.stringify(value))
  console.log(name.padEnd(10), value.length)
}
console.log(`\nWritten to ${OUT}`)
console.log(`${buildings.filter((b) => b.heightIsGuess).length} of ${buildings.length} buildings have no height in the map; a one-storey guess was used.`)
if (incomplete) console.log(`${incomplete} multipolygons run past the download area and were skipped.`)
if (!buildings.length || !roads.length) {
  console.error('No buildings or roads found: check the input file.')
  process.exit(1)
}
