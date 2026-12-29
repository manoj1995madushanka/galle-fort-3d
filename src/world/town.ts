import * as THREE from 'three'
import type { Building, Layout, Pt } from '../data'
import { hash, random, signedArea } from './grid'
import { Mesher, Tiles, rgb, type V } from './mesher'
import { coverWithRects, roof } from './roofs'
import { NOT_HOUSES, type Terrain } from './terrain'
import { OPENING, type Materials } from './textures'

/** Modelled one by one in landmarks3d.ts. */
export const HAND_BUILT = new Set([
  'way/398146186', 'relation/20223173#0', 'relation/20223173#1', 'way/136487388', 'way/278295989', 'way/450008331', 'way/448490474', 'way/28239945', 'relation/6670430',
])

type Veranda = 'street' | 'long' | 'none'
interface Style {
  storeys: number
  storey: number
  wall: number
  shutter: number
  veranda: Veranda
  flat?: boolean
  hip?: boolean
  blind?: boolean
}
const FAMOUS: Record<string, Partial<Style>> = {
  'way/137294929': { storeys: 2, storey: 4.4, wall: 0xf1e3bd, shutter: 0x6b4a2f, veranda: 'long', hip: true }, // Dutch Hospital
  'way/136845382': { storeys: 2, storey: 4.8, wall: 0xf4f1e8, shutter: 0x3c4a43, veranda: 'long', hip: true }, // Amangalla
  'way/136845474': { storeys: 1, storey: 5.2, wall: 0xf2ead2, shutter: 0x5b3a24, veranda: 'long', hip: true }, // National Museum
  'way/137295707': { storeys: 2, storey: 4.2, wall: 0xf3e6c4, shutter: 0x4c5a49, veranda: 'long', hip: true }, // Queen's House
  'way/137294927': { storeys: 1, storey: 5.4, wall: 0xf3efe4, shutter: 0x6b4a2f, veranda: 'long', hip: true }, // Malay barracks
  'way/143037734': { storeys: 1, storey: 5, wall: 0xf4efe2, shutter: 0x35524a, veranda: 'long', hip: true }, // Library
  'way/137294932': { storeys: 1, storey: 3.6, wall: 0xcfc2a4, shutter: 0x4b3a2c, veranda: 'none', blind: true }, // Powder magazine
}
// Limewash first, then the ochres and faded colours seen along the fort's streets.
const WALLS = [0xf5f2ea, 0xf3efe3, 0xefe9da, 0xf5f2ea, 0xf0e4c3, 0xe9cf93, 0xe3b96f, 0xe7c4a4, 0xd9a183, 0xcfd9d3, 0xb9cdd1, 0xe9dcc6, 0xf2ecdf]
const SHUTTERS = [0x3f5b48, 0x5d3b26, 0x2f4d5e, 0x7a4a2b, 0x4d6b5e, 0x6b2f24, 0x3a3a36, 0x8a6a42, 0xe8e6df]
const TILES = [0xd08a63, 0xc47a55, 0xb86d4b, 0xa9634a, 0xc98f6d, 0x9c5a44, 0xb8755a]

