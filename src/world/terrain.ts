import type { Layout, Pt } from '../data'
import { Grid, inRing, lerp, noise, segmentDistance, signedArea, smooth } from './grid'

/** Ground covers, painted from the map's areas. */
export const COVER = { sea: 0, land: 1, town: 2, grass: 3, forest: 4, beach: 5, rock: 6, paved: 7, pitch: 8, garden: 9 } as const

export const BOUNDS = { minX: -520, minZ: -700, maxX: 520, maxZ: 540 }
/** Width of the stone walk on top of the wall. It also hides the step in the terrain grid behind the wall face. */
export const WALK = 4.4

export const MAIN_GATE = { at: [-90, -333.1] as Pt, dir: [0.101, 0.9949] as Pt, half: 4.35, depth: 40, low: 5.2, high: 9 }
export const OLD_GATE = { at: [172.9, -106] as Pt, dir: [0.2179, 0.976] as Pt, half: 2.6, low: 3.8, high: 5.4 }
export const FLAG_ROCK = { x: 72, z: 386.6, r: 6, y: 10.6 }

type Control = [number, number, number]

// Heights in metres above the sea. Shaped by hand from public elevation tiles, with roofs taken off, and from two known
// figures: the Groote Kerk stands more than 12 m above the sea, and the lighthouse about 6 m above the road beside it.
const GROUND: Control[] = [
  [26, -108, 12.3], [-60, -180, 11.6], [70, -30, 9.8], [110, -75, 8.6], [170, -70, 6.2], [260, -60, 5.4], [173, -98, 5.4], [290, 40, 5],
  [250, 250, 4.7], [200, 285, 5], [70, 330, 5.8], [0, 150, 7.6], [120, 100, 6.4], [-80, 60, 9], [-175, 20, 9.6], [-60, 250, 6.6],
  [-260, -170, 15.6], [-320, -230, 13.2], [-200, -250, 12.6], [-90, -285, 9.2], [0, -280, 10.2], [-300, 0, 10.6], [-130, 180, 7.4],
  [-190, -90, 12.2], [250, -150, 5],
]
const RAMPART: Control[] = [
  [-203, -345, 15.6], [-350, -330, 14], [0, -360, 15], [-90, -335, 14.6], [40, -220, 14.2], [80, -110, 13.2], [-350, -120, 12.8],
  [-320, 20, 12], [-240, 90, 11.5], [-90, 240, 10.9], [70, 370, 10.8], [290, 300, 10.7], [290, 200, 10], [317, 30, 9.6], [325, -35, 9.6],
  [300, -100, 9.5], [265, -200, 9.2],
]
function blend(points: Control[], x: number, z: number) {
  let sum = 0
  let weight = 0
  for (const [px, pz, h] of points) {
    const w = 1 / ((x - px) ** 2 + (z - pz) ** 2 + 900) ** 1.6
    sum += w * h
    weight += w
  }
  return sum / weight
}
export const rampartTop = (x: number, z: number) => blend(RAMPART, x, z)

const COVER_OF: Record<string, number> = {
  grass: COVER.grass, park: COVER.grass, playground: COVER.grass, military: COVER.town, stadium: COVER.pitch, beach: COVER.beach,
  bare_rock: COVER.rock, forest: COVER.forest, wood: COVER.forest, parking: COVER.paved, garden: COVER.garden, brownfield: COVER.land,
  pitch: COVER.paved, cemetery: COVER.grass,
}

export interface Terrain {
  height: Grid
  cover: Grid<Uint8Array>
  /** Metres from the shore: positive on land, negative at sea. */
  shore: Grid
  /** Metres to the nearest street that carries people past a front door. */
  street: Grid
  /** 1 where there is a building. */
  built: Grid<Uint8Array>
  /** 1 where a walker cannot go. */
  blocked: Grid<Uint8Array>
  /** The masonry line, open at the old gate's warehouse. Inside is on the side of `inward`. */
  wall: Pt[]
  /** Indices of the wall segments that make up the Main Gate opening. */
  gateSegments: Set<number>
  fort: Pt[]
  inFort(x: number, z: number): boolean
  wallDistance(x: number, z: number): number
  /** Height a visitor stands at. */
  standAt(x: number, z: number): number
}

