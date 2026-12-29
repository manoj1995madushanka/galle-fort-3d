import * as THREE from 'three'
import { clamp, lerp, random, smooth } from './grid'

/** Everything here is drawn in code at start-up, so the site ships no image files. */

type Texel = (u: number, v: number) => [r: number, g: number, b: number, height: number]

/** Value noise that repeats every `n` cells. */
function tiling(seed: number, n: number) {
  const r = random(seed)
  const grid = Float32Array.from({ length: n * n }, () => r())
  return (u: number, v: number) => {
    const x = (((u * n) % n) + n) % n
    const y = (((v * n) % n) + n) % n
    const i = Math.floor(x) % n
    const j = Math.floor(y) % n
    const fx = x - Math.floor(x)
    const fy = y - Math.floor(y)
    const sx = fx * fx * (3 - 2 * fx)
    const sy = fy * fy * (3 - 2 * fy)
    const at = (a: number, b: number) => grid[(b % n) * n + (a % n)]!
    return lerp(lerp(at(i, j), at(i + 1, j), sx), lerp(at(i, j + 1), at(i + 1, j + 1), sx), sy)
  }
}
const fractal = (seed: number, n: number) => {
  const a = tiling(seed, n)
  const b = tiling(seed + 1, n * 2)
  const c = tiling(seed + 2, n * 4)
  return (u: number, v: number) => a(u, v) * 0.55 + b(u, v) * 0.3 + c(u, v) * 0.15
}

function bake(size: number, texel: Texel, relief: number) {
  const color = new Uint8Array(size * size * 4)
  const heights = new Float32Array(size * size)
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const k = j * size + i
      const [r, g, b, h] = texel(i / size, j / size)
      color[k * 4] = clamp(r, 0, 1) * 255
      color[k * 4 + 1] = clamp(g, 0, 1) * 255
      color[k * 4 + 2] = clamp(b, 0, 1) * 255
      color[k * 4 + 3] = 255
      heights[k] = h
    }
  }
  const bumps = new Uint8Array(size * size * 4)
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const at = (a: number, b: number) => heights[((b + size) % size) * size + ((a + size) % size)]!
      const dx = (at(i - 1, j) - at(i + 1, j)) * relief
      const dy = (at(i, j - 1) - at(i, j + 1)) * relief
      const l = Math.hypot(dx, dy, 1)
      const k = (j * size + i) * 4
      bumps[k] = (dx / l) * 127 + 128
      bumps[k + 1] = (dy / l) * 127 + 128
      bumps[k + 2] = (1 / l) * 127 + 128
      bumps[k + 3] = 255
    }
  }
  const make = (data: Uint8Array, srgb: boolean) => {
    const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.magFilter = THREE.LinearFilter
    t.minFilter = THREE.LinearMipmapLinearFilter
    t.generateMipmaps = true
    t.anisotropy = 8
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    t.needsUpdate = true
    return t
  }
  return { map: make(color, true), normalMap: make(bumps, false) }
}

function surface(size: number, metres: number, texel: Texel, relief: number, roughness: number) {
  const t = bake(size, texel, relief)
  t.map.repeat.setScalar(1 / metres)
  t.normalMap.repeat.setScalar(1 / metres)
  return new THREE.MeshStandardMaterial({ ...t, vertexColors: true, roughness, metalness: 0 })
}

/** Coursed blocks with a little width variation. Returns distance to the joint and an id for the block. */
function blocks(rows: number, cols: number, seed: number) {
  const r = random(seed)
  const jitter = Array.from({ length: rows * cols * 2 }, () => r())
  return (u: number, v: number) => {
    const row = Math.floor(v * rows) % rows
    const shift = (row % 2) * 0.5 + jitter[row * cols]! * 0.3
    const x = (((u * cols + shift) % cols) + cols) % cols
    const col = Math.floor(x)
    const fx = x - col
    const fy = v * rows - Math.floor(v * rows)
    const wobble = jitter[row * cols + col]!
    return { edge: Math.min(fx * 1.6, (1 - fx) * 1.6, fy, 1 - fy), id: wobble }
  }
}

