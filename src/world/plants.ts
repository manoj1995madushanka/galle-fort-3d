import { spoilsView } from '../content/landmarks'
import * as THREE from 'three'
import type { Layout, Pt } from '../data'
import { inRing, noise } from './grid'
import { Mesher, rgb, type V } from './mesher'
import { BOUNDS, COVER, type Terrain } from './terrain'
import { leafTexture, type Materials } from './textures'

interface Spot {
  x: number
  y: number
  z: number
  size: number
}

const wind = { value: 0 }

function leafMaterial(kind: 'broad' | 'palm') {
  const m = new THREE.MeshStandardMaterial({ map: leafTexture(kind), alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true, roughness: 0.85 })
  m.onBeforeCompile = (s) => {
    s.uniforms.wind = wind
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float wind;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       float sway = max(position.y - 2., 0.) * ${kind === 'palm' ? '.018' : '.01'};
       transformed.x += sin(wind * 1.3 + instanceMatrix[3].x * .13 + position.z * .6) * sway;
       transformed.z += cos(wind * 1.05 + instanceMatrix[3].z * .11 + position.x * .5) * sway;`,
    )
  }
  return m
}

/** A coconut palm about 9 m tall, leaning a little. */
function palm(rnd: () => number) {
  const trunk = new Mesher()
  const leaves = new Mesher()
  const lean = (y: number): Pt => [((y / 9) ** 2) * 1.5, Math.sin(y * 0.3) * 0.15]
  for (let i = 0; i < 7; i++) {
    const y0 = (i / 7) * 9
    const y1 = ((i + 1) / 7) * 9
    const [x0, z0] = lean(y0)
    const [x1, z1] = lean(y1)
    const r0 = 0.24 - i * 0.017
    const r1 = 0.24 - (i + 1) * 0.017
    trunk.tint(rgb(i % 2 ? 0x8b7a64 : 0x7d6d59))
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2
      const b = ((k + 1) / 6) * Math.PI * 2
      trunk.quad([x0 + Math.cos(b) * r0, y0, z0 + Math.sin(b) * r0], [x0 + Math.cos(a) * r0, y0, z0 + Math.sin(a) * r0], [x1 + Math.cos(a) * r1, y1, z1 + Math.sin(a) * r1], [x1 + Math.cos(b) * r1, y1, z1 + Math.sin(b) * r1])
    }
  }
  const [tx, tz] = lean(9)
  trunk.tint(rgb(0x9a8a3c))
  for (let i = 0; i < 5; i++) trunk.lathe(tx + Math.cos(i * 1.3) * 0.28, tz + Math.sin(i * 1.3) * 0.28, [[0.02, 8.4], [0.15, 8.55], [0.15, 8.7], [0.02, 8.85]], 5)
  for (let i = 0; i < 17; i++) {
    const a = (i / 17) * Math.PI * 2 * 2.6 + rnd() * 0.3
    const lift = 0.95 - (i / 17) * 1.35
    const len = 3.7 + rnd() * 0.9
    const green = 0.75 + rnd() * 0.3
    leaves.tint(rgb(i > 13 ? 0x9a8f45 : 0x6f9440).map((v) => v * green) as [number, number, number])
    leaves.frame(tx, 9, tz, a)
    let x = 0
    let y = 0
    let pitch = lift
    const pts: Pt[] = [[0, 0]]
    for (let s = 0; s < 5; s++) {
      x += Math.cos(pitch) * (len / 5)
      y += Math.sin(pitch) * (len / 5)
      pitch -= 0.36
      pts.push([x, y])
    }
    for (let s = 0; s < 5; s++) {
      const [p, q] = [pts[s]!, pts[s + 1]!]
      const half = 0.62
      const n: V = [0, 1, 0]
      leaves.quad([p[0], p[1] - 0.14, half], [p[0], p[1] - 0.14, -half], [q[0], q[1] - 0.14, -half], [q[0], q[1] - 0.14, half], [0, s / 5, 1, (s + 1) / 5], [n, n, n, n])
    }
  }
  return { trunk, leaves }
}

/** A round-headed shade tree about 7 m tall. */
function broad(rnd: () => number, color: number) {
  const trunk = new Mesher().tint(rgb(0x6b5a48))
  const leaves = new Mesher()
  trunk.lathe(0, 0, [[0.42, -0.4], [0.27, 0.6], [0.2, 3]], 7)
  const blobs: [number, number, number, number][] = []
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rnd()
    const r = i ? 1.3 + rnd() * 0.7 : 0
    blobs.push([Math.cos(a) * r, 4.4 + rnd() * 1.3 + (i ? 0 : 0.8), Math.sin(a) * r, 1.35 + rnd() * 0.45])
    const [bx, by, bz] = blobs[i]!
    trunk.quad([-0.07, 2.4, 0], [0.07, 2.4, 0], [bx + 0.04, by, bz], [bx - 0.04, by, bz]).quad([0.07, 2.4, 0], [-0.07, 2.4, 0], [bx - 0.04, by, bz], [bx + 0.04, by, bz])
  }
  const base = rgb(color)
  for (const [bx, by, bz, br] of blobs) {
    for (let i = 0; i < 15; i++) {
      const u = rnd() * 2 - 1
      const a = rnd() * Math.PI * 2
      const s = Math.sqrt(1 - u * u)
      const n: V = [Math.cos(a) * s, u * 0.85 + 0.15, Math.sin(a) * s]
      const c = new THREE.Vector3(bx + n[0] * br * 0.78, by + n[1] * br * 0.7, bz + n[2] * br * 0.78)
      const t1 = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(new THREE.Vector3(...n)).normalize()
      const t2 = new THREE.Vector3(...n).cross(t1).normalize()
      const h = 0.85 + rnd() * 0.45
      const at = (p: number, q: number): V => c.clone().addScaledVector(t1, p * h).addScaledVector(t2, q * h).toArray() as V
      const shade = 0.55 + (c.y - 3) * 0.16 + rnd() * 0.18
      leaves.tint(base.map((v) => v * shade) as [number, number, number])
      const soft: V = [n[0] * 0.6, 0.75, n[2] * 0.6]
      leaves.quad(at(-1, -1), at(1, -1), at(1, 1), at(-1, 1), [0, 0, 1, 1], [soft, soft, soft, soft])
    }
  }
  return { trunk, leaves }
}

export function plantMeshes(layout: Layout, t: Terrain, m: Materials, rnd: () => number, richness: number) {
  const group = new THREE.Group()
  const palms: Spot[] = []
  const shade: Spot[] = []
  const shrubs: Spot[] = []
  const clear = (x: number, z: number, r: number) => {
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2
      if (t.blocked.near(x + Math.cos(a) * r, z + Math.sin(a) * r, 1)) return false
    }
    return !t.blocked.near(x, z, 1)
  }
  const put = (list: Spot[], x: number, z: number, size: number) => {
    list.push({ x, y: t.standAt(x, z) - 0.05, z, size })
    t.blocked.stroke([[x, z], [x, z]], 0.4, 1)
  }

  // Trees surveyed on the map come first. Those round Court Square are the big old ones.
  for (const [x, z] of layout.trees) put(shade, x, z, z < 15 && z > -100 && x > 200 && x < 300 ? 2 : 1.35)
  put(shade, 325, -21.6, 1.7) // the breadfruit tree

  const density: Record<string, number> = { forest: 60, wood: 70, park: 330, garden: 110, military: 260, playground: 900 }
  for (const a of layout.areas) {
    const each = density[a.type]
    if (!each) continue
    const xs = a.outline.map((p) => p[0])
    const zs = a.outline.map((p) => p[1])
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
    const n = (((x1 - x0) * (z1 - z0)) / each) * richness
    for (let i = 0; i < n; i++) {
      const x = x0 + rnd() * (x1 - x0)
      const z = z0 + rnd() * (z1 - z0)
      if (!inRing(x, z, a.outline) || !clear(x, z, 1.6) || t.street.near(x, z, 99) < 5 || spoilsView(x, z)) continue
      if (rnd() < 0.3) put(palms, x, z, 0.85 + rnd() * 0.5)
      else put(shade, x, z, 0.75 + rnd() * 0.6)
    }
  }
  // Back gardens inside the fort.
  for (let i = 0; i < 5200 * richness; i++) {
    const x = -340 + rnd() * 640
    const z = -300 + rnd() * 620
    if (t.cover.near(x, z) !== COVER.town || !clear(x, z, 1.3)) continue
    const s = t.street.near(x, z, 0)
    if (s < 5.5 || spoilsView(x, z)) continue
    const r = rnd()
    if (r < 0.2) put(palms, x, z, 0.8 + rnd() * 0.4)
    else if (r < 0.42) put(shade, x, z, 0.55 + rnd() * 0.45)
    else if (r < 0.7) shrubs.push({ x, y: t.height.at(x, z) - 2.3 * 0.42, z, size: 0.36 + rnd() * 0.22 })
  }
  // The town beyond the map's edge.
  const coast = layout.coastline.find((c) => !c.closed)!.path
  const land: Pt[] = [...coast, [2846, -5200], [-4081, -5200]]
  for (let i = 0; i < 1500 * richness; i++) {
    const x = -1900 + rnd() * 3900
    const z = BOUNDS.minZ - 8 - rnd() ** 1.7 * 1300
    if (!inRing(x, z, land)) continue
    ;(rnd() < 0.45 ? palms : shade).push({ x, y: 2.2, z, size: 1.1 + rnd() * 1.1 })
  }

  const dummy = new THREE.Object3D()
  const tint = new THREE.Color()
  const plant = (parts: { trunk: Mesher; leaves: Mesher }, spots: Spot[], leaf: THREE.Material) => {
    if (!spots.length) return
    for (const [mesher, material] of [[parts.trunk, m.plain], [parts.leaves, leaf]] as const) {
      const mesh = new THREE.InstancedMesh(mesher.geometry(), material, spots.length)
      spots.forEach((s, i) => {
        dummy.position.set(s.x, s.y, s.z)
        dummy.rotation.set(0, noise(s.x * 3.1, s.z * 3.1) * 12, 0)
        dummy.scale.set(s.size, s.size * (0.9 + noise(s.z, s.x) * 0.25), s.size)
        dummy.updateMatrix()
        mesh.setMatrixAt(i, dummy.matrix)
        mesh.setColorAt(i, tint.setScalar(0.8 + noise(s.x * 1.7, s.z * 1.7) * 0.4))
      })
      mesh.castShadow = true
      mesh.receiveShadow = true
      group.add(mesh)
    }
  }
  const broadLeaf = leafMaterial('broad')
  const palmLeaf = leafMaterial('palm')
  const split = <T,>(list: T[], n: number, k: number) => list.filter((_, i) => i % n === k)
  for (const k of [0, 1]) plant(palm(rnd), split(palms, 2, k), palmLeaf)
  const greens = [0x6d8f3c, 0x587f38, 0x7d9a48]
  for (const k of [0, 1, 2]) plant(broad(rnd, greens[k]!), split(shade, 3, k), broadLeaf)
  plant(broad(rnd, 0x7f9c44), shrubs, broadLeaf)

  return { group, update: (elapsed: number) => void (wind.value = elapsed) }
}
