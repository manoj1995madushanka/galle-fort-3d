import * as THREE from 'three'
import type { Pt } from '../data'
import type { Terrain } from '../world/terrain'
import { resample } from '../world/ground'

const COUNT = 46
const GAP = 2.6

/** Yellow chevrons on the ground, pointing along the way to the next stop. */
export class Trail {
  readonly mesh: THREE.InstancedMesh
  private line: Pt[] = []
  private near = 0
  still = false
  constructor(private terrain: Terrain) {
    const shape = new THREE.Shape([[-0.32, 0.36], [0.08, 0], [-0.32, -0.36], [-0.02, -0.36], [0.38, 0], [-0.02, 0.36]].map(([x, y]) => new THREE.Vector2(x, y)))
    const material = new THREE.MeshBasicMaterial({ color: 0xffc233, transparent: true, opacity: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -20, side: THREE.DoubleSide, toneMapped: false })
    this.mesh = new THREE.InstancedMesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), material, COUNT)
    this.mesh.frustumCulled = false
    this.mesh.visible = false
  }
  set(path: Pt[] | null) {
    this.line = path ? resample(path, GAP / 2) : []
    this.near = 0
    this.mesh.visible = this.line.length > 1
  }
  /** Metres of path left, or null without a path. Also reports how far the visitor has strayed, and the point to head for. */
  update(x: number, z: number, elapsed: number): { left: number; astray: number; ahead: Pt } | null {
    const { line, mesh } = this
    if (line.length < 2) return null
    let best = Infinity
    const from = Math.max(0, this.near - 8)
    const until = Math.min(line.length, this.near + 60)
    for (let i = from; i < until; i++) {
      const d = Math.hypot(line[i]![0] - x, line[i]![1] - z)
      if (d < best) {
        best = d
        this.near = i
      }
    }
    const o = new THREE.Object3D()
    const n = new THREE.Vector3()
    const turn = new THREE.Quaternion()
    let k = 0
    for (let i = this.near + 3 - (this.near % 2); i + 1 < line.length && k < COUNT; i += 2) {
      const [a, b] = [line[i]!, line[i + 1]!]
      const at = (u: number, v: number) => this.terrain.standAt(u, v)
      const y = at(a[0], a[1])
      n.set(at(a[0] - 0.8, a[1]) - at(a[0] + 0.8, a[1]), 1.6, at(a[0], a[1] - 0.8) - at(a[0], a[1] + 0.8)).normalize()
      o.position.set(a[0], y + 0.13, a[1])
      o.quaternion.setFromUnitVectors(o.up, n).multiply(turn.setFromAxisAngle(o.up, -Math.atan2(b[1] - a[1], b[0] - a[0])))
      const wave = this.still ? 1 : 0.85 + 0.3 * Math.max(0, Math.sin(elapsed * 4 - k * 0.55))
      o.scale.setScalar(wave * (1 - (k / COUNT) * 0.35))
      o.updateMatrix()
      mesh.setMatrixAt(k++, o.matrix)
    }
    mesh.count = k
    mesh.instanceMatrix.needsUpdate = true
    return { left: (line.length - this.near) * (GAP / 2), astray: best, ahead: line[Math.min(line.length - 1, this.near + 7)]! }
  }
}
