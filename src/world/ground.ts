import * as THREE from 'three'
import type { Layout, Pt } from '../data'
import { Grid, clamp, inRing, lerp, noise, smooth } from './grid'
import { Mesher, Tiles, rgb, type V } from './mesher'
import { BOUNDS, COVER, FLAG_ROCK, MAIN_GATE, WALK, rampartTop, type Terrain } from './terrain'
import type { Materials } from './textures'

const COLORS: Record<number, readonly [number, number, number]> = {
  [COVER.sea]: rgb(0xb7a888),
  [COVER.land]: rgb(0x93946a),
  [COVER.town]: rgb(0xb3a488),
  [COVER.grass]: rgb(0x7c9a45),
  [COVER.forest]: rgb(0x5a7238),
  [COVER.beach]: rgb(0xe0cb9c),
  [COVER.rock]: rgb(0x77706a),
  [COVER.paved]: rgb(0xa5a199),
  [COVER.pitch]: rgb(0x6fa548),
  [COVER.garden]: rgb(0x6f9142),
}

/** The land surface, cut into tiles. Deep sea bed is left out. */
export function groundMesh(t: Terrain, m: Materials) {
  const group = new THREE.Group()
  const { height: H, cover } = t
  const colors = new Float32Array(H.data.length * 3)
  for (let j = 0; j < H.h; j++) {
    for (let i = 0; i < H.w; i++) {
      const k = j * H.w + i
      const x = H.x(i)
      const z = H.z(j)
      const type = cover.data[k]!
      let c = COLORS[type]!
      let [r, g, b] = c
      const n = noise(x * 0.07, z * 0.07) * 0.6 + noise(x * 0.31, z * 0.31) * 0.4
      if (type === COVER.town) {
        // Gardens and weeds away from the streets.
        const green = smooth(5, 12, t.street.data[k]!) * smooth(0.35, 0.65, n) * 0.75
        c = COLORS[COVER.garden]!
        r = lerp(r, c[0], green)
        g = lerp(g, c[1], green)
        b = lerp(b, c[2], green)
      }
      if (type === COVER.grass || type === COVER.pitch || type === COVER.garden) {
        const dry = smooth(0.5, 0.8, n) * (type === COVER.pitch ? 0.12 : 0.4)
        r = lerp(r, 0.44, dry)
        g = lerp(g, 0.38, dry)
        b = lerp(b, 0.17, dry)
        if (type === COVER.pitch) {
          const mown = Math.floor((x * 0.96 + z * 0.27) / 9) & 1 ? 1.07 : 0.95
          r *= mown
          g *= mown
          b *= mown
        }
      }
      const wet = smooth(0.7, -0.2, H.data[k]!) * 0.45
      const shade = (0.86 + n * 0.28) * (1 - wet)
      colors[k * 3] = r * shade
      colors[k * 3 + 1] = g * shade
      colors[k * 3 + 2] = b * shade
    }
  }
  const S = 60
  for (let tj = 0; tj + 1 < H.h; tj += S) {
    for (let ti = 0; ti + 1 < H.w; ti += S) {
      const w = Math.min(S, H.w - 1 - ti) + 1
      const h = Math.min(S, H.h - 1 - tj) + 1
      const pos = new Float32Array(w * h * 3)
      const nor = new Float32Array(w * h * 3)
      const col = new Float32Array(w * h * 3)
      const uv = new Float32Array(w * h * 2)
      let peak = -Infinity
      for (let j = 0; j < h; j++) {
        for (let i = 0; i < w; i++) {
          const gi = ti + i
          const gj = tj + j
          const k = gj * H.w + gi
          const q = j * w + i
          const y = H.data[k]!
          peak = Math.max(peak, y)
          pos.set([H.x(gi), y, H.z(gj)], q * 3)
          uv.set([H.x(gi), H.z(gj)], q * 2)
          col.set(colors.subarray(k * 3, k * 3 + 3), q * 3)
          const dx = H.data[Math.max(k - 1, gj * H.w)]! - H.data[Math.min(k + 1, gj * H.w + H.w - 1)]!
          const dz = H.data[gj ? k - H.w : k]! - H.data[gj + 1 < H.h ? k + H.w : k]!
          const l = Math.hypot(dx, 4, dz)
          nor.set([dx / l, 4 / l, dz / l], q * 3)
        }
      }
      if (peak < -2.5) continue
      const idx: number[] = []
      for (let j = 0; j + 1 < h; j++) {
        for (let i = 0; i + 1 < w; i++) {
          const q = j * w + i
          idx.push(q, q + w, q + 1, q + 1, q + w, q + w + 1)
        }
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
      g.setAttribute('color', new THREE.BufferAttribute(col, 3))
      g.setIndex(idx)
      const mesh = new THREE.Mesh(g, m.ground)
      mesh.receiveShadow = true
      group.add(mesh)
    }
  }
  return group
}

/** The country beyond the detailed map: a low plain with the town's haze over it, and the Rumassala headland across the bay. */
export function farLand(layout: Layout, m: Materials, rnd: () => number) {
  const group = new THREE.Group()
  const coast = layout.coastline.find((c) => !c.closed)!.path
  const { minX, maxX, minZ } = BOUNDS
  const west = coast.filter((_, i) => i < coast.findIndex((q) => q[0] > minX))
  const lastInside = coast.findLastIndex((p) => p[0] < maxX)
  const east = coast.slice(lastInside + 1)
  const plain = new Mesher().tint(rgb(0x7d8a5a))
  const at = (x: number): Pt => [x, minZ]
  plain.flat([...west, [minX, west.at(-1)![1]], at(minX), at(maxX), [maxX, east[0]![1]], ...east, [2846, -5200], [-4081, -5200]], [], 2.4)
  group.add(plain.mesh(m.ground, false))

  // Roofs of modern Galle, scattered along the shore road.
  const house = new Mesher().tint(rgb(0xece6d8)).box(-4, 0, -3, 4, 3.6, 3)
  house.tint(rgb(0xa8604a)).quad([-4.5, 3.5, 3.5], [4.5, 3.5, 3.5], [2, 5.6, 0], [-2, 5.6, 0]).quad([4.5, 3.5, -3.5], [-4.5, 3.5, -3.5], [-2, 5.6, 0], [2, 5.6, 0])
  house.quad([4.5, 3.5, 3.5], [4.5, 3.5, -3.5], [2, 5.6, 0], [2, 5.6, 0]).quad([-4.5, 3.5, -3.5], [-4.5, 3.5, 3.5], [-2, 5.6, 0], [-2, 5.6, 0])
  const land: Pt[] = [...coast, [2846, -5200], [-4081, -5200]]
  const spots: Pt[] = []
  for (let i = 0; i < 2600 && spots.length < 900; i++) {
    const p: Pt = [-1700 + rnd() * 3700, minZ - 14 - rnd() ** 1.8 * 1200]
    if (inRing(p[0], p[1], land)) spots.push(p)
  }
  const town = new THREE.InstancedMesh(house.geometry(), m.plain, spots.length)
  const o = new THREE.Object3D()
  const c = new THREE.Color()
  spots.forEach(([x, z], i) => {
    o.position.set(x, 2.2, z)
    o.rotation.y = Math.round(rnd() * 4) * 0.785 + 0.2
    o.scale.set(1 + rnd() * 1.1, 0.9 + (rnd() < 0.25 ? 1.3 : rnd() * 0.5), 1 + rnd() * 0.9)
    o.updateMatrix()
    town.setMatrixAt(i, o.matrix)
    town.setColorAt(i, c.setScalar(0.75 + rnd() * 0.35))
  })
  group.add(town)

  const hill = (cx: number, cz: number, rx: number, rz: number, top: number, color: number) => {
    const g = new THREE.SphereGeometry(1, 40, 14, 0, Math.PI * 2, 0, Math.PI / 2)
    const p = g.attributes.position as THREE.BufferAttribute
    const col = new Float32Array(p.count * 3)
    const c = rgb(color)
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i)
      const z = p.getZ(i)
      const n = 0.7 + noise(x * 5 + cx, z * 5) * 0.6
      p.setXYZ(i, cx + x * rx * (0.8 + n * 0.2), p.getY(i) ** 1.5 * top * n - 1, cz + z * rz * (0.8 + n * 0.2))
      col.set(c.map((v) => v * (0.75 + n * 0.3)), i * 3)
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    g.computeVertexNormals()
    group.add(new THREE.Mesh(g, m.ground))
  }
  hill(2500, 1500, 620, 760, 62, 0x4f6b35) // Rumassala
  hill(1700, -1500, 900, 600, 46, 0x567043)
  hill(-300, -3300, 1700, 900, 70, 0x5b7550)
  hill(-2600, -3500, 1300, 700, 60, 0x5b7550)
  return group
}

