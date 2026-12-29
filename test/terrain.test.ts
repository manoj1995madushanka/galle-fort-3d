import { describe, expect, it } from 'vitest'
import { LANDMARKS } from '../src/content/landmarks'
import { MAIN_GATE, OLD_GATE, buildTerrain, nearestFree, rampartTop, slide } from '../src/world/terrain'
import { layout } from './fort'

const t = buildTerrain(layout)

describe('terrain', () => {
  it('finds the Main Gate opening in the wall', () => expect(t.gateSegments.size).toBe(2))
  it('puts the church on the highest ground and the sea below zero', () => {
    expect(t.height.at(26, -90)).toBeGreaterThan(11)
    expect(t.height.at(26, -90)).toBeGreaterThan(t.height.at(200, 250) + 5)
    expect(t.height.at(-450, 300)).toBeLessThan(-1)
  })
  it('stands visitors on top of the ramparts', () => {
    for (const [x, z] of [[-203, -390], [-331, -60], [-20, 283], [316, 60]] as const) expect(t.standAt(x, z)).toBeGreaterThan(rampartTop(x, z) - 0.6)
  })
  it('keeps the gates open and the walls shut', () => {
    expect(t.blocked.near(MAIN_GATE.at[0], MAIN_GATE.at[1])).toBe(0)
    expect(t.blocked.near(OLD_GATE.at[0], OLD_GATE.at[1])).toBe(0)
    expect(t.blocked.near(-329, 0)).toBe(1)
  })
  it('never lets a walker through a wall', () => {
    let p: [number, number] = [-320, -60]
    for (let i = 0; i < 400; i++) p = slide(t.blocked, p, [p[0] - 0.15, p[1]])
    expect(p[0]).toBeGreaterThan(-336)
  })
})

describe('landmarks', () => {
  it.each(LANDMARKS)('$name has open ground to stand on', (l) => {
    const p = nearestFree(t.blocked, l.visit)
    expect(Math.hypot(p[0] - l.visit[0], p[1] - l.visit[1])).toBeLessThan(4)
    expect(t.standAt(p[0], p[1])).toBeGreaterThan(1)
  })
  it('have unique ids', () => expect(new Set(LANDMARKS.map((l) => l.id)).size).toBe(LANDMARKS.length))
})
