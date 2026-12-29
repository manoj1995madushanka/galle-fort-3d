import * as THREE from 'three'
import type { Pt } from '../data'

export type V = [number, number, number]
type Rgb = readonly [number, number, number]

export const rgb = (hex: number): Rgb => {
  const c = new THREE.Color(hex)
  return [c.r, c.g, c.b]
}

/** Collects triangles into one mesh. Coordinates go through a movable frame, so parts can be modelled about their own origin. */
export class Mesher {
  private pos: number[] = []
  private nor: number[] = []
  private uv: number[] = []
  private col: number[] = []
  private idx: number[] = []
  private o: V = [0, 0, 0]
  private c = 1
  private s = 0
  color: Rgb = [1, 1, 1]

  get empty() {
    return !this.idx.length
  }
  /** Local x points along `angle` on the ground, y up, z to its right. */
  frame(x = 0, y = 0, z = 0, angle = 0) {
    this.o = [x, y, z]
    this.c = Math.cos(angle)
    this.s = Math.sin(angle)
    return this
  }
  tint(color: Rgb) {
    this.color = color
    return this
  }

  private vertex(p: V, n: V, u: number, v: number) {
    this.pos.push(this.o[0] + p[0] * this.c - p[2] * this.s, this.o[1] + p[1], this.o[2] + p[0] * this.s + p[2] * this.c)
    this.nor.push(n[0] * this.c - n[2] * this.s, n[1], n[0] * this.s + n[2] * this.c)
    this.uv.push(u, v)
    this.col.push(...this.color)
    return this.pos.length / 3 - 1
  }