const PAVED_IN_FORT = rgb(0xb9ada0)
const ASPHALT = rgb(0x6d6c6c)
const GRAVEL = rgb(0xc1a983)

export function roadMesh(layout: Layout, t: Terrain, m: Materials) {
  const group = new THREE.Group()
  const paving = new Tiles()
  const asphalt = new Tiles()
  const dirt = new Tiles()
  const order: Record<string, number> = { path: 0, footway: 1, steps: 1, track: 1, service: 2, pedestrian: 3, residential: 4, tertiary: 5, primary: 6, trunk: 7 }
  for (const road of [...layout.roads].sort((a, b) => (order[a.type] ?? 0) - (order[b.type] ?? 0))) {
    const mid = road.path[road.path.length >> 1]!
    if (road.path.every((p) => Math.abs(p[0]) > 519 || p[1] < -699)) continue
    if (road.area) continue
    const inside = t.inFort(mid[0], mid[1])
    const walkway = /^(path|footway|steps|track)$/.test(road.type)
    // On top of the ramparts the wall's own walk is the path.
    if (inside && walkway && road.path.every((p) => t.wallDistance(p[0], p[1]) < WALK)) continue
    const tiles = walkway ? dirt : inside ? paving : asphalt
    const color = walkway ? GRAVEL : inside ? PAVED_IN_FORT : ASPHALT
    // The ground is steepest at the Main Gate, where the road needs more clearance over it.
    const lift = 0.05 + (order[road.type] ?? 0) * 0.012
    const line = resample(road.path, 2.5).filter((p) => p[0] > -516 && p[0] < 516 && p[1] > -696)
    if (line.length < 2) continue
    ribbon(line, walkway ? Math.min(road.width, 1.8) : road.width, (x, z) => t.height.at(x, z) + lift + (Math.hypot(x - MAIN_GATE.at[0], z - MAIN_GATE.at[1]) < 24 ? 0.16 : 0), (x, z) => tiles.at(x, z).tint(color))
  }
  paving.addTo(group, m.paving, false)
  asphalt.addTo(group, m.asphalt, false)
  dirt.addTo(group, m.ground, false)
  for (const mesh of group.children as THREE.Mesh[]) {
    const mat = (mesh.material as THREE.Material).clone()
    mat.polygonOffset = true
    mat.polygonOffsetFactor = -2
    mat.polygonOffsetUnits = -4
    mesh.material = mat
  }
  return group
}

