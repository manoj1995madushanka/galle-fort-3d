import * as THREE from 'three'
import { LANDMARKS, type Landmark } from '../content/landmarks'
import type { Terrain } from '../world/terrain'

const EAVES = 6.5

/** Names hanging in the view above each landmark, hidden when houses are in the way or names would overlap. */
export class Labels {
  on = true
  private readonly items: { l: Landmark; el: HTMLButtonElement; far: HTMLElement; top: THREE.Vector3; w: number; shown: boolean }[]
  private wait = 0
  private readonly v = new THREE.Vector3()

  constructor(private layer: HTMLElement, private terrain: Terrain, onPick: (l: Landmark) => void) {
    this.items = LANDMARKS.map((l) => {
      const el = document.createElement('button')
      el.type = 'button'
      el.tabIndex = -1 // the map lists the same places for keyboard users
      el.innerHTML = `${l.name}<small></small>`
      el.onclick = () => onPick(l)
      layer.append(el)
      const w = el.offsetWidth + 46
      el.hidden = true
      const aim = l.aim ?? 2
      return { l, el, far: el.firstElementChild as HTMLElement, top: new THREE.Vector3(l.at[0], terrain.standAt(...l.at) + (aim > 0 ? aim * 2 : 3) + 1.5, l.at[1]), w, shown: false }
    })
    layer.setAttribute('aria-hidden', 'true')
  }

  update(dt: number, camera: THREE.PerspectiveCamera, goal: string | undefined, here: string | undefined, flying: boolean) {
    const [w, h] = [this.layer.clientWidth, this.layer.clientHeight]
    this.wait -= dt
    if (this.wait < 0) {
      this.wait = 0.25
      this.choose(camera, goal, here, flying, w, h)
    }
    for (const i of this.items) {
      if (!i.shown) continue
      const p = this.v.copy(i.top).project(camera)
      i.el.style.transform = `translate(${((p.x + 1) * w) / 2}px, ${((1 - p.y) * h) / 2}px) translate(-50%, calc(-100% - 16px))`
    }
  }

  private choose(camera: THREE.PerspectiveCamera, goal: string | undefined, here: string | undefined, flying: boolean, w: number, h: number) {
    const taken: [number, number, number][] = []
    const eye = camera.position
    const order = this.items.map((i) => ({ i, d: i.top.distanceTo(eye) })).sort((a, b) => Number(b.i.l.id === goal) - Number(a.i.l.id === goal) || a.d - b.d)
    for (const { i, d } of order) {
      const next = i.l.id === goal
      const p = this.v.copy(i.top).project(camera)
      const [x, y] = [((p.x + 1) * w) / 2, ((1 - p.y) * h) / 2]
      let show = this.on && p.z < 1 && Math.abs(p.x) < 1.05 && y > 96 && y < h - 40 && (d > 24 || flying) && i.l.id !== here
      if (show && !next) show = d < (flying ? 900 : 300) && this.clear(eye, i.top)
      if (show) show = !taken.some(([a, b, c]) => Math.abs(a - x) < (c + i.w) / 2 && Math.abs(b - y) < 38)
      if (show) {
        taken.push([x, y, i.w])
        i.far.textContent = `${Math.round(d / 5) * 5} m`
      }
      i.el.classList.toggle('next', next)
      if (show !== i.shown) i.el.hidden = !(i.shown = show)
    }
  }

  /** Walks the line of sight over the plan of the town, treating every house as `EAVES` high. */
  private clear(eye: THREE.Vector3, to: THREE.Vector3) {
    const d = Math.hypot(to.x - eye.x, to.z - eye.z)
    for (let s = 3; s < d - 15; s += 2.5) {
      const t = s / d
      const x = eye.x + (to.x - eye.x) * t
      const z = eye.z + (to.z - eye.z) * t
      const y = eye.y + (to.y - eye.y) * t
      const ground = this.terrain.height.at(x, z)
      if (y < ground + (this.terrain.built.near(x, z, 1) ? EAVES : 0)) return false
    }
    return true
  }
}
