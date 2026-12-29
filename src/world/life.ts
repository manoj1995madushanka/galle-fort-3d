import { spoilsView } from '../content/landmarks'
import * as THREE from 'three'
import type { Layout, Pt } from '../data'
import { lerp } from './grid'
import { Mesher, rgb } from './mesher'
import type { Terrain } from './terrain'
import type { Materials } from './textures'

interface Node {
  p: Pt
  next: { to: number; width: number }[]
}

/** The streets as a graph that walkers and tuk-tuks wander over. */
function streetGraph(layout: Layout, t: Terrain, allow: RegExp) {
  const nodes: Node[] = []
  const ids = new Map<string, number>()
  const id = (p: Pt) => {
    const key = p.join()
    let i = ids.get(key)
    if (i === undefined) {
      ids.set(key, (i = nodes.length))
      nodes.push({ p, next: [] })
    }
    return i
  }
  for (const r of layout.roads) {
    if (r.area || !allow.test(r.type)) continue
    for (let i = 0; i + 1 < r.path.length; i++) {
      const [a, b] = [r.path[i]!, r.path[i + 1]!]
      const mid: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
      if (![a, b, mid].every((p) => t.inFort(p[0], p[1]) && !t.blocked.near(p[0], p[1], 1))) continue
      const [m, n] = [id(a), id(b)]
      nodes[m]!.next.push({ to: n, width: r.width })
      nodes[n]!.next.push({ to: m, width: r.width })
    }
  }
  return nodes
}

class Wanderer {
  x = 0
  z = 0
  heading = 0
  phase: number
  private from: number
  private to: number
  private s = 0
  private width = 4
  constructor(private nodes: Node[], private rnd: () => number, private side: number, readonly speed: number) {
    do this.from = Math.floor(rnd() * nodes.length)
    while (!nodes[this.from]!.next.length)
    this.to = this.from
    this.phase = rnd() * 6
    this.turn()
    this.s = rnd()
    this.step(0, true)
  }
  private turn() {
    const here = this.nodes[this.to]!
    const options = here.next.filter((n) => n.to !== this.from)
    const pick = (options.length ? options : here.next)[Math.floor(this.rnd() * (options.length || here.next.length))]!
    this.from = this.to
    this.to = pick.to
    this.width = pick.width
    this.s = 0
  }
  step(dt: number, snap = false) {
    let a = this.nodes[this.from]!.p
    let b = this.nodes[this.to]!.p
    let len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 0.1
    this.s += (dt * this.speed) / len
    this.phase += dt * this.speed
    if (this.s >= 1) {
      this.turn()
      a = this.nodes[this.from]!.p
      b = this.nodes[this.to]!.p
      len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 0.1
    }
    const dx = (b[0] - a[0]) / len
    const dz = (b[1] - a[1]) / len
    // Sri Lanka keeps left.
    const off = -Math.max(0, this.width / 2 - 1.1) * this.side
    const x = lerp(a[0], b[0], this.s) - dz * off
    const z = lerp(a[1], b[1], this.s) + dx * off
    const ease = snap ? 1 : 1 - Math.exp(-dt * 3.5)
    this.x += (x - this.x) * ease
    this.z += (z - this.z) * ease
    let turn = Math.atan2(dz, dx) - this.heading
    turn = Math.atan2(Math.sin(turn), Math.cos(turn))
    this.heading += turn * (snap ? 1 : 1 - Math.exp(-dt * 5))
  }
}

const SHIRTS = [0xf2f0ea, 0xd9e2e4, 0x35607a, 0xc2503f, 0xe2b04a, 0x5e7f5a, 0xe8d9c0, 0x7f5876, 0x2e3a44, 0xe58f6a, 0x9cc2bd]
const LOWER = [0x3a4450, 0x6b5a48, 0xf0ece0, 0x8a3e33, 0x2c4b57, 0xb59a6e, 0x51415c, 0x9a9b93]
const SKIN = [0x7a4f35, 0x8c5d40, 0x6a432c, 0xa9785a, 0xd9ab8b, 0xe6bfa3]
const HAIR = [0x17120f, 0x221a15, 0x2a1d14, 0x6e4c2c, 0xb79a68, 0x8b8680]