/** Position relative to a gate: metres along the road into the fort, and metres to the side. */
export function gateFrame(gate: { at: Pt; dir: Pt }, x: number, z: number): Pt {
  const dx = x - gate.at[0]
  const dz = z - gate.at[1]
  return [dx * gate.dir[0] + dz * gate.dir[1], dx * -gate.dir[1] + dz * gate.dir[0]]
}

export function fortLine(layout: Layout) {
  const raw = layout.walls.find((w) => w.type === 'rampart' && w.path.length > 50)
  if (!raw) throw new Error('The rampart line is missing from the map')
  // Flag Rock hangs off the wall by a narrow neck and is modelled on its own.
  const keep = raw.path.filter((p) => !(Math.hypot(p[0] - FLAG_ROCK.x, p[1] - FLAG_ROCK.z) < 8.5))
  const wall: Pt[] = [...keep, [258, -128]]
  // The long Dutch warehouse closes the ring, so the fort's edge runs through it.
  const fort: Pt[] = [...wall, [236, -126], [170.5, -112.5], [101.2, -99]]
  if (signedArea(fort) < 0) {
    wall.reverse()
    fort.reverse()
  }
  const gateSegments = new Set<number>()
  for (let i = 0; i + 1 < wall.length; i++) {
    const mx = (wall[i]![0] + wall[i + 1]![0]) / 2
    const mz = (wall[i]![1] + wall[i + 1]![1]) / 2
    if (Math.hypot(mx - MAIN_GATE.at[0], mz - MAIN_GATE.at[1]) < 3) gateSegments.add(i)
  }
  return { wall, fort, gateSegments }
}

/** Buildings that are really part of the walls, or towers built by hand elsewhere. */
export const NOT_HOUSES = new Set([
  'way/450192497', // Black Fort, the body of the Zwart Bastion
  'way/486180789', // Triton Bastion
  'way/450337984', // inner rampart wall, Star to Moon
  'way/449260368', // Flag Rock
])

const STREETS = /^(residential|tertiary|primary|service|pedestrian|living_street|unclassified)$/