export function resample(path: Pt[], step: number): Pt[] {
  const out: Pt[] = [path[0]!]
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!
    const b = path[i]!
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step))
    for (let k = 1; k <= n; k++) out.push([lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)])
  }
  return out
}

/** Offsets a line sideways with mitred corners. Positive is to the right of travel (+x then +z). */
export function offset(line: Pt[], d: number, limit = 2.2): Pt[] {
  return line.map((p, i) => {
    const a = line[Math.max(0, i - 1)]!
    const b = line[Math.min(line.length - 1, i + 1)]!
    const dir = (u: Pt, v: Pt): Pt => {
      const l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1
      return [(v[0] - u[0]) / l, (v[1] - u[1]) / l]
    }
    const s = i ? dir(a, p) : dir(p, b)
    const e = i < line.length - 1 ? dir(p, b) : s
    let nx = -(s[1] + e[1])
    let nz = s[0] + e[0]
    const l = Math.hypot(nx, nz)
    if (l < 1e-4) return [p[0] - s[1] * d, p[1] + s[0] * d]
    nx /= l
    nz /= l
    const cos = Math.max(1 / limit, nx * -s[1] + nz * s[0])
    return [p[0] + (nx * d) / cos, p[1] + (nz * d) / cos]
  })
}

function ribbon(line: Pt[], width: number, y: (x: number, z: number) => number, pick: (x: number, z: number) => Mesher) {
  const L = offset(line, -width / 2)
  const R = offset(line, width / 2)
  let v = 0
  for (let i = 0; i + 1 < line.length; i++) {
    const len = Math.hypot(line[i + 1]![0] - line[i]![0], line[i + 1]![1] - line[i]![1])
    const parts = width > 3.5 ? 2 : 1
    for (let k = 0; k < parts; k++) {
      const mix = (j: number, f: number): V => {
        const x = lerp(L[j]![0], R[j]![0], f)
        const z = lerp(L[j]![1], R[j]![1], f)
        return [x, y(x, z), z]
      }
      const f0 = k / parts
      const f1 = (k + 1) / parts
      pick(line[i]![0], line[i]![1])
        .frame()
        .quad(mix(i, f1), mix(i + 1, f1), mix(i + 1, f0), mix(i, f0), [v, f1 * width, v + len, f0 * width])
    }
    v += len
  }
}

