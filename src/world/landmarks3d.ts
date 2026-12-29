import * as THREE from 'three'
import type { Pt } from '../data'
import { Mesher, rgb, type V } from './mesher'
import { roof } from './roofs'
import { FLAG_ROCK, MAIN_GATE, OLD_GATE, rampartTop, type Terrain } from './terrain'
import { OPENING, type Materials } from './textures'

type Cell = readonly [number, number, number, number]
type Side = '+x' | '-x' | '+z' | '-z'

const WHITE = rgb(0xf6f4ec)
const CREAM = rgb(0xf1e6c8)
const OCHRE = rgb(0xe6c27a)
const STONE = rgb(0xbdb09a)
const TILE = rgb(0xc27a56)
const WOOD = rgb(0x5b3b28)

/** A set of meshers sharing one frame, one for each material. */
class Kit {
  wall = new Mesher()
  stone = new Mesher()
  tile = new Mesher()
  plain = new Mesher()
  dark = new Mesher()
  lit = new Mesher()
  private all = [this.wall, this.stone, this.tile, this.plain, this.dark, this.lit]
  private origin: [number, number, number, number] = [0, 0, 0, 0]
  frame(x: number, y: number, z: number, angle: number) {
    this.origin = [x, y, z, angle]
    for (const m of this.all) m.frame(x, y, z, angle)
    return this
  }
  /** Puts an opening flat on a wall that faces `side`. (x, z) is its centre, y its sill. */
  opening(cell: Cell, side: Side, x: number, y: number, z: number, w: number, h: number, color = rgb(0xf4f2ea), glow = true) {
    const s = side.endsWith('x') ? 1 : 0
    const p = (k: number, up: number): V => (s ? [x, y + up, z + k] : [x + k, y + up, z])
    const flip = side === '+x' || side === '-z' ? 1 : -1
    ;(glow ? this.lit : this.dark).tint(color).quad(p((flip * w) / 2, 0), p((-flip * w) / 2, 0), p((-flip * w) / 2, h), p((flip * w) / 2, h), cell)
  }
  roof(x: number, z: number, hx: number, hz: number, y: number, turn: number, hip: boolean, pitch: number, overhang = 0.4, max = 9) {
    const [ox, oy, oz, a] = this.origin
    const wx = ox + x * Math.cos(a) - z * Math.sin(a)
    const wz = oz + x * Math.sin(a) + z * Math.cos(a)
    this.tile.tint(TILE)
    this.plain.tint(WOOD)
    const rise = roof(this.tile, this.plain, this.wall, { x: wx, z: wz, hx, hz, angle: a + turn }, oy + y, { hip, pitch, overhang, max })
    this.frame(ox, oy, oz, a)
    return rise
  }
  addTo(group: THREE.Group, m: Materials) {
    const pairs: [Mesher, THREE.Material][] = [[this.wall, m.plaster], [this.stone, m.stone], [this.tile, m.roof], [this.plain, m.plain], [this.dark, m.windows], [this.lit, m.litWindows]]
    for (const [mesher, material] of pairs) if (!mesher.empty) group.add(mesher.mesh(material))
  }
}

/** Mirrors the right half of an outline to make a whole gable, running anticlockwise from bottom left. */
const mirror = (half: Pt[]): Pt[] => [...half, ...half.filter((p) => p[0] > 0.001).reverse().map((p): Pt => [-p[0], p[1]])]

function scrollGable(w: number, h: number, top: number): Pt[] {
  const r = w / 2
  const k = top - h
  return mirror([
    [r, 0], [r, h], [r * 1.03, h + k * 0.03], [r * 0.98, h + k * 0.09], [r * 0.84, h + k * 0.13], [r * 0.72, h + k * 0.24], [r * 0.66, h + k * 0.4],
    [r * 0.7, h + k * 0.44], [r * 0.68, h + k * 0.5], [r * 0.54, h + k * 0.54], [r * 0.44, h + k * 0.66], [r * 0.41, h + k * 0.78], [r * 0.45, h + k * 0.81],
    [r * 0.34, h + k * 0.9], [r * 0.18, h + k * 0.97], [0, top],
  ])
}

/** A wall panel with a round-headed opening cut through it. */
function archPanel(half: number, y0: number, y1: number, open: number, spring: number): Pt[] {
  const arc: Pt[] = []
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14) * Math.PI
    arc.push([Math.cos(a) * open, spring + Math.sin(a) * open])
  }
  // Up the outside, then back down round the arch.
  return [[-half, y0], [-open, y0], ...arc.reverse(), [open, y0], [half, y0], [half, y1], [-half, y1]]
}