export function townMesh(layout: Layout, t: Terrain, m: Materials) {
  const group = new THREE.Group()
  const walls = new Tiles()
  const trim = new Tiles()
  const roofs = new Tiles()
  const dark = new Tiles()
  const lit = new Tiles()

  for (const b of layout.buildings) {
    if (HAND_BUILT.has(b.id) || NOT_HOUSES.has(b.id) || b.type === 'roof') continue
    house(b)
  }

  function house(b: Building) {
    const rnd = random(hash(b.id))
    let ring = b.footprint.slice()
    if (ring.length > 1 && ring[0]![0] === ring.at(-1)![0] && ring[0]![1] === ring.at(-1)![1]) ring.pop()
    ring = ring.filter((p, i) => Math.hypot(p[0] - ring[(i + 1) % ring.length]![0], p[1] - ring[(i + 1) % ring.length]![1]) > 0.25)
    if (ring.length < 3) return
    if (signedArea(ring) < 0) ring.reverse()
    const area = signedArea(ring)
    const [cx, cz] = [ring.reduce((a, p) => a + p[0], 0) / ring.length, ring.reduce((a, p) => a + p[1], 0) / ring.length]
    const inside = t.inFort(cx, cz)
    const small = area < 34
    const style: Style = {
      storeys: Math.max(1, Math.min(4, Math.round(Number(b.tags['building:levels']) || (small ? 1 : rnd() < 0.38 ? 2 : 1)))),
      storey: small ? 2.9 : 3.5 + rnd() * 0.5,
      wall: WALLS[Math.floor(rnd() * WALLS.length)]!,
      shutter: SHUTTERS[Math.floor(rnd() * SHUTTERS.length)]!,
      veranda: inside && !small && rnd() < 0.62 ? 'street' : 'none',
      flat: b.type === 'grandstand' || (!inside && rnd() < 0.35),
      hip: rnd() < 0.55,
      ...FAMOUS[b.id],
    }
    const ys = ring.map((p) => t.height.at(p[0], p[1]))
    const low = Math.min(...ys)
    const floor = Math.min(Math.max(...ys), low + 1.8) + 0.12
    const top = floor + style.storeys * style.storey
    const wallColor = rgb(style.wall)
    const shutter = rgb(style.shutter)
    const cream = rgb(0xf4f1e8)
    const W = walls.at(cx, cz).frame().tint(wallColor)
    const T = trim.at(cx, cz).frame().tint(cream)
    const longest = Math.max(...ring.map((p, i) => Math.hypot(ring[(i + 1) % ring.length]![0] - p[0], ring[(i + 1) % ring.length]![1] - p[1])))

    for (let i = 0; i < ring.length; i++) {
      const a = ring[i]!
      const c = ring[(i + 1) % ring.length]!
      const len = Math.hypot(c[0] - a[0], c[1] - a[1])
      const dx = (c[0] - a[0]) / len
      const dz = (c[1] - a[1]) / len
      const nx = dz // outward
      const nz = -dx
      const at = (s: number, out: number, y: number): V => [a[0] + dx * s + nx * out, y, a[1] + dz * s + nz * out]
      const open = (s: number, reach = 0.9) => {
        const p = at(s, reach, 0)
        return !t.built.near(p[0], p[2], 0)
      }
      const mid = at(len / 2, 2, 0)
      const street = inside && t.street.near(mid[0], mid[2], 99) < 8 && open(len / 2, 1.5)
      const porch =
        len > 5 && open(len / 2, 1.2) && !t.built.near(...plane(at(len / 2, 2.2, 0)), 0) &&
        t.built.near(...plane(at(len / 2, -4.5, 0)), 0) === 1 &&
        (style.veranda === 'long' ? len > longest * 0.55 : style.veranda === 'street' && street)
      const deep = porch ? 1.9 : 0

      for (let s = 0; s < style.storeys; s++) {
        const y0 = floor + s * style.storey
        const y1 = y0 + style.storey
        const recess = porch && (s === 0 || style.veranda === 'long') ? deep : 0
        W.tint(wallColor)
        const foot = s === 0 && !recess ? low - 0.8 : y0
        W.quad(at(len, -recess, foot), at(0, -recess, foot), at(0, -recess, y1), at(len, -recess, y1), [0, foot, len, y1])
        if (recess) {
          // Ends, floor, ceiling and the row of columns.
          W.quad(at(0, -recess, y0), at(0, 0, y0), at(0, 0, y1), at(0, -recess, y1))
          W.quad(at(len, 0, y0), at(len, -recess, y0), at(len, -recess, y1), at(len, 0, y1))
          T.tint(rgb(0xb7aa95)).quad(at(0, -recess, y0 + 0.02), at(len, -recess, y0 + 0.02), at(len, 0, y0 + 0.02), at(0, 0, y0 + 0.02), undefined)
          T.quad(at(len, -recess, y0 + 0.02), at(0, -recess, y0 + 0.02), at(0, 0, y0 + 0.02), at(len, 0, y0 + 0.02))
          if (s === 0) W.tint(rgb(0xa99c88)).quad(at(len, 0, low - 0.8), at(0, 0, low - 0.8), at(0, 0, y0 + 0.02), at(len, 0, y0 + 0.02))
          T.tint(rgb(0xd9cfba)).quad(at(0, 0, y1 - 0.4), at(len, 0, y1 - 0.4), at(len, -recess, y1 - 0.4), at(0, -recess, y1 - 0.4))
          T.quad(at(len, 0, y1 - 0.4), at(0, 0, y1 - 0.4), at(0, -recess, y1 - 0.4), at(len, -recess, y1 - 0.4))
          W.tint(wallColor)
          beam(W, at, 0, len, -0.32, 0, y1 - 0.45, y1)
          const n = Math.max(2, Math.round(len / 2.7))
          for (let k = 0; k <= n; k++) {
            const p = at(0.2 + ((len - 0.4) * k) / n, -0.16, 0)
            const round = style.shutter % 3 !== 0
            T.tint(cream)
            if (round) T.lathe(p[0], p[2], [[0.24, y0], [0.24, y0 + 0.22], [0.17, y0 + 0.28], [0.14, y1 - 0.66], [0.22, y1 - 0.56], [0.22, y1 - 0.44]], 8)
            else T.box(p[0] - 0.13, y0, p[2] - 0.13, p[0] + 0.13, y1 - 0.44, p[2] + 0.13)
          }
          if (s > 0) {
            T.tint(shutter)
            beam(T, at, 0, len, -0.2, -0.12, y0 + 0.92, y0 + 1)
            for (let d = 0.3; d < len; d += 0.45) {
              const p = at(d, -0.16, 0)
              T.box(p[0] - 0.02, y0, p[2] - 0.02, p[0] + 0.02, y0 + 0.92, p[2] + 0.02)
            }
          }
        }
        if (style.blind || style.flat) continue
        const n = Math.floor((len - 0.7) / (recess ? 2.7 : 3.1))
        for (let k = 0; k < n; k++) {
          const mid = (len * (k + 0.5)) / n
          if (!recess && !open(mid)) continue
          if (!street && !recess && rnd() < 0.4) continue
          const ground = s === 0
          const door = ground && (street || recess) && (n === 1 || k % 3 === 1 || rnd() < 0.2)
          const shop = door && street && rnd() < 0.45
          const r = rnd()
          const cell = door ? (shop ? OPENING.shop : OPENING.door) : r < 0.34 ? OPENING.shutters : r < 0.62 ? OPENING.halfOpen : r < 0.82 ? OPENING.panes : OPENING.sash
          const w = door ? (shop ? 1.7 : 1.3) : 1.15
          const h = Math.min(door ? 2.55 : 1.75, style.storey - 1.1)
          const y = door ? y0 + 0.02 : y0 + 0.85
          const out = 0.045 - recess
          const sheet = (rnd() < 0.42 ? lit : dark).at(cx, cz).frame().tint(shutter)
          sheet.quad(at(mid + w / 2, out, y), at(mid - w / 2, out, y), at(mid - w / 2, out, y + h), at(mid + w / 2, out, y + h), cell)
          if (!door && !recess) {
            T.tint(cream)
            beam(T, at, mid - w / 2 - 0.12, mid + w / 2 + 0.12, 0, 0.14, y - 0.1, y)
            if (inside) beam(T, at, mid - w / 2 - 0.15, mid + w / 2 + 0.15, 0, 0.2, y + h + 0.02, y + h + 0.13)
          }
        }
      }
      // A string course under the eaves.
      if (!style.flat && len > 2) {
        T.tint(cream)
        beam(T, at, 0, len, 0, 0.07, top - 0.22, top - 0.02)
      }
    }

    const tile = rgb(b.type === 'grandstand' ? 0xb9bec0 : TILES[Math.floor(rnd() * TILES.length)]!)
    if (style.flat) {
      W.tint(rgb(0xb9b2a6)).flat(ring, [], top)
      return
    }
    const R = roofs.at(cx, cz).frame().tint(tile)
    R.flat(ring, [], top + 0.02)
    const wood = T.tint(rgb(0x5a4030))
    coverWithRects(ring).forEach((r, k) => {
      R.tint(tile)
      wood.tint(rgb(0x6b4a38))
      W.tint(wallColor)
      roof(R, wood, W, r, top + 0.03 - k * 0.015, { hip: style.hip || area > 260, pitch: 0.54, overhang: small ? 0.25 : 0.42, max: 4.6 })
    })
    W.frame()
    T.frame()
    R.frame()
  }

  walls.addTo(group, m.plaster)
  trim.addTo(group, m.plain)
  roofs.addTo(group, m.roof)
  dark.addTo(group, m.windows, false)
  lit.addTo(group, m.litWindows, false)
  return group
}

const plane = (p: V): Pt => [p[0], p[2]]

/** A straight bar along a wall, from `s0` to `s1`, between two distances out from it. */
function beam(m: Mesher, at: (s: number, out: number, y: number) => V, s0: number, s1: number, in_: number, out: number, y0: number, y1: number) {
  m.quad(at(s1, out, y0), at(s0, out, y0), at(s0, out, y1), at(s1, out, y1))
  m.quad(at(s0, in_, y0), at(s1, in_, y0), at(s1, in_, y1), at(s0, in_, y1))
  m.quad(at(s1, out, y1), at(s0, out, y1), at(s0, in_, y1), at(s1, in_, y1))
  m.quad(at(s0, out, y0), at(s1, out, y0), at(s1, in_, y0), at(s0, in_, y0))
}
