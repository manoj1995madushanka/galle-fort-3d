import * as THREE from 'three'
import type { Pt } from '../data'
import { clamp } from '../world/grid'
import { BOUNDS, slide, type Terrain } from '../world/terrain'

export type Mode = 'walk' | 'run' | 'fly'
const SPEED: Record<Mode, number> = { walk: 2.6, run: 6.5, fly: 26 }
const EYE = 1.66

/** The visitor: position, view and every way of moving. */
export class Walker {
  x = 0
  z = 0
  y = 0
  yaw = 0
  pitch = 0
  mode: Mode = 'walk'
  /** Metres walked, for footsteps. */
  stride = 0
  moving = false
  enabled = false
  /** Joystick, each axis from -1 to 1. */
  stick: Pt = [0, 0]
  lift = 0
  onArrive?: () => void
  private keys = new Set<string>()
  private path: Pt[] | null = null
  private leg = 0
  private lookedAt = 0
  private bob = 0
  private gaze: Pt | null = null
  /** Leaves out head movement, for people who ask for less motion. */
  calm = false

  constructor(
    private camera: THREE.PerspectiveCamera,
    private terrain: Terrain,
    surface: HTMLElement,
    /** The closest spot from which the rest of the fort can be walked to. */
    private ground: (p: Pt) => Pt,
  ) {
    camera.rotation.order = 'YXZ'
    let drag = -1
    let px = 0
    let py = 0
    surface.addEventListener('pointerdown', (e) => {
      if (!this.enabled || drag >= 0) return
      drag = e.pointerId
      px = e.clientX
      py = e.clientY
      surface.setPointerCapture(e.pointerId)
      surface.classList.add('dragging')
    })
    surface.addEventListener('pointermove', (e) => {
      if (e.pointerId !== drag) return
      const k = (e.pointerType === 'touch' ? 0.0052 : 0.0036) * (camera.fov / 62)
      this.yaw += (e.clientX - px) * k
      this.pitch = clamp(this.pitch + (e.clientY - py) * k, -1.35, 1.35)
      px = e.clientX
      py = e.clientY
      this.lookedAt = performance.now()
      this.gaze = null
    })
    const drop = (e: PointerEvent) => {
      if (e.pointerId !== drag) return
      drag = -1
      surface.classList.remove('dragging')
    }
    surface.addEventListener('pointerup', drop)
    surface.addEventListener('pointercancel', drop)

    addEventListener('keydown', (e) => {
      if (!this.enabled || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.target instanceof HTMLElement && e.target.closest('[role=dialog]')) return
      if (/^(Key[WASDEQ]$|Arrow|Shift)/.test(e.code)) {
        this.keys.add(e.code)
        if (e.code.startsWith('Arrow')) e.preventDefault()
      }
    })
    addEventListener('keyup', (e) => this.keys.delete(e.code))
    addEventListener('blur', () => this.keys.clear())
  }

  get auto() {
    return this.path !== null
  }
  release() {
    this.keys.clear()
    this.stick = [0, 0]
    this.lift = 0
  }

  place(at: Pt, look: THREE.Vector3) {
    const p = this.ground(at)
    this.x = p[0]
    this.z = p[1]
    this.y = this.terrain.standAt(p[0], p[1]) + EYE
    this.path = null
    if (this.mode === 'fly') this.mode = 'walk'
    this.face(look)
  }
  private towards(look: THREE.Vector3): Pt {
    const dx = look.x - this.x
    const dz = look.z - this.z
    return [Math.atan2(-dx, -dz), clamp(Math.atan2(look.y - this.y, Math.hypot(dx, dz)), -0.9, 0.75)]
  }
  face(look: THREE.Vector3) {
    ;[this.yaw, this.pitch] = this.towards(look)
    this.gaze = null
  }
  /** Turns to look at something, unless the visitor moves or looks elsewhere. */
  turnTo(look: THREE.Vector3) {
    this.gaze = this.towards(look)
  }
  setMode(mode: Mode) {
    if (mode === 'fly') this.path = null
    if (this.mode === 'fly' && mode !== 'fly') {
      const p = this.ground([this.x, this.z])
      this.x = p[0]
      this.z = p[1]
    }
    if (this.mode !== 'fly' && mode === 'fly') this.lift = 0
    this.mode = mode
  }
  follow(path: Pt[]) {
    if (this.mode === 'fly') this.setMode('walk')
    this.path = path
    this.leg = 0
  }
  halt() {
    this.path = null
  }