export function makeMaterials() {
  const f1 = fractal(1, 8)
  const f2 = fractal(9, 6)
  const f3 = fractal(21, 16)

  const stoneBlocks = blocks(11, 5, 4)
  const stone = surface(512, 6, (u, v) => {
    const b = stoneBlocks(u + (f1(u, v) - 0.5) * 0.12, v + (f1(v, u) - 0.5) * 0.09)
    const joint = smooth(0.0, 0.2, b.edge)
    const n = f1(u * 2, v * 2)
    const moss = smooth(0.55, 0.8, f2(u, v)) * 0.45
    const g = 0.72 + b.id * 0.14 + n * 0.2
    const c = lerp(0.56, g, joint)
    return [lerp(c * 1.06, c * 0.72, moss), lerp(c, c * 0.8, moss), lerp(c * 0.88, c * 0.5, moss), joint * 0.7 + n * 0.5]
  }, 3.2, 0.95)

  const plaster = surface(256, 5, (u, v) => {
    const n = f1(u, v)
    const stain = smooth(0.5, 0.95, f2(u, v)) * 0.09
    const g = 0.93 + n * 0.07 - stain
    return [g, g * (1 - stain * 0.12), g * (1 - stain * 0.35), n * 0.5]
  }, 0.9, 0.92)

  // Half-round clay tiles, 4 columns to the metre.
  const roof = surface(256, 2, (u, v) => {
    const col = u * 8
    const row = v * 7
    const x = col - Math.floor(col)
    const y = row - Math.floor(row)
    const r = f3(Math.floor(col) / 8 + 0.03, Math.floor(row) / 7 + 0.07)
    const round = Math.sin(x * Math.PI)
    const lap = smooth(0, 0.14, y)
    const soot = smooth(0.5, 0.8, f2(u, v)) * 0.35
    const g = (0.62 + r * 0.42) * (0.58 + round * 0.42) * (0.66 + lap * 0.34) * (1 - soot)
    return [g, g, g, round * 0.8 + (1 - y) * 0.5]
  }, 2.6, 0.9)

  const pavers = blocks(16, 8, 12)
  const paving = surface(512, 3.2, (u, v) => {
    const b = pavers(u, v)
    const joint = smooth(0.03, 0.14, b.edge)
    const n = f3(u, v)
    const g = lerp(0.5, 0.72 + b.id * 0.2, joint) + (n - 0.5) * 0.16
    return [g, g * 0.985, g * 0.95, joint * 0.6 + n * 0.2]
  }, 1.4, 0.9)

  const asphalt = surface(256, 4, (u, v) => {
    const g = 0.78 + f3(u * 2, v * 2) * 0.34 - smooth(0.6, 0.8, f2(u, v)) * 0.1
    return [g, g, g, f3(u * 3, v * 3)]
  }, 1, 0.95)

  const ground = surface(512, 7, (u, v) => {
    const n = f3(u * 3, v * 3)
    const g = 0.72 + f1(u, v) * 0.26 + n * 0.26
    return [g, g, g, n + f1(u * 2, v * 2)]
  }, 1.8, 1)

  const plain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 })
  const openings = openingsMaterials()
  return { stone, plaster, roof, paving, asphalt, ground, plain, ...openings }
}
export type Materials = ReturnType<typeof makeMaterials>

/** Cells of the doors-and-windows sheet, as [u0, v0, u1, v1]. */
const cell = (i: number, j: number) => [i / 4 + 0.004, 1 - (j + 1) / 2 + 0.004, (i + 1) / 4 - 0.004, 1 - j / 2 - 0.004] as const
export const OPENING = {
  shutters: cell(0, 0), panes: cell(1, 0), door: cell(2, 0), shop: cell(3, 0),
  halfOpen: cell(0, 1), arched: cell(1, 1), gothic: cell(2, 1), sash: cell(3, 1),
} as const