const STONE = rgb(0xb5a994)
const COPING = rgb(0xc4b8a2)
const EARTH = rgb(0xbfa983)

/** Wall face, parapet and the walk along the top. */
export function rampartMesh(t: Terrain, m: Materials) {
  const group = new THREE.Group()
  const stone = new Tiles()
  const walk = new Tiles()

  // Runs of wall between openings, each resampled finely enough to follow the changing height.
  const runs: Pt[][] = [[]]
  t.wall.forEach((p, i) => {
    runs.at(-1)!.push(p)
    if (t.gateSegments.has(i)) runs.push([])
  })
  for (const run of runs) {
    if (run.length < 2) continue
    const line = resample(run, 6)
    // Inside is to the right of travel for a ring with positive area.
    const foot = offset(line, -1.1)
    const lip = offset(line, 0.8)
    const inner = offset(line, WALK, 1.6)
    const top = line.map((p) => rampartTop(p[0], p[1]))
    const base = foot.map((p) => Math.min(t.height.at(p[0], p[1]), 3.4) - 1.6)
    let u = 0
    for (let i = 0; i + 1 < line.length; i++) {
      const a = line[i]!
      const b = line[i + 1]!
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      const s = stone.at(a[0], a[1]).frame().tint(STONE)
      const P = 1.05
      const p = (q: Pt, y: number): V => [q[0], y, q[1]]
      const j = i + 1
      const v = [u + len, u] as const
      s.quad(p(foot[j]!, base[j]!), p(foot[i]!, base[i]!), p(a, top[i]! + P), p(b, top[j]! + P), [v[0], 0, v[1], top[i]! + P - base[i]!])
      s.tint(COPING)
      s.quad(p(b, top[j]! + P), p(a, top[i]! + P), p(lip[i]!, top[i]! + P - 0.12), p(lip[j]!, top[j]! + P - 0.12), [v[0], 0, v[1], 0.9])
      s.tint(STONE)
      s.quad(p(lip[i]!, top[i]! - 0.1), p(lip[j]!, top[j]! - 0.1), p(lip[j]!, top[j]! + P - 0.12), p(lip[i]!, top[i]! + P - 0.12), [u, 0, u + len, 1])
      const w = walk.at(a[0], a[1]).frame().tint(EARTH)
      w.quad(p(lip[j]!, top[j]! + 0.06), p(lip[i]!, top[i]! + 0.06), p(inner[i]!, top[i]! + 0.05), p(inner[j]!, top[j]! + 0.05), [v[0], 0, v[1], WALK])
      u += len
    }
  }

  // The cutting behind the Main Gate: side walls that follow the slope of the bank.
  const g = MAIN_GATE
  const angle = Math.atan2(g.dir[1], g.dir[0])
  const cut = stone.at(g.at[0], g.at[1]).frame(g.at[0], 0, g.at[1], angle).tint(STONE)
  for (const s of [-1, 1]) {
    for (let d = 0; d < g.depth + 6; d += 2) {
      const world = (along: number, side: number): Pt => [g.at[0] + g.dir[0] * along - g.dir[1] * side, g.at[1] + g.dir[1] * along + g.dir[0] * side]
      const h = (along: number) => {
        const q = world(along, s * (g.half + 6.6))
        return Math.max(t.standAt(q[0], q[1]), t.height.at(...world(along, 0)) + 0.4) + 0.1
      }
      const z0 = s * g.half
      const z1 = s * (g.half + 6.3)
      const [y0, y1] = [h(d), h(d + 2)]
      const face: V[] = [[d, 3, z0], [d + 2, 3, z0], [d + 2, y1, z0], [d, y0, z0]]
      if (s > 0) cut.tint(STONE).quad(face[1]!, face[0]!, face[3]!, face[2]!)
      else cut.tint(STONE).quad(face[0]!, face[1]!, face[2]!, face[3]!)
      const lid: V[] = [[d, y0, z0], [d + 2, y1, z0], [d + 2, y1, z1], [d, y0, z1]]
      const w = walk.at(g.at[0], g.at[1]).frame(g.at[0], 0, g.at[1], angle).tint(rgb(0x8f9a5a))
      if (s > 0) w.quad(lid[3]!, lid[2]!, lid[1]!, lid[0]!)
      else w.quad(lid[0]!, lid[1]!, lid[2]!, lid[3]!)
      // A low kerb so the drop is easy to see.
      const kerb: [number, number] = s > 0 ? [z0, z0 + 0.4] : [z0 - 0.4, z0]
      cut.tint(COPING).box(d, Math.min(y0, y1) - 0.3, kerb[0], d + 2, Math.max(y0, y1) + 0.35, kerb[1])
    }
  }

  // Flag Rock: a round lookout on a boulder, joined to the wall by a neck.
  const f = stone.at(FLAG_ROCK.x, FLAG_ROCK.z)
  f.frame(FLAG_ROCK.x, 0, FLAG_ROCK.z).tint(STONE)
  f.lathe(0, 0, [[7.4, -1.5], [6.4, 5], [6, FLAG_ROCK.y + 0.95]], 28)
  f.tint(COPING).lathe(0, 0, [[6, FLAG_ROCK.y + 0.95], [5.4, FLAG_ROCK.y + 0.85]], 28)
  f.tint(rgb(0x8a8378)).lathe(0, 0, [[12, -2], [10.2, 1.2], [8, 3.2], [5, 4.5]], 13)
  f.frame().tint(STONE)
  for (const s of [-1, 1]) f.box(73 + s * 1.9 - 0.35, -1, 371.5, 73 + s * 1.9 + 0.35, FLAG_ROCK.y + 1, 381.4)
  const cap = walk.at(FLAG_ROCK.x, FLAG_ROCK.z).frame().tint(EARTH)
  const rim: Pt[] = Array.from({ length: 28 }, (_, i) => [FLAG_ROCK.x + Math.cos((i / 28) * Math.PI * 2) * 5.6, FLAG_ROCK.z + Math.sin((i / 28) * Math.PI * 2) * 5.6])
  cap.flat(rim, [], FLAG_ROCK.y + 0.02)
  cap.flat([[71.3, 371], [74.7, 371], [74.7, 383], [71.3, 383]], [], FLAG_ROCK.y)

  stone.addTo(group, m.stone)
  walk.addTo(group, m.ground, false)
  return group
}