  update(dt: number) {
    const down = (...codes: string[]) => (codes.some((c) => this.keys.has(c)) ? 1 : 0)
    let side = down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft') + this.stick[0]
    let ahead = down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown') - this.stick[1]
    const size = Math.hypot(side, ahead)
    if (size > 1) {
      side /= size
      ahead /= size
    }
    if (!this.enabled) side = ahead = 0
    const up = clamp(down('KeyE') - down('KeyQ') + this.lift, -1, 1)
    const fast = down('ShiftLeft', 'ShiftRight')
    const speed = this.mode === 'walk' && fast ? SPEED.run : SPEED[this.mode] * (this.mode === 'fly' && fast ? 2.2 : 1)
    const [sin, cos] = [Math.sin(this.yaw), Math.cos(this.yaw)]
    const from: Pt = [this.x, this.z]

    if (size > 0.05 && this.path) this.path = null
    if (this.mode === 'fly') {
      const flat = Math.cos(this.pitch)
      this.x = clamp(this.x + (side * cos - ahead * sin * flat) * speed * dt, BOUNDS.minX + 20, BOUNDS.maxX - 20)
      this.z = clamp(this.z + (-side * sin - ahead * cos * flat) * speed * dt, BOUNDS.minZ + 20, BOUNDS.maxZ - 20)
      const floor = Math.max(this.terrain.standAt(this.x, this.z), 0) + 2.2
      this.y = clamp(this.y + (ahead * Math.sin(this.pitch) + up * 0.6) * speed * dt, floor, 260)
    } else if (this.path && this.enabled) {
      this.along(dt)
    } else if (size > 0.05) {
      const p = slide(this.terrain.blocked, from, [this.x + (side * cos - ahead * sin) * speed * dt, this.z + (-side * sin - ahead * cos) * speed * dt])
      this.x = p[0]
      this.z = p[1]
    }

    const gone = Math.hypot(this.x - from[0], this.z - from[1])
    this.moving = gone > dt * 0.4
    if (this.mode !== 'fly') {
      this.stride += gone
      const target = this.terrain.standAt(this.x, this.z) + EYE
      this.y += (target - this.y) * (1 - Math.exp(-dt * (Math.abs(target - this.y) > 4 ? 3.2 : 11)))
    }
    if (size > 0.05 || this.path) this.gaze = null
    if (this.gaze) {
      const turn = this.gaze[0] - this.yaw
      const ease = 1 - Math.exp(-dt * 2.6)
      this.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * ease
      this.pitch += (this.gaze[1] - this.pitch) * ease
    }
    this.bob += ((this.moving && this.mode !== 'fly' ? 1 : 0) - this.bob) * Math.min(1, dt * 6)
    this.camera.position.set(this.x, this.y + (this.calm ? 0 : Math.sin(this.stride * 4.2) * 0.022 * this.bob), this.z)
    this.camera.rotation.set(this.pitch, this.yaw, 0)
  }

  private along(dt: number) {
    const path = this.path!
    while (this.leg < path.length && Math.hypot(path[this.leg]![0] - this.x, path[this.leg]![1] - this.z) < 1.4) this.leg++
    const goal = path[this.leg]
    if (!goal) {
      this.path = null
      this.onArrive?.()
      return
    }
    const d = Math.hypot(goal[0] - this.x, goal[1] - this.z)
    const step = Math.min(d, 4.4 * dt)
    this.x += ((goal[0] - this.x) / d) * step
    this.z += ((goal[1] - this.z) / d) * step
    if (performance.now() - this.lookedAt < 2500) return
    // Look where the path is heading a few steps on, not at the next kink.
    const on = path[Math.min(path.length - 1, this.leg + 4)]!
    let turn = Math.atan2(-(on[0] - this.x), -(on[1] - this.z)) - this.yaw
    turn = Math.atan2(Math.sin(turn), Math.cos(turn))
    this.yaw += turn * (1 - Math.exp(-dt * 1.9))
    this.pitch += (0.02 - this.pitch) * (1 - Math.exp(-dt * 1.2))
  }
}
