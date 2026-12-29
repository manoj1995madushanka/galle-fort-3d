import type { Pt } from '../data'
import { inRing } from './grid'
import { Mesher, type V } from './mesher'

export interface Rect {
  x: number
  z: number
  /** Half sizes; `hx` runs along `angle` and is the longer. */
  hx: number
  hz: number
  angle: number
}

/** Covers a footprint with a few overlapping rectangles, the way an L-shaped house gets two crossing roofs. */
export function coverWithRects(ring: Pt[], most = 5): Rect[] {
  // Main direction: the angle, within a quarter turn, that carries the most wall.
  let sx = 0
  let sy = 0
  for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) {
    const dx = ring[a]![0] - ring[b]![0]
    const dz = ring[a]![1] - ring[b]![1]
    const l = dx * dx + dz * dz
    const t = Math.atan2(dz, dx) * 4
    sx += Math.cos(t) * l
    sy += Math.sin(t) * l
  }
  const angle = Math.atan2(sy, sx) / 4
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  const local = ring.map(([x, z]): Pt => [x * c + z * s, -x * s + z * c])
  const xs = local.map((p) => p[0])
  const zs = local.map((p) => p[1])
  const x0 = Math.min(...xs)
  const z0 = Math.min(...zs)
  const W = Math.max(...xs) - x0
  const D = Math.max(...zs) - z0
  const cell = Math.max(0.45, Math.max(W, D) / 44)
  const w = Math.max(1, Math.round(W / cell))
  const d = Math.max(1, Math.round(D / cell))
  const cw = W / w
  const cd = D / d
  const inside = new Uint8Array(w * d)
  let left = 0
  for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) if (inRing(x0 + (i + 0.5) * cw, z0 + (j + 0.5) * cd, local)) left += inside[j * w + i] = 1
  const total = left
  const fresh = inside.slice()
  const out: Rect[] = []
  const sums = new Int32Array((w + 1) * (d + 1))

  while (out.length < most && left > total * 0.07) {
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) sums[(j + 1) * (w + 1) + i + 1] = fresh[j * w + i]! + sums[j * (w + 1) + i + 1]! + sums[(j + 1) * (w + 1) + i]! - sums[j * (w + 1) + i]!
    const news = (i0: number, j0: number, i1: number, j1: number) => sums[j1 * (w + 1) + i1]! - sums[j0 * (w + 1) + i1]! - sums[j1 * (w + 1) + i0]! + sums[j0 * (w + 1) + i0]!
    const heights = new Int32Array(w + 1)
    let best = 0
    let pick: [number, number, number, number] | null = null
    for (let j = 0; j < d; j++) {
      for (let i = 0; i < w; i++) heights[i] = inside[j * w + i] ? heights[i]! + 1 : 0
      const stack: number[] = []
      for (let i = 0; i <= w; i++) {
        while (stack.length && heights[stack.at(-1)!]! >= heights[i]!) {
          const h = heights[stack.pop()!]!
          const i0 = stack.length ? stack.at(-1)! + 1 : 0
          if (!h) continue
          const gain = news(i0, j + 1 - h, i, j + 1)
          const area = h * (i - i0)
          const thin = Math.min(h * cd, (i - i0) * cw) < 2.2 ? 0.25 : 1
          const score = (gain + area * 0.12) * thin
          if (gain && score > best) {
            best = score
            pick = [i0, j + 1 - h, i, j + 1]
          }
        }
        stack.push(i)
      }
    }
    if (!pick) break
    const [i0, j0, i1, j1] = pick
    let gained = 0
    for (let j = j0; j < j1; j++) {
      for (let i = i0; i < i1; i++) {
        gained += fresh[j * w + i]!
        fresh[j * w + i] = 0
      }
    }
    left -= gained
    if (out.length && gained < total * 0.03) break
    const lx = x0 + ((i0 + i1) / 2) * cw
    const lz = z0 + ((j0 + j1) / 2) * cd
    let hx = ((i1 - i0) * cw) / 2
    let hz = ((j1 - j0) * cd) / 2
    let a = angle
    if (hz > hx) {
      ;[hx, hz] = [hz, hx]
      a += Math.PI / 2
    }
    out.push({ x: lx * c - lz * s, z: lx * s + lz * c, hx, hz, angle: a })
  }
  return out
}

export interface RoofStyle {
  hip: boolean
  pitch: number
  overhang: number
  max: number
}

/** A tiled roof on one rectangle. Returns the height of the ridge above the eaves. */
export function roof(tiles: Mesher, wood: Mesher, gable: Mesher, r: Rect, y: number, s: RoofStyle) {
  for (const m of [tiles, wood, gable]) m.frame(r.x, y, r.z, r.angle)
  const rise = Math.min(r.hz * s.pitch, s.max)
  const slope = rise / r.hz
  const X = r.hx + s.overhang
  const Z = r.hz + s.overhang
  const e = -s.overhang * slope
  const rx = s.hip ? Math.max(0, r.hx - r.hz * 0.9) : X
  const A: V = [-X, e, -Z], B: V = [X, e, -Z], C: V = [X, e, Z], D: V = [-X, e, Z]
  const L: V = [-rx, rise, 0], R: V = [rx, rise, 0]
  tiles.quad(D, C, R, L).quad(B, A, L, R)
  if (s.hip) tiles.quad(C, B, R, R).quad(A, D, L, L)
  else {
    gable.quad([r.hx, 0, r.hz], [r.hx, 0, -r.hz], [r.hx, rise, 0], [r.hx, rise, 0] as V)
    gable.quad([-r.hx, 0, -r.hz], [-r.hx, 0, r.hz], [-r.hx, rise, 0], [-r.hx, rise, 0] as V)
  }
  // Eaves board and soffit, so the roof has an underside from the street.
  const f = e - 0.17
  const low = (p: V): V => [p[0], f, p[2]]
  wood.quad(low(D), low(C), C, D).quad(low(B), low(A), A, B).quad(low(C), low(B), B, C).quad(low(A), low(D), D, A)
  wood.quad(low(A), low(B), low(C), low(D))
  // Ridge tiles.
  if (rx > 0.4) wood.quad([-rx, rise - 0.03, 0.2], [rx, rise - 0.03, 0.2], [rx, rise + 0.12, 0], [-rx, rise + 0.12, 0]).quad([rx, rise - 0.03, -0.2], [-rx, rise - 0.03, -0.2], [-rx, rise + 0.12, 0], [rx, rise + 0.12, 0])
  return rise
}