/** Loose boulders along the foot of the sea walls. */
export function rockMesh(t: Terrain, m: Materials, rnd: () => number) {
  const shape = new THREE.IcosahedronGeometry(1, 1)
  const p = shape.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i)
    const n = 0.72 + noise(v.x * 2.3 + 7, v.y * 2.3 + v.z * 3) * 0.5
    p.setXYZ(i, v.x * n, v.y * n * 0.72, v.z * n)
  }
  shape.computeVertexNormals()
  shape.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3).fill(1), 3))
  const spots: [number, number, number][] = []
  const line = resample(t.wall, 3)
  const out = offset(line, -4)
  for (let i = 0; i < line.length; i++) {
    const [x, z] = out[i]!
    if (z < -290 || t.shore.at(x, z) > 9) continue
    const n = Math.floor(rnd() * 3.4)
    for (let k = 0; k < n; k++) spots.push([x + (rnd() - 0.5) * 9, z + (rnd() - 0.5) * 9, 0.7 + rnd() ** 2 * 2.2])
  }
  for (let k = 0; k < 9000 && spots.length < 1100; k++) {
    const x = lerp(-420, 480, rnd())
    const z = lerp(-520, 520, rnd())
    if (t.cover.near(x, z) === COVER.rock) spots.push([x, z, 1 + rnd() * 2.4])
  }
  const mesh = new THREE.InstancedMesh(shape, m.stone, spots.length)
  const d = new THREE.Object3D()
  const c = new THREE.Color()
  spots.forEach(([x, z, s], i) => {
    d.position.set(x, clamp(t.height.at(x, z), -1.4, 4) + s * 0.1, z)
    d.rotation.set(rnd() * 0.6, rnd() * 6.3, rnd() * 0.6)
    d.scale.set(s, s * (0.6 + rnd() * 0.5), s)
    d.updateMatrix()
    mesh.setMatrixAt(i, d.matrix)
    mesh.setColorAt(i, c.setHex(0x8b8177).multiplyScalar(0.7 + rnd() * 0.5))
  })
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

/** Distance to the shore packed for the water shader. */
export function shoreTexture(shore: Grid) {
  const data = new Uint8Array(shore.data.length)
  for (let i = 0; i < data.length; i++) data[i] = clamp(128 + shore.data[i]! * 1.27, 0, 255)
  const tex = new THREE.DataTexture(data, shore.w, shore.h, THREE.RedFormat)
  tex.magFilter = tex.minFilter = THREE.LinearFilter
  tex.unpackAlignment = 1
  tex.needsUpdate = true
  return tex
}