  /** Corners run anticlockwise seen from the front. Texture is laid in metres unless `uv` gives the rectangle [u0, v0, u1, v1]. */
  quad(a: V, b: V, c: V, d: V, uv?: readonly [number, number, number, number], normals?: [V, V, V, V]) {
    const n = normal(a, b, c, d)
    let coords: number[]
    if (uv) coords = [uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]]
    else {
      const ux = b[0] - a[0]
      const uy = b[1] - a[1]
      const uz = b[2] - a[2]
      const l = Math.hypot(ux, uy, uz) || 1
      const t: V = [ux / l, uy / l, uz / l]
      const w: V = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]]
      const at = (p: V) => [(p[0] - a[0]) * t[0] + (p[1] - a[1]) * t[1] + (p[2] - a[2]) * t[2], (p[0] - a[0]) * w[0] + (p[1] - a[1]) * w[1] + (p[2] - a[2]) * w[2]]
      coords = [...at(a), ...at(b), ...at(c), ...at(d)]
    }
    const k = [a, b, c, d].map((p, i) => this.vertex(p, normals ? normals[i]! : n, coords[i * 2]!, coords[i * 2 + 1]!))
    this.idx.push(k[0]!, k[1]!, k[2]!, k[0]!, k[2]!, k[3]!)
    return this
  }
  tri(a: V, b: V, c: V) {
    const n = normal(a, b, c, c)
    const k = [a, b, c].map((p) => this.vertex(p, n, p[0] + p[2], p[1]))
    this.idx.push(k[0]!, k[1]!, k[2]!)
    return this
  }

  /** Axis-aligned box in the current frame. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, bottom = false) {
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1])
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0])
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1])
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0])
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0])
    if (bottom) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1])
    return this
  }

  /** Surface of revolution about the vertical at (x, z). `profile` is [radius, height] from the bottom up. */
  lathe(x: number, z: number, profile: Pt[], sides = 20) {
    for (let i = 0; i + 1 < profile.length; i++) {
      const [r0, y0] = profile[i]!
      const [r1, y1] = profile[i + 1]!
      const l = Math.hypot(y1 - y0, r0 - r1) || 1
      const ny = (r0 - r1) / l
      const nr = (y1 - y0) / l
      for (let k = 0; k < sides; k++) {
        const a = (k / sides) * Math.PI * 2
        const b = ((k + 1) / sides) * Math.PI * 2
        const p = (r: number, y: number, t: number): V => [x + Math.cos(t) * r, y, z + Math.sin(t) * r]
        const n = (t: number): V => [Math.cos(t) * nr, ny, Math.sin(t) * nr]
        this.quad(p(r0, y0, b), p(r0, y0, a), p(r1, y1, a), p(r1, y1, b), [b * r0, y0, a * r0, y1], [n(b), n(a), n(a), n(b)])
      }
    }
    return this
  }

  /** A flat outline in the local x–y plane, given depth along z. Outline runs anticlockwise seen from +z. */
  slab(outline: Pt[], z0: number, z1: number) {
    const shape = outline.map((p) => new THREE.Vector2(p[0], p[1]))
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(shape, []) as [number, number, number][]) {
      const p = (i: number, z: number): V => [outline[i]![0], outline[i]![1], z]
      this.tri(p(a, z1), p(b, z1), p(c, z1))
      this.tri(p(c, z0), p(b, z0), p(a, z0))
    }
    for (let i = 0; i < outline.length; i++) {
      const p = outline[i]!
      const q = outline[(i + 1) % outline.length]!
      this.quad([p[0], p[1], z1], [p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], z1])
    }
    return this
  }

  /** A level polygon on the ground plane, facing up. */
  flat(ring: Pt[], holes: Pt[][], y: number | ((x: number, z: number) => number)) {
    const v2 = (r: Pt[]) => r.map((p) => new THREE.Vector2(p[0], p[1]))
    const all = [ring, ...holes].flat()
    const h = (p: Pt) => (typeof y === 'number' ? y : y(p[0], p[1]))
    for (const t of THREE.ShapeUtils.triangulateShape(v2(ring), holes.map(v2)) as [number, number, number][]) {
      const [a, b, c] = t.map((i) => all[i]!) as [Pt, Pt, Pt]
      const up = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) < 0
      const p: V[] = (up ? [a, b, c] : [a, c, b]).map((q) => [q[0], h(q), q[1]])
      const k = p.map((q) => this.vertex(q, [0, 1, 0], q[0], q[2]))
      this.idx.push(k[0]!, k[1]!, k[2]!)
    }
    return this
  }

  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setIndex(this.idx)
    return g
  }
  mesh(material: THREE.Material, shadows = true) {
    const m = new THREE.Mesh(this.geometry(), material)
    m.castShadow = shadows
    m.receiveShadow = true
    m.matrixAutoUpdate = false
    return m
  }
}

function normal(a: V, b: V, c: V, d: V): V {
  // The diagonals give a stable normal even when two corners meet.
  const x1 = c[0] - a[0], y1 = c[1] - a[1], z1 = c[2] - a[2]
  let x2 = d[0] - b[0], y2 = d[1] - b[1], z2 = d[2] - b[2]
  if (c === d) {
    x2 = c[0] - b[0]
    y2 = c[1] - b[1]
    z2 = c[2] - b[2]
  }
  let nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2
  if (c === d) {
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const
    nx = e[1] * z1 - e[2] * y1
    ny = e[2] * x1 - e[0] * z1
    nz = e[0] * y1 - e[1] * x1
  }
  const l = Math.hypot(nx, ny, nz) || 1
  return [nx / l, ny / l, nz / l]
}

/** One Mesher per map tile, so whole blocks of town can be skipped when they are out of view. */
export class Tiles {
  private tiles = new Map<string, Mesher>()
  constructor(private size = 130) {}
  at(x: number, z: number) {
    const key = `${Math.floor(x / this.size)},${Math.floor(z / this.size)}`
    let m = this.tiles.get(key)
    if (!m) this.tiles.set(key, (m = new Mesher()))
    return m
  }
  addTo(group: THREE.Object3D, material: THREE.Material, shadows = true) {
    for (const m of this.tiles.values()) if (!m.empty) group.add(m.mesh(material, shadows))
  }
}