export function lifeMeshes(layout: Layout, t: Terrain, m: Materials, rnd: () => number, people: number) {
  const group = new THREE.Group()
  const walkers = streetGraph(layout, t, /./)
  const lanes = streetGraph(layout, t, /^(residential|tertiary|primary)$/)

  // People, built from five parts so clothes, skin and hair can each take their own colour.
  const folk = Array.from({ length: people }, () => new Wanderer(walkers, rnd, rnd() < 0.5 ? 1 : -1, 0.75 + rnd() * 0.6))
  const size = folk.map(() => 0.93 + rnd() * 0.13)
  const part = (build: (m: Mesher) => void, colors: number[]) => {
    const mesher = new Mesher()
    build(mesher)
    const mesh = new THREE.InstancedMesh(mesher.geometry(), m.plain, folk.length)
    const c = new THREE.Color()
    folk.forEach((_, i) => mesh.setColorAt(i, c.setHex(colors[Math.floor(rnd() * colors.length)]!)))
    mesh.frustumCulled = false
    mesh.receiveShadow = true
    group.add(mesh)
    return mesh
  }
  const shirt = part((k) => {
    k.lathe(0, 0, [[0.15, 0.8], [0.17, 0.95], [0.2, 1.28], [0.15, 1.38], [0.05, 1.42]], 8)
    k.box(-0.06, 1.12, 0.18, 0.06, 1.36, 0.27).box(-0.06, 1.12, -0.27, 0.06, 1.36, -0.18)
  }, SHIRTS)
  const skin = part((k) => {
    k.lathe(0, 0, [[0.05, 1.38], [0.055, 1.45], [0.095, 1.5], [0.108, 1.58], [0.09, 1.66], [0.02, 1.7]], 8)
    k.box(-0.04, 0.84, 0.2, 0.04, 1.13, 0.27).box(-0.04, 0.84, -0.27, 0.04, 1.13, -0.2)
  }, SKIN)
  const hair = part((k) => k.lathe(-0.018, 0, [[0.112, 1.56], [0.118, 1.62], [0.095, 1.7], [0.02, 1.735]], 8), HAIR)
  const legs = [-1, 1].map((s) => part((k) => k.box(-0.075, -0.8, s * 0.085 - 0.07, 0.075, 0.04, s * 0.085 + 0.07), LOWER))
  // Matching trousers on both legs.
  legs[1]!.instanceColor!.copy(legs[0]!.instanceColor!)

  // Tuk-tuks.
  const rides = Array.from({ length: lanes.length ? 6 : 0 }, () => new Wanderer(lanes, rnd, 1, 3.6 + rnd()))
  const paint = [0xc6362c, 0x2f7d4f, 0x2a5fa0, 0xc6362c, 0xe2a92c, 0x2f7d4f]
  const tuks = rides.map((_, i) => {
    const k = new Mesher().tint(rgb(paint[i % paint.length]!))
    k.slab([[-1.25, 0.32], [0.95, 0.32], [1.3, 0.5], [1.34, 0.78], [1.05, 1], [0.72, 1.02], [0.55, 0.62], [-0.1, 0.55], [-0.2, 0.95], [-1.28, 1.0]], -0.6, 0.6)
    k.slab([[-1.3, 0.95], [-0.95, 0.95], [-0.95, 1.55], [-1.22, 1.55]], -0.6, 0.6)
    k.tint(rgb(0x1f2224)).slab([[-1.34, 1.52], [0.72, 1.55], [0.9, 1.6], [0.74, 1.74], [-1.1, 1.78], [-1.34, 1.68]], -0.64, 0.64)
    for (const z of [-0.58, 0.54]) k.slab([[1.02, 1], [1.08, 1], [0.8, 1.58], [0.74, 1.58]], z, z + 0.04).slab([[-0.3, 0.95], [-0.25, 0.95], [-0.25, 1.56], [-0.3, 1.56]], z, z + 0.04)
    k.tint(rgb(0x5a4334)).box(-0.95, 0.6, -0.5, -0.5, 0.82, 0.5).box(-0.98, 0.8, -0.5, -0.84, 1.24, 0.5).box(0.1, 0.62, -0.2, 0.42, 0.8, 0.2)
    k.tint(rgb(0x141414))
    const tyre = (x: number, z: number) => k.slab(Array.from({ length: 12 }, (_, j): Pt => [x + Math.cos((j / 12) * 6.283) * 0.24, 0.24 + Math.sin((j / 12) * 6.283) * 0.24]), z - 0.06, z + 0.06)
    tyre(1.05, 0)
    tyre(-0.85, 0.55)
    tyre(-0.85, -0.55)
    k.tint(rgb(0xf6edc8)).box(1.32, 0.68, -0.1, 1.37, 0.86, 0.1)
    // Driver.
    k.tint(rgb(0xe9e4d8)).box(0.12, 0.8, -0.19, 0.38, 1.24, 0.19).tint(rgb(0x7a4f35)).box(0.17, 1.25, -0.1, 0.37, 1.48, 0.1).tint(rgb(0x1a1512)).box(0.15, 1.42, -0.11, 0.36, 1.51, 0.11)
    const mesh = new THREE.Mesh(k.geometry(), m.plain)
    group.add(mesh)
    return mesh
  })

  // Soft shadows under everything that moves, since the big shadow map is drawn only once.
  const blob = new THREE.InstancedMesh(
    new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.26, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }),
    folk.length + rides.length,
  )
  blob.frustumCulled = false
  group.add(blob)

  // Outrigger canoes and day boats.
  const boats: { mesh: THREE.Mesh; x: number; z: number; turn: number }[] = []
  for (const [x, z, turn, s, color] of [
    [365, -260, 0.4, 1, 0x2a6f9e], [395, -330, 2.2, 1.1, 0xc4472f], [420, -215, 1.2, 0.9, 0xe0b23c], [350, -395, 0.2, 1, 0x2f7d5f], [470, -150, 2.8, 1.3, 0xf0ede2],
    [-560, 420, 0.9, 1.1, 0x2a6f9e], [330, 700, 2, 1.2, 0xc4472f], [760, 260, 0.6, 1.4, 0xf0ede2], [-760, -60, 1.7, 1.1, 0xe0b23c],
  ] as const) {
    const k = new Mesher().tint(rgb(color))
    const hull = (y: number, f: number): Pt[] => [[-3.4 * f, y], [-2.6 * f, y - 0.1], [2.4 * f, y - 0.1], [3.8 * f, y + 0.35]]
    k.slab([[-3.2, -0.3], [2.6, -0.3], [3.9, 0.95], [2.9, 0.7], [-3.4, 0.7]], -0.55, 0.55)
    k.tint(rgb(0xf4f1e7)).slab([...hull(0.82, 1), [2.9, 0.88], [-3.4, 0.88]], -0.6, 0.6)
    k.tint(rgb(0x6d5236)).box(-1.4, 0.8, -0.1, -1.25, 1, 3).box(1.2, 0.8, -0.1, 1.35, 1, 3).slab([[-2.2, -0.05], [2, -0.05], [2.4, 0.2], [2, 0.22], [-2.2, 0.22]], 2.9, 3.15)
    const mesh = new THREE.Mesh(k.geometry(), m.plain)
    mesh.scale.setScalar(s)
    mesh.castShadow = false
    group.add(mesh)
    boats.push({ mesh, x, z, turn })
  }

  // House crows and terns, drawn as flapping wings.
  const flock = Array.from({ length: 22 }, (_, i) => ({
    cx: [60, 280, -200, -90, 300][i % 5]! + rnd() * 60, cz: [370, 250, -300, 230, -150][i % 5]! + rnd() * 60,
    r: 16 + rnd() * 55, y: 17 + rnd() * 22, speed: (0.1 + rnd() * 0.12) * (rnd() < 0.5 ? -1 : 1), phase: rnd() * 6, size: 0.45 + rnd() * 0.3,
  }))
  const wings = new Float32Array(flock.length * 12 * 3)
  const birds = new THREE.BufferGeometry()
  birds.setAttribute('position', new THREE.BufferAttribute(wings, 3).setUsage(THREE.DynamicDrawUsage))
  const birdMesh = new THREE.Mesh(birds, new THREE.MeshBasicMaterial({ color: 0x23262b, side: THREE.DoubleSide }))
  birdMesh.frustumCulled = false
  group.add(birdMesh)

  const lamps = streetLamps(layout, t, m)
  group.add(lamps.group)

  const o = new THREE.Object3D()
  const leg = new THREE.Object3D()
  o.add(leg)
  const eye = new THREE.Vector3()

  return {
    group,
    update(dt: number, elapsed: number, camera: THREE.Camera, night: number) {
      camera.getWorldPosition(eye)
      folk.forEach((w, i) => {
        // Give way to the visitor.
        if (Math.hypot(w.x - eye.x, w.z - eye.z) > 1.3) w.step(dt)
        const y = t.standAt(w.x, w.z)
        const stride = Math.sin(w.phase * 4.4)
        o.position.set(w.x, y + Math.abs(stride) * 0.025, w.z)
        o.rotation.set(0, -w.heading, 0)
        o.scale.setScalar(size[i]!)
        o.updateMatrix()
        for (const p of [shirt, skin, hair]) p.setMatrixAt(i, o.matrix)
        legs.forEach((l, k) => {
          leg.position.set(0, 0.82, 0)
          leg.rotation.set(0, 0, (k ? stride : -stride) * 0.5)
          leg.updateMatrix()
          leg.matrixWorld.multiplyMatrices(o.matrix, leg.matrix)
          l.setMatrixAt(i, leg.matrixWorld)
        })
        o.position.y = y + 0.05
        o.scale.setScalar(0.34)
        o.updateMatrix()
        blob.setMatrixAt(i, o.matrix)
      })
      for (const p of [shirt, skin, hair, ...legs]) p.instanceMatrix.needsUpdate = true
      rides.forEach((w, i) => {
        const ahead = (eye.x - w.x) * Math.cos(w.heading) + (eye.z - w.z) * Math.sin(w.heading)
        const near = Math.hypot(eye.x - w.x, eye.z - w.z)
        if (!(near < 7 && ahead > 0)) w.step(dt)
        const y = t.standAt(w.x, w.z)
        const nose = t.standAt(w.x + Math.cos(w.heading) * 1.2, w.z + Math.sin(w.heading) * 1.2)
        const mesh = tuks[i]!
        mesh.position.set(w.x, y + 0.07, w.z)
        mesh.rotation.set(0, -w.heading, Math.atan2(nose - y, 1.2) * 0.8, 'YXZ')
        o.position.set(w.x, y + 0.06, w.z)
        o.rotation.set(0, -w.heading, 0)
        o.scale.set(1.5, 1, 0.8)
        o.updateMatrix()
        blob.setMatrixAt(folk.length + i, o.matrix)
      })
      blob.instanceMatrix.needsUpdate = true
      for (const b of boats) {
        b.mesh.position.set(b.x, Math.sin(elapsed * 0.9 + b.x) * 0.12 - 0.05, b.z)
        b.mesh.rotation.set(Math.sin(elapsed * 0.7 + b.z) * 0.05, b.turn + Math.sin(elapsed * 0.05 + b.x) * 0.25, Math.sin(elapsed * 0.8 + b.x) * 0.04)
      }
      birdMesh.visible = night < 0.6
      if (birdMesh.visible) {
        flock.forEach((b, i) => {
          const a = elapsed * b.speed + b.phase
          const x = b.cx + Math.cos(a) * b.r
          const z = b.cz + Math.sin(a) * b.r
          const y = b.y + Math.sin(elapsed * 0.4 + b.phase) * 2
          const s = Math.sign(b.speed)
          const [fx, fz] = [-Math.sin(a) * s, Math.cos(a) * s]
          const glide = Math.sin(elapsed * 0.6 + b.phase * 3) > 0.35 ? 0.15 : 1
          const flap = Math.sin(elapsed * 9 + b.phase * 7) * 0.55 * glide + 0.12
          const q = b.size
          const set = (k: number, f: number, r: number, u: number) => wings.set([x + fx * f * q - fz * r * q, y + u * q, z + fz * f * q + fx * r * q], (i * 12 + k) * 3)
          for (const [k, r] of [[0, 1], [6, -1]] as const) {
            set(k, 0.35, 0, 0)
            set(k + 1, -0.25, 0, 0)
            set(k + 2, 0.12, r * 0.6, flap * 0.8)
            set(k + 3, -0.25, 0, 0)
            set(k + 4, 0.12, r * 0.6, flap * 0.8)
            set(k + 5, -0.1, r * 1.25, flap * 1.1)
          }
        })
        birds.attributes.position!.needsUpdate = true
      }
      lamps.update(night)
    },
  }
}