export function buildTerrain(layout: Layout): Terrain {
  const { minX, minZ, maxX, maxZ } = BOUNDS
  const { wall, fort, gateSegments } = fortLine(layout)

  const cover = Grid.bytes(minX, minZ, maxX, maxZ, 2)
  for (const c of layout.coastline) {
    if (c.closed) cover.fill([c.path], COVER.rock)
    else {
      const a = c.path[0]!
      const b = c.path[c.path.length - 1]!
      cover.fill([[...c.path, [b[0], -5000], [a[0], -5000]]], COVER.land)
    }
  }
  const landOnly = new Grid(cover.minX, cover.minZ, cover.cell, cover.w, cover.h, cover.data.slice())
  landOnly.fill([fort], COVER.land)
  const inland = landOnly.distance((v) => v === COVER.sea)
  const offshore = landOnly.distance((v) => v !== COVER.sea)
  const shore = Grid.floats(minX, minZ, maxX, maxZ, 2)
  for (let k = 0; k < shore.data.length; k++) shore.data[k] = offshore.data[k]! > 0 ? -offshore.data[k]! : inland.data[k]!

  cover.fill([fort], COVER.town)
  const paint = (type: RegExp) => {
    for (const a of layout.areas) if (type.test(a.type) && COVER_OF[a.type] !== undefined) cover.fill([a.outline, ...a.holes], COVER_OF[a.type]!)
  }
  paint(/^(military|brownfield)$/)
  paint(/^(grass|park|playground|cemetery|stadium|garden|forest|wood)$/)
  paint(/^(beach|bare_rock|parking|pitch)$/)

  // The northern ramparts are broad earthworks, not just a wall, so their whole top is level.
  const broad = Grid.bytes(minX, minZ, maxX, maxZ, 2)
  for (const a of layout.areas) if (a.id === 'way/660881050') broad.fill([a.outline], 1)
  const fromBroad = broad.distance((v) => v === 1)

  const reef = Grid.bytes(minX, minZ, maxX, maxZ, 2)
  for (const a of layout.areas) if (a.type === 'reef') reef.fill([a.outline], 1)

  const wallDistance = (x: number, z: number) => {
    let best = Infinity
    for (let i = 0; i + 1 < wall.length; i++) best = Math.min(best, segmentDistance(x, z, wall[i]!, wall[i + 1]!))
    return best
  }
  const inFort = (x: number, z: number) => inRing(x, z, fort)
  const insideMask = Grid.bytes(minX, minZ, maxX, maxZ, 2)
  insideMask.fill([fort], 1)

  const outside = (x: number, z: number, k: number) => {
    const d = shore.data[k]!
    const type = cover.data[k]!
    if (d <= 0) {
      const depth = -0.35 + d * 0.055
      return Math.max(reef.data[k] ? Math.max(depth, -1.7 + noise(x * 0.12, z * 0.12) * 0.9) : depth, -7)
    }
    const plain = lerp(4.6, 3.4, smooth(20, 90, x)) + (noise(x * 0.02, z * 0.02) - 0.5) * 0.5
    const beach = 0.15 + d * (type === COVER.beach ? 0.09 : 0.2)
    if (type === COVER.rock || (z > -330 && x < 30) || z > -90) return Math.min(0.2 + d * 0.16 + noise(x * 0.35, z * 0.35) * 1.5, 3)
    return Math.min(plain, beach)
  }

  const height = Grid.floats(minX, minZ, maxX, maxZ, 2)
  for (let j = 0; j < height.h; j++) {
    for (let i = 0; i < height.w; i++) {
      const k = j * height.w + i
      const x = height.x(i)
      const z = height.z(j)
      const [along, side] = gateFrame(MAIN_GATE, x, z)
      if (along > -3 && along < MAIN_GATE.depth + 8 && Math.abs(side) < MAIN_GATE.half + 3) {
        height.data[k] = lerp(MAIN_GATE.low, MAIN_GATE.high, smooth(0, MAIN_GATE.depth, along))
        continue
      }
      const [oldAlong, oldSide] = gateFrame(OLD_GATE, x, z)
      if (Math.abs(oldAlong) < 15 && Math.abs(oldSide) < 6) {
        height.data[k] = lerp(OLD_GATE.low, OLD_GATE.high, smooth(-13, 13, oldAlong))
        continue
      }
      if (!insideMask.data[k]) {
        height.data[k] = outside(x, z, k)
        continue
      }
      const d = wallDistance(x, z)
      if (d < 1.5) {
        height.data[k] = 2
        continue
      }
      const top = rampartTop(x, z)
      const ground = blend(GROUND, x, z)
      const off = Math.min(Math.max(0, d - 8), fromBroad.data[k]!)
      height.data[k] = lerp(top, ground, smooth(0, 13, off)) + (off > 2 && off < 60 ? (noise(x * 0.09, z * 0.09) - 0.5) * 0.25 : 0)
    }
  }

  const built = Grid.bytes(minX, minZ, maxX, maxZ, 0.5)
  for (const b of layout.buildings) if (!NOT_HOUSES.has(b.id)) built.fill([b.footprint, ...b.holes], 1)

  const lanes = Grid.bytes(minX, minZ, maxX, maxZ, 2)
  for (const r of layout.roads) if (STREETS.test(r.type) && !r.area) lanes.stroke(r.path, 1.5, 1)
  const street = lanes.distance((v) => v === 1)

  const blocked = new Grid(built.minX, built.minZ, built.cell, built.w, built.h, built.data.slice())
  for (let i = 0; i + 1 < wall.length; i++) if (!gateSegments.has(i)) blocked.stroke([wall[i]!, wall[i + 1]!], 0.9, 1)
  const alongGate = (gate: typeof MAIN_GATE | typeof OLD_GATE, along: number, side: number): Pt => [
    gate.at[0] + gate.dir[0] * along - gate.dir[1] * side,
    gate.at[1] + gate.dir[1] * along + gate.dir[0] * side,
  ]
  // Side walls of the cutting behind the Main Gate, and the two piers of its arch.
  for (const s of [-1, 1]) {
    blocked.stroke([alongGate(MAIN_GATE, 0, s * 4.9), alongGate(MAIN_GATE, MAIN_GATE.depth - 6, s * 4.9)], 0.5, 1)
    blocked.stroke([alongGate(MAIN_GATE, 0, s * 4), alongGate(MAIN_GATE, 3, s * 4)], 0.8, 1)
  }
  // The street passes under the warehouse at the Old Gate.
  blocked.stroke([alongGate(OLD_GATE, -13, 0), alongGate(OLD_GATE, 13, 0)], OLD_GATE.half - 0.5, 0)
  for (let j = 0; j < blocked.h; j++) {
    for (let i = 0; i < blocked.w; i++) {
      const x = blocked.x(i)
      const z = blocked.z(j)
      const edge = i < 4 || j < 4 || i >= blocked.w - 4 || j >= blocked.h - 4
      if (edge || shore.at(x, z) < 0.5) blocked.data[j * blocked.w + i] = 1
    }
  }
  // Flag Rock: open the parapet, the neck and the round top, and close its rim.
  for (let z = 368; z <= 394; z += 0.5) {
    for (let x = 62; x <= 82; x += 0.5) {
      const k = blocked.index(x, z)
      const r = Math.hypot(x - FLAG_ROCK.x, z - FLAG_ROCK.z)
      const neck = Math.abs(x - 73) < 1 && z < FLAG_ROCK.z
      if (r < FLAG_ROCK.r - 0.8 || neck) blocked.data[k] = 0
      else if (z > 372.4) blocked.data[k] = 1
    }
  }

  const standAt = (x: number, z: number) => {
    if (Math.hypot(x - FLAG_ROCK.x, z - FLAG_ROCK.z) < FLAG_ROCK.r + 0.3 || (Math.abs(x - 73) < 1.7 && z > 372 && z < FLAG_ROCK.z)) return FLAG_ROCK.y
    if (!inFort(x, z)) return height.at(x, z)
    const [along, side] = gateFrame(MAIN_GATE, x, z)
    if (along > -3 && along < MAIN_GATE.depth && Math.abs(side) < MAIN_GATE.half + 0.4) return height.at(x, z)
    return wallDistance(x, z) < WALK ? rampartTop(x, z) + 0.06 : height.at(x, z)
  }

  return { height, cover, shore, street, built, blocked, wall, gateSegments, fort, inFort, wallDistance, standAt }
}