function plaque(draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  draw(canvas.getContext('2d')!)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  return new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshStandardMaterial({ map, roughness: 0.9 }))
}

export interface Landmarks3d {
  group: THREE.Group
  /** `night` runs from 0 by day to 1 after dark. */
  update(time: number, night: number): void
}

export function landmarkMeshes(t: Terrain, m: Materials): Landmarks3d {
  const group = new THREE.Group()
  const y = (x: number, z: number) => t.height.at(x, z)

  mainGate()
  warehouse()
  grooteKerk()
  allSaints()
  mosque()
  temple()
  memorial()
  const clock = clockTower()
  const beam = lighthouse()

  function mainGate() {
    const k = new Kit()
    const road = Math.atan2(MAIN_GATE.dir[1], MAIN_GATE.dir[0])
    k.frame(MAIN_GATE.at[0], 0, MAIN_GATE.at[1], road - Math.PI / 2)
    const top = rampartTop(...MAIN_GATE.at) + 1.05
    k.stone.tint(rgb(0xc3b59c)).slab(archPanel(5, 3.5, top, 2.75, 8.4), -0.6, 3.4)
    k.stone.tint(rgb(0xd8ccb4))
    k.stone.box(-5.1, top, -0.8, 5.1, top + 0.35, 3.6, true)
    k.stone.box(-5.1, top - 1.5, -0.78, 5.1, top - 1.2, -0.6, true)
    // Voussoirs round the arch.
    for (let i = 0; i < 13; i++) {
      const a = ((i + 0.5) / 13) * Math.PI
      const b = 0.105
      const p = (r: number, q: number): Pt => [Math.cos(q) * r, 8.4 + Math.sin(q) * r]
      k.stone.slab([p(2.75, a - b), p(3.45 + (i === 6 ? 0.35 : 0), a - b), p(3.45 + (i === 6 ? 0.35 : 0), a + b), p(2.75, a + b)], -0.74, -0.58)
    }
    k.addTo(group, m)
  }

  function warehouse() {
    const k = new Kit()
    const angle = Math.atan2(-27.8, 134.6)
    const [ox, oz] = [170.7, -105.55]
    k.frame(ox, 0, oz, angle)
    const L = 68.7
    const W = 10.5
    const gate = (OLD_GATE.at[0] - ox) * Math.cos(angle) + (OLD_GATE.at[1] - oz) * Math.sin(angle)
    const g = OLD_GATE.half
    const eaves = 15.2
    const spring = OLD_GATE.high + 2
    k.wall.tint(OCHRE)
    k.wall.box(-L, 1, -W, gate - g, eaves, W)
    k.wall.box(gate + g, 1, -W, L, eaves, W)
    k.wall.box(gate - g, spring + g - 0.1, -W, gate + g, eaves, W, true)
    k.roof(0, 0, L, W, eaves, 0, true, 0.5, 0.5, 5.4)
    k.frame(ox + Math.cos(angle) * gate, 0, oz + Math.sin(angle) * gate, angle)
    k.stone.tint(STONE)
    k.stone.slab(archPanel(g + 1.1, 2, spring + g + 0.9, g - 0.25, spring), W - 0.3, W + 0.35)
    k.stone.slab(archPanel(g + 1.1, 1, spring + g + 0.9, g - 0.25, spring), -W - 0.35, -W + 0.3)
    k.stone.tint(rgb(0xddd2bb)).box(-g - 1.4, spring + g + 0.9, W - 0.2, g + 1.4, spring + g + 1.25, W + 0.55, true)
    k.stone.box(-g - 1.4, spring + g + 0.9, -W - 0.55, g + 1.4, spring + g + 1.25, -W + 0.2, true)
    k.frame(ox, 0, oz, angle)
    // Windows on both floors, dropping with the street.
    for (let x = -L + 3; x < L - 2; x += 4.15) {
      if (Math.abs(x - gate) < g + 2.4) continue
      const [wx, wz] = [ox + x * Math.cos(angle) - (W + 2) * Math.sin(angle), oz + x * Math.sin(angle) + (W + 2) * Math.cos(angle)]
      const ground = Math.max(y(wx, wz), 5)
      const n = Math.round((x + L) / 4.15)
      k.opening(OPENING.halfOpen, '+z', x, 11.9, W + 0.05, 1.25, 2, rgb(0x5a6b52))
      k.opening(OPENING.shutters, '-z', x, 11.4, -W - 0.05, 1.2, 1.9, rgb(0x5a6b52), false)
      if (n % 2) k.opening(OPENING.shutters, '-z', x, 6.4, -W - 0.05, 1.2, 1.7, rgb(0x5a6b52), false)
      if (ground < 7.4) k.opening(n % 3 === 1 ? OPENING.door : OPENING.shutters, '+z', x, ground + (n % 3 === 1 ? 0.05 : 1.2), W + 0.05, 1.5, n % 3 === 1 ? 2.8 : 2, rgb(0x5a6b52))
    }
    k.stone.tint(rgb(0x9b8e79)).box(-L - 0.25, 1, W, gate - g - 1, 5.9, W + 0.22).box(gate + g + 1, 1, W, L + 0.25, 5.9, W + 0.22)
    k.stone.box(-L - 0.25, 1, -W - 0.4, gate - g - 1, 5, -W)
    k.stone.box(gate + g + 1, 1, -W - 0.4, L + 0.25, 5, -W)
    k.addTo(group, m)

    const crest = plaque((c) => {
      c.fillStyle = '#b9ab92'
      c.fillRect(0, 0, 512, 512)
      c.strokeStyle = '#6f624e'
      c.lineWidth = 12
      c.strokeRect(14, 14, 484, 484)
      c.fillStyle = '#5d513f'
      c.textAlign = 'center'
      c.font = '700 40px serif'
      c.fillText('ANNO MDCLXIX', 256, 470)
      c.lineWidth = 9
      c.beginPath()
      c.moveTo(166, 150)
      c.lineTo(346, 150)
      c.lineTo(346, 290)
      c.quadraticCurveTo(340, 390, 256, 418)
      c.quadraticCurveTo(172, 390, 166, 290)
      c.closePath()
      c.stroke()
      c.font = '700 124px serif'
      c.fillText('V', 256, 296)
      c.font = '700 84px serif'
      c.fillText('O', 214, 262)
      c.fillText('C', 300, 262)
      // The Galle rooster on its rock, and a lion each side.
      c.beginPath()
      c.ellipse(256, 134, 42, 14, 0, Math.PI, 0)
      c.fill()
      c.beginPath()
      c.moveTo(232, 122)
      c.quadraticCurveTo(212, 62, 240, 84)
      c.quadraticCurveTo(262, 104, 276, 62)
      c.lineTo(294, 70)
      c.lineTo(284, 80)
      c.quadraticCurveTo(286, 112, 262, 122)
      c.fill()
      for (const s of [-1, 1]) {
        c.beginPath()
        c.ellipse(256 + s * 138, 286, 27, 72, s * 0.22, 0, 7)
        c.ellipse(256 + s * 124, 196, 28, 28, 0, 0, 7)
        c.fill()
        c.fillRect(256 + s * 118 - 28, 256, 44, 12)
      }
    })
    const arms = plaque((c) => {
      c.fillStyle = '#c4b79f'
      c.fillRect(0, 0, 512, 512)
      c.fillStyle = c.strokeStyle = '#5d513f'
      c.lineWidth = 12
      c.strokeRect(14, 14, 484, 484)
      c.lineWidth = 9
      c.beginPath()
      c.arc(256, 262, 88, 0, 7)
      c.stroke()
      c.beginPath()
      c.moveTo(256, 174)
      c.lineTo(256, 350)
      c.moveTo(168, 262)
      c.lineTo(344, 262)
      c.stroke()
      c.beginPath()
      c.moveTo(196, 152)
      c.lineTo(188, 92)
      c.lineTo(226, 122)
      c.lineTo(256, 78)
      c.lineTo(286, 122)
      c.lineTo(324, 92)
      c.lineTo(316, 152)
      c.fill()
      for (const s of [-1, 1]) {
        c.beginPath()
        c.ellipse(256 + s * 146, 296, 28, 82, s * 0.2, 0, 7)
        c.ellipse(256 + s * 130, 194, 27, 27, 0, 0, 7)
        c.fill()
      }
      c.textAlign = 'center'
      c.font = '700 33px serif'
      c.fillText('DIEU ET MON DROIT', 256, 440)
    })
    for (const [mesh, side] of [[crest, 1], [arms, -1]] as const) {
      const out = side * (W + 0.42)
      mesh.position.set(ox + gate * Math.cos(angle) - out * Math.sin(angle), spring + g + 2.75, oz + gate * Math.sin(angle) + out * Math.cos(angle))
      mesh.rotation.y = -angle + (side > 0 ? 0 : Math.PI)
      group.add(mesh)
    }
  }

  function grooteKerk() {
    const k = new Kit()
    const base = y(25, -106) - 0.4
    k.frame(25, base, -106, Math.atan2(-0.357, 0.934))
    const [nl, nw, tl, tw, h] = [11.6, 7.4, 12.1, 4.7, 9.2]
    k.wall.tint(WHITE)
    k.wall.box(-nl, -1.5, -nw, nl, h, nw)
    k.wall.box(-tw, -1.5, -tl, tw, h, tl)
    k.roof(0, 0, nl - 0.4, nw, h, 0, false, 0.92, 0.35)
    k.roof(0, 0, tl - 0.4, tw, h, Math.PI / 2, false, 1.05, 0.35)
    k.wall.tint(WHITE)
    const a = Math.atan2(-0.357, 0.934)
    const nave = scrollGable(nw * 2 + 0.8, h, h + 8.6)
    const arm = scrollGable(tw * 2 + 0.7, h, h + 6.6)
    for (const s of [-1, 1]) {
      // Gables stand square to the ends of the nave and of the short arms.
      k.wall.frame(25 + Math.cos(a) * s * nl, base, -106 + Math.sin(a) * s * nl, a + Math.PI / 2).slab(nave, -0.4, 0.4)
      k.wall.frame(25 - Math.sin(a) * s * tl, base, -106 + Math.cos(a) * s * tl, a).slab(arm, -0.4, 0.4)
      k.frame(25, base, -106, a)
      const X = s * (nl + 0.45)
      const Z = s * (tl + 0.45)
      const sx: Side = s > 0 ? '+x' : '-x'
      const sz: Side = s > 0 ? '+z' : '-z'
      k.opening(OPENING.door, sx, X, 0.3, 0, 2.3, 4.2, rgb(0x6b4a30))
      k.opening(OPENING.arched, sx, X, 6, 0, 2.6, 4.8)
      for (const q of [-4.8, 4.8]) k.opening(OPENING.arched, sx, X, 2, q, 1.7, 4.6)
      k.opening(OPENING.door, sz, 0, 0.3, Z, 1.9, 3.7, rgb(0x6b4a30))
      k.opening(OPENING.arched, sz, 0, 5.4, Z, 2.2, 4.3)
      for (const q of [-8, 8]) k.opening(OPENING.arched, sz, q, 2, s * (nw + 0.05), 2, 5.2)
      k.plain.tint(rgb(0xffffff)).box(-nl - 0.6, h - 0.4, s * nw - 0.18, nl + 0.6, h - 0.05, s * nw + 0.18)
    }
    k.stone.tint(rgb(0xb0a690)).box(-nl - 1.6, -2, -nw - 1.2, nl + 1.6, 0.12, nw + 1.2)
    k.stone.box(-tw - 1.2, -2, -tl - 1.6, tw + 1.2, 0.14, tl + 1.6)
    k.addTo(group, m)
  }

  function allSaints() {
    const k = new Kit()
    const base = y(62, -29) - 0.3
    k.frame(62, base, -28.6, Math.atan2(-2.88, 14.6))
    const wall = rgb(0xe9d8ad)
    k.wall.tint(wall)
    k.wall.box(-17.4, -1.5, -4.7, 17.4, 8.6, 4.7) // nave and chancel
    k.wall.box(-17.4, -1.5, -7, -2.5, 4.6, 7) // aisles
    k.wall.box(-2.6, -1.5, -9.4, 11.2, 7.6, 9.4) // crossing
    k.roof(0, 0, 17.4, 4.7, 8.6, 0, false, 1.15, 0.45)
    k.roof(4.3, 0, 9.4, 6.9, 7.6, Math.PI / 2, false, 0.92, 0.45)
    k.tile.tint(TILE)
    for (const s of [1, -1]) {
      const a: V[] = [[-17.6, 4.4, s * 7.3], [-2.4, 4.4, s * 7.3], [-2.4, 6.9, s * 4.6], [-17.6, 6.9, s * 4.6]]
      if (s > 0) k.tile.quad(a[0]!, a[1]!, a[2]!, a[3]!)
      else k.tile.quad(a[1]!, a[0]!, a[3]!, a[2]!)
    }
    // The square bell turret over the crossing.
    k.wall.tint(wall).box(2.2, 8, -2.4, 6.6, 18.4, 2.4)
    k.plain.tint(rgb(0xf7efd8)).box(1.9, 17.9, -2.7, 6.9, 18.5, 2.7)
    k.tile.lathe(4.4, 0, [[3.7, 18.4], [0.05, 22.6]], 4)
    k.plain.tint(rgb(0x3c342b)).box(4.36, 22.4, -0.04, 4.44, 24, 0.04).box(4.36, 23.2, -0.4, 4.44, 23.3, 0.4)
    for (const s of [-1, 1]) {
      const sz: Side = s > 0 ? '+z' : '-z'
      const sx: Side = s > 0 ? '+x' : '-x'
      for (const x of [-15, -11.6, -8.2, -4.8]) k.opening(OPENING.gothic, sz, x, 1.2, s * 7.05, 1.25, 2.9)
      for (const x of [0.2, 4.3, 8.4]) k.opening(OPENING.gothic, sz, x, 1.4, s * 9.45, x === 4.3 ? 2.6 : 1.3, x === 4.3 ? 5.6 : 3.8)
      k.opening(OPENING.gothic, sx, s * 17.45, s > 0 ? 2.4 : 5, 0, 3.4, 5.4)
      for (const q of [-1, 1]) k.opening(OPENING.gothic, sz, 4.4 + q * 1, 14, s * 2.45, 1.1, 3)
      k.opening(OPENING.gothic, sx, 4.4 + s * 2.25, 14, 0, 1.6, 3)
      for (const x of [-17.2, -13.3, -9.9, -6.5]) k.wall.tint(wall).box(x - 0.35, -1.5, s * 7, x + 0.35, 3.6, s * 7.9)
    }
    k.opening(OPENING.gothic, '-x', -17.5, 0, 0, 2.2, 3.8, rgb(0x6b4a30), false)
    k.addTo(group, m)
  }

  function mosque() {
    const k = new Kit()
    const base = Math.min(y(190, 312), y(199, 284)) - 0.2
    k.frame(199.1, base, 284.3, Math.atan2(9.83, 23.68))
    const [w, d, h] = [12.6, 7.3, 10.4]
    k.wall.tint(WHITE).box(-w, -1.5, -d, w, h, d)
    k.wall.box(-w - 0.3, h, d - 0.7, w + 0.3, h + 1, d + 0.3).box(-w - 0.3, h, -d - 0.3, w + 0.3, h + 1, -d + 0.7)
    k.wall.box(-w - 0.3, h, -d, -w + 0.6, h + 1, d).box(w - 0.6, h, -d, w + 0.3, h + 1, d)
    k.wall.tint(rgb(0xcfc8b8)).box(-w + 0.6, h, -d + 0.6, w - 0.6, h + 0.05, d - 0.6)
    // Curved central pediment with the date, between two square towers.
    k.wall.tint(WHITE).slab(scrollGable(10, h - 0.2, h + 5.4), d + 0.1, d + 0.8)
    k.plain.tint(WHITE)
    for (const s of [-1, 1]) {
      const x = s * (w - 1.7)
      k.wall.tint(WHITE).box(x - 1.9, -1.5, d - 2.9, x + 1.9, h + 3.4, d + 0.95)
      k.plain.tint(CREAM).box(x - 2.15, h + 0.4, d - 3.15, x + 2.15, h + 0.75, d + 1.2)
      k.wall.tint(WHITE).box(x - 1.5, h + 3.4, d - 2.5, x + 1.5, h + 6.6, d + 0.55)
      k.plain.tint(CREAM).box(x - 2.1, h + 3.2, d - 3.1, x + 2.1, h + 3.55, d + 1.15).box(x - 1.75, h + 6.5, d - 2.75, x + 1.75, h + 6.85, d + 0.8)
      k.plain.tint(WHITE).lathe(x, d - 1, [[1.35, h + 6.85], [1.55, h + 7.6], [1.35, h + 8.5], [0.75, h + 9.3], [0.12, h + 9.9], [0.05, h + 11]], 16)
      for (const [side, ox, oz] of [['+z', 0, 1.56], [s > 0 ? '+x' : '-x', s * 1.51, 0]] as const) {
        k.opening(OPENING.arched, side, x + ox, h + 3.9, d - 0.98 + oz, 1.3, 2.2)
      }
      k.opening(OPENING.arched, '+z', x, 1, d + 1, 1.7, 3.6)
      k.opening(OPENING.arched, '+z', x, 6, d + 1, 1.5, 3)
      for (const z of [-4.8, -1.6, 1.6]) {
        k.opening(OPENING.arched, s > 0 ? '+x' : '-x', s * (w + 0.05), 1.1, z, 1.5, 3.3)
        k.opening(OPENING.arched, s > 0 ? '+x' : '-x', s * (w + 0.05), 6, z, 1.5, 2.9)
      }
    }
    for (const x of [-6.6, -3.3, 0, 3.3, 6.6]) {
      k.opening(x ? OPENING.arched : OPENING.door, '+z', x, x ? 1 : 0.2, d + 0.12 + (Math.abs(x) < 5 ? 0.75 : 0), x ? 1.7 : 2.2, x ? 3.5 : 4.3)
      k.opening(OPENING.arched, '+z', x, 6, d + 0.12 + (Math.abs(x) < 5 ? 0.75 : 0), 1.7, 3.1)
      k.plain.tint(CREAM).box(x - 1.65, -0.2, d + 0.75, x - 1.4, h, d + 1.05)
    }
    k.plain.tint(CREAM).box(-9.2, 5.05, d + 0.05, 9.2, 5.4, d + 1.15)
    k.plain.tint(WHITE).lathe(0, -1, [[3.1, h], [3.1, h + 1.5], [3.35, h + 1.7], [3.2, h + 3], [2.3, h + 4.3], [1, h + 5.1], [0.1, h + 5.6], [0.05, h + 7]], 24)
    k.addTo(group, m)
  }

  function temple() {
    const k = new Kit()
    const base = y(-181, 22) - 0.2
    // Front looks west, to Rampart Street.
    k.frame(-174, base, 22, Math.PI / 2)
    k.wall.tint(WHITE).box(-5.3, -1.2, -6.2, 5.3, 6.2, 6.2)
    k.roof(0, 0, 6.2, 5.3, 6.2, Math.PI / 2, false, 0.8, 0.4)
    k.wall.tint(WHITE).slab(scrollGable(11, 6.2, 12), 6.1, 6.7)
    for (const x of [-3.4, 0, 3.4]) {
      k.opening(x ? OPENING.arched : OPENING.door, '+z', x, 0.1, 6.75, x ? 1.5 : 2, x ? 3.6 : 3.9, x ? rgb(0xf4f2ea) : rgb(0x8a5a32))
      k.plain.tint(CREAM).box(x - 1.95, 0, 6.7, x - 1.65, 5.6, 7.0)
    }
    k.plain.box(4.7, 0, 6.7, 5, 5.6, 7)
    k.opening(OPENING.arched, '+z', 0, 6.6, 6.75, 1.5, 2.6)
    k.stone.tint(STONE).box(-5.8, -1.4, 6.2, 5.8, 0.08, 9)
    // Bell-shaped stupa with a stepped base and spire.
    k.frame(-181, y(-181, 9.5) - 0.2, 9.5, 0)
    k.plain.tint(WHITE).lathe(0, 0, [[3, -0.5], [3, 0.5], [2.7, 0.5], [2.7, 0.9], [2.45, 0.9], [2.45, 1.3], [2.2, 1.3], [2.22, 2.2], [2.05, 3], [1.6, 3.7], [0.95, 4.15], [0.6, 4.25]], 28)
    k.plain.box(-0.55, 4.2, -0.55, 0.55, 4.9, 0.55).lathe(0, 0, [[0.42, 4.9], [0.1, 6.7]], 12)
    k.plain.tint(rgb(0xe0b040)).lathe(0, 0, [[0.1, 6.7], [0.14, 6.85], [0.02, 7.4]], 8)
    k.addTo(group, m)
  }

  function memorial() {
    const k = new Kit()
    k.frame(-95.8, y(-95.8, -374), -374.1, 0)
    k.stone.tint(rgb(0xcfc6b4)).box(-1.6, -0.5, -1.6, 1.6, 0.5, 1.6).box(-1.1, 0.5, -1.1, 1.1, 1.1, 1.1)
    k.plain.tint(rgb(0xe9e3d4)).lathe(0, 0, [[0.85, 1.1], [0.55, 6.4], [0.05, 7.1]], 4)
    k.addTo(group, m)
  }

  function clockTower() {
    const k = new Kit()
    const base = Math.min(y(-202, -308), y(-198, -312), y(-206, -312)) - 0.3
    const angle = Math.atan2(-0.79, 6.97)
    k.frame(-202, base, -312.5, angle)
    const body = rgb(0xe8dcc0)
    const edge = rgb(0xf6f0e0)
    const tier = (r: number, y0: number, y1: number) => {
      k.wall.tint(body).box(-r, y0, -r, r, y1, r)
      k.plain.tint(edge)
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) k.plain.box(sx * r - 0.32, y0, sz * r - 0.32, sx * r + 0.32, y1, sz * r + 0.32)
      k.plain.box(-r - 0.55, y1 - 0.1, -r - 0.55, r + 0.55, y1 + 0.25, r + 0.55, true).box(-r - 0.35, y1 - 0.4, -r - 0.35, r + 0.35, y1 - 0.1, r + 0.35, true)
    }
    tier(3.2, -2, 6.6)
    tier(2.85, 6.8, 12.2)
    tier(2.6, 12.4, 18.2)
    // Open belfry: four corner piers under a cap.
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) k.wall.tint(body).box(sx * 1.75 - 0.5, 18.4, sz * 1.75 - 0.5, sx * 1.75 + 0.5, 21.8, sz * 1.75 + 0.5)
    k.plain.tint(edge).box(-2.6, 21.7, -2.6, 2.6, 22.1, 2.6, true)
    k.plain.tint(rgb(0x7f8a84)).lathe(0, 0, [[3, 22.1], [2.1, 23], [1.4, 23.9], [0.5, 24.5], [0.06, 24.9], [0.04, 25.8]], 8)
    k.plain.tint(rgb(0x6b5a3a)).lathe(0, 0, [[0.75, 19.3], [0.5, 19.8], [0.35, 20.6], [0.05, 20.8]], 12)
    for (const side of ['+x', '-x', '+z', '-z'] as const) {
      const s = side[0] === '+' ? 1 : -1
      const on = (r: number): [number, number] => (side[1] === 'x' ? [s * (r + 0.04), 0] : [0, s * (r + 0.04)])
      const [ax, az] = on(3.2)
      k.opening(side === '+z' ? OPENING.door : OPENING.arched, side, ax, 0.4, az, 2, 4.4, side === '+z' ? rgb(0x6b4a30) : undefined)
      const [bx, bz] = on(2.85)
      k.opening(OPENING.arched, side, bx, 7.7, bz, 1.7, 3.5)
    }
    k.addTo(group, m)

    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 256
    const c = canvas.getContext('2d')!
    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    const face = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffe9bd, emissiveIntensity: 0, roughness: 0.6 })
    for (let i = 0; i < 4; i++) {
      const dial = new THREE.Mesh(new THREE.CircleGeometry(1.55, 40), face)
      const turn = angle + (i * Math.PI) / 2
      dial.position.set(-202 - Math.sin(turn) * 2.68, base + 15.3, -312.5 + Math.cos(turn) * 2.68)
      dial.rotation.y = -turn
      group.add(dial)
    }
    let shown = -1
    return (night: number) => {
      face.emissiveIntensity = night * 0.8
      // Sri Lanka keeps UTC+5:30 all year.
      const minutes = Math.floor(Date.now() / 60000 + 330) % 720
      if (minutes === shown) return
      shown = minutes
      c.fillStyle = '#f7f4ea'
      c.fillRect(0, 0, 256, 256)
      c.strokeStyle = '#1e2326'
      c.lineWidth = 10
      c.beginPath()
      c.arc(128, 128, 120, 0, 7)
      c.stroke()
      c.fillStyle = '#1e2326'
      c.font = '700 30px serif'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      ;['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((n, i) => {
        c.save()
        c.translate(128, 128)
        c.rotate((i / 12) * Math.PI * 2)
        c.fillText(n, 0, -93)
        c.restore()
      })
      const hand = (turn: number, len: number, width: number) => {
        c.save()
        c.translate(128, 128)
        c.rotate(turn * Math.PI * 2)
        c.lineWidth = width
        c.lineCap = 'round'
        c.beginPath()
        c.moveTo(0, 16)
        c.lineTo(0, -len)
        c.stroke()
        c.restore()
      }
      hand(minutes / 720, 54, 11)
      hand((minutes % 60) / 60, 84, 7)
      map.needsUpdate = true
    }
  }

  function lighthouse() {
    const k = new Kit()
    const [x, z] = [273.8, 292.8]
    const base = Math.min(y(x + 3, z), y(x - 3, z), y(x, z - 3)) - 0.4
    k.frame(x, base, z, 0.35)
    k.stone.tint(rgb(0xd3cab6)).lathe(0, 0, [[4.4, -2], [4.2, 0.9], [2.6, 0.95]], 8)
    k.wall.tint(rgb(0xfaf9f4)).lathe(0, 0, [[2.75, 0.9], [2.55, 3], [1.85, 19.4]], 28)
    k.plain.tint(rgb(0xffffff)).lathe(0, 0, [[1.85, 19.2], [2.2, 19.7], [2.95, 20.2], [2.95, 20.45], [0.1, 20.46]], 28)
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2
      k.plain.box(Math.cos(a) * 2.85 - 0.025, 20.4, Math.sin(a) * 2.85 - 0.025, Math.cos(a) * 2.85 + 0.025, 21.45, Math.sin(a) * 2.85 + 0.025)
    }
    for (const h of [20.9, 21.4]) k.plain.lathe(0, 0, [[2.88, h], [2.88, h + 0.06], [2.8, h + 0.06]], 28)
    k.plain.lathe(0, 0, [[1.5, 20.45], [1.5, 21.3]], 20)
    k.plain.tint(rgb(0xe4e6e2)).lathe(0, 0, [[1.75, 23.9], [1.6, 24.3], [1.05, 25.2], [0.3, 25.8], [0.12, 26.1], [0.1, 26.5], [0.02, 27.2]], 20)
    k.opening(OPENING.door, '+z', 0, 1, 2.74, 1.1, 2.3, rgb(0x55707a))
    for (const [i, h] of [6.5, 11, 15.5].entries()) k.opening(OPENING.panes, '+z', 0, h, 2.44 - i * 0.2, 0.6, 1.1)
    k.addTo(group, m)

    const glass = new THREE.MeshStandardMaterial({ color: 0xcfe3e6, emissive: 0xffe2a0, emissiveIntensity: 0.05, roughness: 0.15, transparent: true, opacity: 0.75 })
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.42, 2.6, 16), glass)
    lantern.position.set(x, base + 22.6, z)
    group.add(lantern)

    // Two opposite shafts of light that fade with distance.
    const shaft = new THREE.CylinderGeometry(0.9, 17, 260, 18, 1, true)
    shaft.translate(0, -130, 0)
    shaft.rotateZ(Math.PI / 2)
    const light = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { power: { value: 0 } },
      vertexShader: 'varying float d; varying vec3 n; varying vec3 v; void main(){ d = length(position)/260.; vec4 p = modelViewMatrix*vec4(position,1.); v = normalize(-p.xyz); n = normalize(normalMatrix*normal); gl_Position = projectionMatrix*p; }',
      fragmentShader: 'uniform float power; varying float d; varying vec3 n; varying vec3 v; void main(){ float e = abs(dot(normalize(n),normalize(v))); gl_FragColor = vec4(vec3(1.,.9,.66)*power*pow(1.-clamp(d,0.,1.),2.2)*pow(e,1.6)*.6, 1.); }',
    })
    const beams = new THREE.Group()
    for (const s of [0, Math.PI]) {
      const b = new THREE.Mesh(shaft, light)
      b.rotation.y = s
      beams.add(b)
    }
    beams.position.copy(lantern.position)
    group.add(beams)
    return (time: number, night: number) => {
      beams.visible = night > 0.05
      light.uniforms.power!.value = night
      glass.emissiveIntensity = 0.05 + night * 3
      beams.rotation.y = -time * 0.42
    }
  }

  // Flagstaff on Flag Rock.
  const mast = new Mesher().frame(FLAG_ROCK.x + 2.5, FLAG_ROCK.y, FLAG_ROCK.z + 2.5).tint(rgb(0xe9e7e0))
  mast.lathe(0, 0, [[0.09, 0], [0.05, 7.5]], 8)
  group.add(mast.mesh(m.plain))

  return {
    group,
    update(time, night) {
      clock(night)
      beam(time, night)
    },
  }
}