function streetLamps(layout: Layout, t: Terrain, m: Materials) {
  const group = new THREE.Group()
  const spots: [number, number, number, number][] = []
  for (const r of layout.roads) {
    if (!/^(residential|tertiary|primary)$/.test(r.type) || r.path.length < 2) continue
    let left = 12
    for (let i = 0; i + 1 < r.path.length; i++) {
      const [a, b] = [r.path[i]!, r.path[i + 1]!]
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      const [dx, dz] = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
      let s = left
      for (; s < len; s += 27) {
        for (const side of [1, -1]) {
          const out = (r.width / 2 + 0.25) * side
          const x = a[0] + dx * s - dz * out
          const z = a[1] + dz * s + dx * out
          if (t.blocked.near(x, z, 1) || spoilsView(x, z) || spots.some((p) => Math.hypot(p[0] - x, p[2] - z) < 15)) continue
          spots.push([x, t.standAt(x, z), z, Math.atan2(-dx * side, dz * side)])
          break
        }
      }
      left = s - len
    }
  }
  const post = new Mesher().tint(rgb(0x2b3335))
  post.lathe(0, 0, [[0.13, 0], [0.11, 0.35], [0.055, 0.5], [0.045, 4.1]], 7)
  post.box(-0.02, 3.95, -0.03, 0.75, 4.02, 0.03).box(0.55, 3.84, -0.12, 0.8, 3.97, 0.12)
  const posts = new THREE.InstancedMesh(post.geometry(), m.plain, spots.length)
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffd590 })
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 8, 6).translate(0.68, 3.8, 0), bulbMat, spots.length)
  const pools = new THREE.InstancedMesh(
    new THREE.CircleGeometry(6.5, 24).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -10,
      uniforms: { power: { value: 0 } },
      vertexShader: 'varying vec2 p; void main(){ p = position.xz/6.5; gl_Position = projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform float power; varying vec2 p; void main(){ float f = pow(max(0.,1.-length(p)),1.8); gl_FragColor = vec4(vec3(1.,.66,.32)*f*power*.34,1.); }',
    }),
    spots.length,
  )
  const o = new THREE.Object3D()
  const n = new THREE.Vector3()
  spots.forEach(([x, y, z, turn], i) => {
    o.position.set(x, y, z)
    o.rotation.set(0, -turn, 0)
    o.updateMatrix()
    posts.setMatrixAt(i, o.matrix)
    bulbs.setMatrixAt(i, o.matrix)
    // Lay the pool of light along the slope of the street.
    const cx = x + Math.cos(turn) * 1.2
    const cz = z + Math.sin(turn) * 1.2
    n.set(t.height.at(cx - 3, cz) - t.height.at(cx + 3, cz), 6, t.height.at(cx, cz - 3) - t.height.at(cx, cz + 3)).normalize()
    o.position.set(cx, t.height.at(cx, cz) + 0.22, cz)
    o.quaternion.setFromUnitVectors(o.up, n)
    o.updateMatrix()
    pools.setMatrixAt(i, o.matrix)
  })
  posts.castShadow = false
  group.add(posts, bulbs, pools)
  return {
    group,
    update(night: number) {
      bulbs.visible = pools.visible = night > 0.1
      ;(pools.material as THREE.ShaderMaterial).uniforms.power!.value = night
    },
  }
}