/** Keeps a walker of radius `r` out of walls, sliding along them. */
export function slide(blocked: Grid<Uint8Array>, from: Pt, to: Pt, r = 0.35): Pt {
  const free = (x: number, z: number) =>
    !blocked.near(x - r, z, 1) && !blocked.near(x + r, z, 1) && !blocked.near(x, z - r, 1) && !blocked.near(x, z + r, 1)
  if (!free(from[0], from[1])) return blocked.near(to[0], to[1], 1) ? from : to // already stuck: let them out
  if (free(to[0], to[1])) return to
  if (free(to[0], from[1])) return [to[0], from[1]]
  if (free(from[0], to[1])) return [from[0], to[1]]
  return from
}

export function nearestFree(blocked: Grid<Uint8Array>, p: Pt, reach = 30): Pt {
  const open = (x: number, z: number) => {
    for (const [dx, dz] of [[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]] as Pt[]) if (blocked.near(x + dx, z + dz, 1)) return false
    return true
  }
  for (let r = 0; r <= reach; r += 0.5) {
    const n = Math.max(1, Math.ceil(r * 6))
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2
      const x = p[0] + Math.cos(a) * r
      const z = p[1] + Math.sin(a) * r
      if (open(x, z)) return [x, z]
    }
  }
  return p
}

