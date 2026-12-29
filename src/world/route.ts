import type { Layout, Pt } from '../data'
import { Grid } from './grid'
import { MAIN_GATE, type Terrain } from './terrain'

/** Finds walking routes over a one-metre grid, preferring streets and paths to open ground. */
export class Router {
  private readonly cost: Grid<Uint8Array> // 0 blocked, else 10 = a street, higher = slower ground
  private readonly best: Float32Array
  private readonly from: Int32Array

  constructor(terrain: Terrain, layout: Layout) {
    const b = terrain.blocked
    const maxX = b.minX + (b.w - 1) * b.cell
    const maxZ = b.minZ + (b.h - 1) * b.cell
    this.cost = Grid.bytes(b.minX, b.minZ, maxX, maxZ, 1)
    this.cost.data.fill(17)
    for (const r of layout.roads) if (!r.area) this.cost.stroke(r.path, Math.max(1, r.width / 2), 10)
    const { cost } = this
    for (let j = 0; j < cost.h; j++) {
      for (let i = 0; i < cost.w; i++) {
        const x = cost.x(i)
        const z = cost.z(j)
        if (b.near(x, z, 1) || b.near(x + 0.5, z, 1) || b.near(x - 0.5, z, 1) || b.near(x, z + 0.5, 1) || b.near(x, z - 0.5, 1)) cost.data[j * cost.w + i] = 0
      }
    }
    this.keepConnected()
    this.best = new Float32Array(cost.data.length)
    this.from = new Int32Array(cost.data.length)
  }

  /** Closes courtyards, rocks and beaches that cannot be reached on foot from the Main Gate. */
  private keepConnected() {
    const { data, w } = this.cost
    const seen = new Uint8Array(data.length)
    const queue = [this.open(MAIN_GATE.at)]
    seen[queue[0]!] = 1
    for (let k = queue.pop(); k !== undefined; k = queue.pop()) {
      for (const n of [k - 1, k + 1, k - w, k + w]) {
        if (!data[n] || seen[n]) continue
        seen[n] = 1
        queue.push(n)
      }
    }
    for (let i = 0; i < data.length; i++) if (!seen[i]) data[i] = 0
  }

  /** The closest place to `p` from which a visitor can walk everywhere else. */
  nearest(p: Pt): Pt {
    const k = this.open(p, 900)
    return k < 0 ? p : [this.cost.x(k % this.cost.w), this.cost.z((k / this.cost.w) | 0)]
  }

  private open(p: Pt, reach = 60) {
    for (let r = 0; r < reach; r++) {
      const n = Math.max(1, r * 7)
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2
        const i = this.cost.index(p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * r)
        if (i >= 0 && this.cost.data[i]) return i
      }
    }
    return -1
  }

  find(a: Pt, b: Pt): Pt[] | null {
    const { cost, best, from } = this
    const w = cost.w
    const start = this.open(a)
    const goal = this.open(b)
    if (start < 0 || goal < 0) return null
    best.fill(Infinity)
    const gx = goal % w
    const gz = (goal / w) | 0
    const guess = (k: number) => {
      const dx = Math.abs((k % w) - gx)
      const dz = Math.abs(((k / w) | 0) - gz)
      return 10 * (Math.max(dx, dz) + 0.414 * Math.min(dx, dz))
    }
    // Binary heap of cells keyed by estimated total cost.
    const heap: number[] = [start]
    const key: number[] = [guess(start)]
    const push = (k: number, v: number) => {
      let i = heap.length
      heap.push(k)
      key.push(v)
      while (i) {
        const p = (i - 1) >> 1
        if (key[p]! <= v) break
        heap[i] = heap[p]!
        key[i] = key[p]!
        i = p
      }
      heap[i] = k
      key[i] = v
    }
    const pop = () => {
      const top = heap[0]!
      const k = heap.pop()!
      const v = key.pop()!
      const n = heap.length
      if (n) {
        let i = 0
        for (;;) {
          let c = 2 * i + 1
          if (c >= n) break
          if (c + 1 < n && key[c + 1]! < key[c]!) c++
          if (key[c]! >= v) break
          heap[i] = heap[c]!
          key[i] = key[c]!
          i = c
        }
        heap[i] = k
        key[i] = v
      }
      return top
    }
    best[start] = 0
    from[start] = -1
    const done = new Uint8Array(cost.data.length)
    while (heap.length) {
      const k = pop()
      if (done[k]) continue
      if (k === goal) break
      done[k] = 1
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dz) continue
          const n = k + dz * w + dx
          const c = cost.data[n]
          if (!c || done[n]) continue
          if (dx && dz && (!cost.data[k + dx] || !cost.data[k + dz * w])) continue
          const g = best[k]! + c * (dx && dz ? 1.414 : 1)
          if (g < best[n]!) {
            best[n] = g
            from[n] = k
            push(n, g + guess(n))
          }
        }
      }
    }
    if (best[goal] === Infinity) return null
    const cells: Pt[] = []
    for (let k = goal; k >= 0; k = from[k]!) cells.push([cost.x(k % w), cost.z((k / w) | 0)])
    cells.reverse()
    return relax(cells)
  }
}

/** Rounds off the staircase left by a grid route. */
function relax(path: Pt[]): Pt[] {
  let p = path
  for (let n = 0; n < 2; n++) p = p.map((c, i) => (i && i < p.length - 1 ? [(p[i - 1]![0] + c[0] * 2 + p[i + 1]![0]) / 4, (p[i - 1]![1] + c[1] * 2 + p[i + 1]![1]) / 4] : c))
  return p.filter((_, i) => i % 2 === 0 || i === p.length - 1)
}

export function pathLength(path: Pt[]) {
  let s = 0
  for (let i = 1; i < path.length; i++) s += Math.hypot(path[i]![0] - path[i - 1]![0], path[i]![1] - path[i - 1]![1])
  return s
}
