import type { Pt } from '../data'

/** Regular grid of samples over the ground plane. `cell` is in metres. */
export class Grid<T extends Float32Array | Uint8Array = Float32Array> {
  constructor(
    readonly minX: number,
    readonly minZ: number,
    readonly cell: number,
    readonly w: number,
    readonly h: number,
    readonly data: T,
  ) {}

  static floats(minX: number, minZ: number, maxX: number, maxZ: number, cell: number) {
    const w = Math.round((maxX - minX) / cell) + 1
    const h = Math.round((maxZ - minZ) / cell) + 1
    return new Grid(minX, minZ, cell, w, h, new Float32Array(w * h))
  }
  static bytes(minX: number, minZ: number, maxX: number, maxZ: number, cell: number) {
    const w = Math.round((maxX - minX) / cell) + 1
    const h = Math.round((maxZ - minZ) / cell) + 1
    return new Grid(minX, minZ, cell, w, h, new Uint8Array(w * h))
  }

  x(i: number) {
    return this.minX + i * this.cell
  }
  z(j: number) {
    return this.minZ + j * this.cell
  }
  index(x: number, z: number) {
    const i = Math.round((x - this.minX) / this.cell)
    const j = Math.round((z - this.minZ) / this.cell)
    return i < 0 || j < 0 || i >= this.w || j >= this.h ? -1 : j * this.w + i
  }
  /** Value of the nearest sample, or `outside` beyond the grid. */
  near(x: number, z: number, outside = 0) {
    const k = this.index(x, z)
    return k < 0 ? outside : this.data[k]!
  }
  /** Bilinear value, clamped at the edges. */
  at(x: number, z: number) {
    const fx = Math.min(Math.max((x - this.minX) / this.cell, 0), this.w - 1.001)
    const fz = Math.min(Math.max((z - this.minZ) / this.cell, 0), this.h - 1.001)
    const i = Math.floor(fx)
    const j = Math.floor(fz)
    const u = fx - i
    const v = fz - j
    const k = j * this.w + i
    const d = this.data
    return (d[k]! * (1 - u) + d[k + 1]! * u) * (1 - v) + (d[k + this.w]! * (1 - u) + d[k + this.w + 1]! * u) * v
  }

  /** Even-odd scanline fill of a ring (with holes). */
  fill(rings: Pt[][], value: number) {
    let lo = Infinity
    let hi = -Infinity
    for (const p of rings[0]!) {
      lo = Math.min(lo, p[1])
      hi = Math.max(hi, p[1])
    }
    const j0 = Math.max(0, Math.ceil((lo - this.minZ) / this.cell))
    const j1 = Math.min(this.h - 1, Math.floor((hi - this.minZ) / this.cell))
    const xs: number[] = []
    for (let j = j0; j <= j1; j++) {
      const z = this.z(j)
      xs.length = 0
      for (const ring of rings) {
        for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) {
          const p = ring[a]!
          const q = ring[b]!
          if (p[1] > z !== q[1] > z) xs.push(((q[0] - p[0]) * (z - p[1])) / (q[1] - p[1]) + p[0])
        }
      }
      xs.sort((a, b) => a - b)
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const i0 = Math.max(0, Math.ceil((xs[k]! - this.minX) / this.cell))
        const i1 = Math.min(this.w - 1, Math.floor((xs[k + 1]! - this.minX) / this.cell))
        for (let i = i0; i <= i1; i++) this.data[j * this.w + i] = value
      }
    }
  }

  /** Marks every sample within `radius` of a polyline. */
  stroke(path: Pt[], radius: number, value: number) {
    for (let k = 0; k + 1 < path.length; k++) {
      const a = path[k]!
      const b = path[k + 1]!
      const i0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - radius - this.minX) / this.cell))
      const i1 = Math.min(this.w - 1, Math.ceil((Math.max(a[0], b[0]) + radius - this.minX) / this.cell))
      const j0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - radius - this.minZ) / this.cell))
      const j1 = Math.min(this.h - 1, Math.ceil((Math.max(a[1], b[1]) + radius - this.minZ) / this.cell))
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++)
          if (segmentDistance(this.x(i), this.z(j), a, b) <= radius) this.data[j * this.w + i] = value
    }
  }

  /** Distance in metres from every sample to the nearest sample where `on` holds. */
  distance(on: (value: number) => boolean) {
    const { w, h, data } = this
    const out = new Float32Array(w * h)
    for (let k = 0; k < out.length; k++) out[k] = on(data[k]!) ? 0 : 1e12
    const n = Math.max(w, h)
    const f = new Float64Array(n)
    const d = new Float64Array(n)
    const v = new Int32Array(n)
    const s = new Float64Array(n + 1)
    const pass = (len: number) => {
      let k = 0
      v[0] = 0
      s[0] = -Infinity
      s[1] = Infinity
      for (let q = 1; q < len; q++) {
        let r = v[k]!
        let x = (f[q]! + q * q - (f[r]! + r * r)) / (2 * q - 2 * r)
        while (x <= s[k]!) {
          k--
          r = v[k]!
          x = (f[q]! + q * q - (f[r]! + r * r)) / (2 * q - 2 * r)
        }
        k++
        v[k] = q
        s[k] = x
        s[k + 1] = Infinity
      }
      k = 0
      for (let q = 0; q < len; q++) {
        while (s[k + 1]! < q) k++
        d[q] = (q - v[k]!) ** 2 + f[v[k]!]!
      }
    }
    for (let i = 0; i < w; i++) {
      for (let j = 0; j < h; j++) f[j] = out[j * w + i]!
      pass(h)
      for (let j = 0; j < h; j++) out[j * w + i] = d[j]!
    }
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) f[i] = out[j * w + i]!
      pass(w)
      for (let i = 0; i < w; i++) out[j * w + i] = Math.sqrt(d[i]!) * this.cell
    }
    return new Grid(this.minX, this.minZ, this.cell, w, h, out)
  }
}

export function segmentDistance(x: number, z: number, a: Pt, b: Pt) {
  const dx = b[0] - a[0]
  const dz = b[1] - a[1]
  const l2 = dx * dx + dz * dz
  const t = l2 ? Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / l2)) : 0
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t)
}

export function inRing(x: number, z: number, ring: Pt[]) {
  let inside = false
  for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) {
    const p = ring[a]!
    const q = ring[b]!
    if (p[1] > z !== q[1] > z && x < ((q[0] - p[0]) * (z - p[1])) / (q[1] - p[1]) + p[0]) inside = !inside
  }
  return inside
}

export function signedArea(ring: Pt[]) {
  let s = 0
  for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) s += ring[b]![0] * ring[a]![1] - ring[a]![0] * ring[b]![1]
  return s / 2
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

/** Small seeded random generator, so the fort looks the same on every visit. */
export function random(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export function hash(text: string) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}

/** Smooth value noise in [0, 1]. */
export function noise(x: number, z: number) {
  const i = Math.floor(x)
  const j = Math.floor(z)
  const u = x - i
  const v = z - j
  const r = (a: number, b: number) => {
    let h = Math.imul(a, 374761393) + Math.imul(b, 668265263)
    h = Math.imul(h ^ (h >>> 13), 1274126177)
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296
  }
  const su = u * u * (3 - 2 * u)
  const sv = v * v * (3 - 2 * v)
  return lerp(lerp(r(i, j), r(i + 1, j), su), lerp(r(i, j + 1), r(i + 1, j + 1), su), sv)
}