function openingsMaterials() {
  const S = 256
  const paint = document.createElement('canvas')
  const glow = document.createElement('canvas')
  paint.width = glow.width = S * 4
  paint.height = glow.height = S * 4
  const c = paint.getContext('2d')!
  const g = glow.getContext('2d')!
  g.fillStyle = '#000'
  g.fillRect(0, 0, S * 4, S * 4)
  c.fillStyle = '#fff'
  c.fillRect(0, 0, S * 4, S * 4)

  const W = S
  const H = S * 2
  const each = (i: number, j: number, draw: (c: CanvasRenderingContext2D) => void, light: (g: CanvasRenderingContext2D) => void) => {
    for (const [ctx, fn] of [[c, draw], [g, light]] as const) {
      ctx.save()
      ctx.translate(i * W, j * H)
      ctx.beginPath()
      ctx.rect(0, 0, W, H)
      ctx.clip()
      fn(ctx)
      ctx.restore()
    }
  }
  const frame = (x: CanvasRenderingContext2D) => {
    x.fillStyle = '#e9e9e6'
    x.fillRect(0, 0, W, H)
    x.strokeStyle = 'rgba(0,0,0,.35)'
    x.lineWidth = 5
    x.strokeRect(3, 3, W - 6, H - 6)
  }
  const louvres = (x: CanvasRenderingContext2D, x0: number, y0: number, w: number, h: number) => {
    x.fillStyle = '#d2d2d0'
    x.fillRect(x0, y0, w, h)
    x.fillStyle = 'rgba(0,0,0,.42)'
    for (let y = y0 + 16; y < y0 + h - 14; y += 13) x.fillRect(x0 + 13, y, w - 26, 5)
    x.fillStyle = '#d2d2d0'
    x.fillRect(x0, y0 + h * 0.48, w, 16)
    x.strokeStyle = 'rgba(0,0,0,.5)'
    x.lineWidth = 4
    x.strokeRect(x0 + 2, y0 + 2, w - 4, h - 4)
  }
  const glass = (x: CanvasRenderingContext2D, x0: number, y0: number, w: number, h: number, cols: number, rows: number) => {
    const sky = x.createLinearGradient(0, y0, 0, y0 + h)
    sky.addColorStop(0, '#4b5c63')
    sky.addColorStop(1, '#1b2429')
    x.fillStyle = sky
    x.fillRect(x0, y0, w, h)
    x.fillStyle = '#eeeeea'
    for (let k = 0; k <= cols; k++) x.fillRect(x0 + (w * k) / cols - 4, y0, 8, h)
    for (let k = 0; k <= rows; k++) x.fillRect(x0, y0 + (h * k) / rows - 4, w, 8)
  }
  const lamp = (x: CanvasRenderingContext2D, x0: number, y0: number, w: number, h: number, cols: number, rows: number) => {
    const warm = x.createLinearGradient(0, y0, 0, y0 + h)
    warm.addColorStop(0, '#ffdb9a')
    warm.addColorStop(1, '#e08a3c')
    x.fillStyle = warm
    x.fillRect(x0, y0, w, h)
    x.fillStyle = '#1a0f06'
    for (let k = 0; k <= cols; k++) x.fillRect(x0 + (w * k) / cols - 4, y0, 8, h)
    for (let k = 0; k <= rows; k++) x.fillRect(x0, y0 + (h * k) / rows - 4, w, 8)
  }
  const none = () => {}

  each(0, 0, (x) => {
    frame(x)
    louvres(x, 20, 20, W / 2 - 22, H - 40)
    louvres(x, W / 2 + 2, 20, W / 2 - 22, H - 40)
  }, none)
  each(1, 0, (x) => (frame(x), glass(x, 26, 26, W - 52, H - 52, 2, 4)), (x) => lamp(x, 26, 26, W - 52, H - 52, 2, 4))
  each(2, 0, (x) => {
    frame(x)
    glass(x, 24, 20, W - 48, 84, 4, 1)
    for (const s of [0, 1]) {
      const x0 = 24 + s * (W / 2 - 24)
      x.fillStyle = '#c9c9c6'
      x.fillRect(x0, 112, W / 2 - 24, H - 116)
      x.strokeStyle = 'rgba(0,0,0,.4)'
      x.lineWidth = 4
      for (const [y, h] of [[128, 150], [294, 192]] as const) x.strokeRect(x0 + 15, y, W / 2 - 54, h)
      x.strokeRect(x0, 112, W / 2 - 24, H - 116)
    }
  }, (x) => lamp(x, 24, 20, W - 48, 84, 4, 1))
  each(3, 0, (x) => {
    frame(x)
    glass(x, 16, 16, W - 32, 90, 3, 1)
    glass(x, 16, 116, W - 32, H - 120, 2, 1)
  }, (x) => (lamp(x, 16, 16, W - 32, 90, 3, 1), lamp(x, 16, 116, W - 32, H - 120, 2, 1)))
  each(0, 1, (x) => {
    frame(x)
    glass(x, W * 0.28, 24, W * 0.44, H - 48, 1, 4)
    louvres(x, 12, 20, W * 0.27, H - 40)
    louvres(x, W * 0.73 - 12, 20, W * 0.27, H - 40)
  }, (x) => lamp(x, W * 0.28, 24, W * 0.44, H - 48, 1, 4))
  const arch = (x: CanvasRenderingContext2D, pointed: boolean, inset: number) => {
    x.beginPath()
    x.moveTo(inset, H)
    const spring = pointed ? H * 0.36 : H * 0.27
    x.lineTo(inset, spring)
    if (pointed) {
      x.quadraticCurveTo(inset + 4, H * 0.12, W / 2, inset)
      x.quadraticCurveTo(W - inset - 4, H * 0.12, W - inset, spring)
    } else x.arc(W / 2, spring, W / 2 - inset, Math.PI, 0)
    x.lineTo(W - inset, H)
    x.closePath()
  }
  for (const [i, pointed] of [[1, false], [2, true]] as const) {
    each(i, 1, (x) => {
      x.fillStyle = '#f2f2ee'
      x.fillRect(0, 0, W, H)
      x.save()
      arch(x, pointed, 22)
      x.strokeStyle = 'rgba(0,0,0,.35)'
      x.lineWidth = 12
      x.stroke()
      x.clip()
      glass(x, 22, 10, W - 44, H - 10, pointed ? 2 : 3, 6)
      x.restore()
    }, (x) => {
      x.save()
      arch(x, pointed, 26)
      x.clip()
      lamp(x, 22, 10, W - 44, H - 10, pointed ? 2 : 3, 6)
      x.restore()
    })
  }
  each(3, 1, (x) => (frame(x), glass(x, 22, 22, W - 44, H - 44, 3, 6)), (x) => lamp(x, 22, 22, W - 44, H - 44, 3, 6))

  const tex = (canvas: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(canvas)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return t
  }
  const map = tex(paint)
  const windows = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.6 })
  const litWindows = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.6, emissiveMap: tex(glow), emissive: 0xffffff, emissiveIntensity: 0 })
  return { windows, litWindows }
}

