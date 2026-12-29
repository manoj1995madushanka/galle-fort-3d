import { describe, expect, it } from 'vitest'
import { LANDMARKS } from '../src/content/landmarks'
import { Router, pathLength } from '../src/world/route'
import { buildTerrain } from '../src/world/terrain'
import { layout } from './fort'

const t = buildTerrain(layout)
const router = new Router(t, layout)

describe('the walk', () => {
  it.each(LANDMARKS.map((l, i) => [l.name, LANDMARKS[(i + 1) % LANDMARKS.length]!.name, l, LANDMARKS[(i + 1) % LANDMARKS.length]!] as const))(
    'goes from %s to %s without steep steps',
    (_a, _b, a, b) => {
      const path = router.find(a.visit, b.visit)
      expect(path).not.toBeNull()
      const straight = Math.hypot(a.visit[0] - b.visit[0], a.visit[1] - b.visit[1])
      expect(pathLength(path!)).toBeLessThan(straight * 2.6 + 60)
      let step = 0
      for (let i = 1; i < path!.length; i++) step = Math.max(step, Math.abs(t.standAt(...path![i]!) - t.standAt(...path![i - 1]!)))
      expect(step).toBeLessThan(2.6)
    },
  )
})

describe('landing after a flight', () => {
  it.each([[250, 430], [-450, 100], [400, -100], [60, 157], [0, 0], [-500, -600]] as const)('from above %i, %i, ends where the lighthouse can be walked to', (x, z) => {
    const p = router.nearest([x, z])
    const path = router.find(p, [243, 306])
    expect(path).not.toBeNull()
    expect(Math.hypot(path![0]![0] - p[0], path![0]![1] - p[1])).toBeLessThan(1.5)
  })
  it('leaves every viewpoint where it is', () => {
    for (const l of LANDMARKS) expect(Math.hypot(router.nearest(l.visit)[0] - l.visit[0], router.nearest(l.visit)[1] - l.visit[1])).toBeLessThan(2.5)
  })
})