/** A clump of leaves on a clear background. */
export function leafTexture(kind: 'broad' | 'palm') {
  const c = document.createElement('canvas')
  c.width = kind === 'palm' ? 128 : 256
  c.height = kind === 'palm' ? 512 : 256
  const x = c.getContext('2d')!
  const r = random(kind === 'palm' ? 5 : 8)
  if (kind === 'palm') {
    // One frond, stem up the middle, leaflets combed towards the tip (the top).
    for (let i = 0; i < 74; i++) {
      const t = i / 74
      const y = 505 - t * 470
      const len = 60 * Math.sin(Math.min(1, t * 1.9 + 0.28) * Math.PI * 0.5) * (1 - t ** 5)
      for (const s of [-1, 1]) {
        const g = 0.62 + r() * 0.38
        x.strokeStyle = `rgb(${215 * g},${225 * g},${170 * g})`
        x.lineWidth = 5.5
        x.lineCap = 'round'
        x.beginPath()
        x.moveTo(64, y)
        x.quadraticCurveTo(64 + s * len * 0.6, y - 16, 64 + s * len, y - 4 - r() * 14)
        x.stroke()
      }
    }
    x.strokeStyle = '#e8dfae'
    x.lineWidth = 6
    x.beginPath()
    x.moveTo(64, 512)
    x.lineTo(64, 30)
    x.stroke()
  } else {
    for (let i = 0; i < 230; i++) {
      const a = r() * Math.PI * 2
      const d = Math.sqrt(r()) * 104
      const g = 0.5 + r() * 0.5
      x.fillStyle = `rgb(${225 * g},${235 * g},${180 * g})`
      x.save()
      x.translate(128 + Math.cos(a) * d, 128 + Math.sin(a) * d)
      x.rotate(r() * Math.PI * 2)
      x.beginPath()
      x.ellipse(0, 0, 15 + r() * 7, 6.5 + r() * 3, 0, 0, Math.PI * 2)
      x.fill()
      x.restore()
    }
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

/** Repeating ripples for the water shader. */
export function rippleTexture() {
  const a = fractal(31, 7)
  const b = fractal(44, 11)
  return bake(256, (u, v) => {
    const h = 1 - Math.abs(a(u, v) * 2 - 1) + b(u, v) * 0.6
    return [h, h, h, h]
  }, 3).normalMap
}
