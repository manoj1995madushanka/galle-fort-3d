import { describe, expect, it } from 'vitest'
import { LANDMARKS, spoilsView } from '../src/content/landmarks'
import { parsePrefs } from '../src/play/prefs'
import { landmarkAt, nextStop } from '../src/play/tour'
import { FILTERS, placesFor } from '../src/ui/map'
import { buildTerrain } from '../src/world/terrain'
import { layout } from './fort'

const stamped = (...ids: string[]) => ({ stamps: Object.fromEntries(ids.map((id) => [id, '2026-12-29'])) })

describe('the guided walk', () => {
  it('starts at the first stop and moves on in order', () => {
    expect(nextStop(stamped())?.id).toBe(LANDMARKS[0]!.id)
    expect(nextStop(stamped('main-gate'), 'main-gate')?.id).toBe('clock-tower')
  })
  it('wraps round to stops left out, and ends when all are stamped', () => {
    const ids = LANDMARKS.map((l) => l.id)
    expect(nextStop(stamped(...ids.filter((id) => id !== 'temple')), 'sun-bastion')?.id).toBe('temple')
    expect(nextStop(stamped(...ids), 'temple')).toBeNull()
  })
  it.each(LANDMARKS)('$name can be stamped from its own viewpoint', (l) => expect(landmarkAt(...l.visit)?.id).toBe(l.id))
  it('offers nothing away from the sights', () => expect(landmarkAt(-250, -100)).toBeNull())
  it('keeps the visitor’s own spot clear of trees', () => {
    for (const l of LANDMARKS) expect(spoilsView(...l.visit)).toBe(true)
  })
})

describe('preferences', () => {
  it('survive missing, broken and out-of-date storage', () => {
    const fresh = parsePrefs(null)
    for (const text of ['', '{', 'null', '[]', '{"quality":"ultra","time":7,"sound":"yes"}']) expect(parsePrefs(text)).toEqual(fresh)
    expect(parsePrefs('{"time":"night","sound":false}')).toEqual({ ...fresh, time: 'night', sound: false })
  })
})

describe('the map', () => {
  const terrain = buildTerrain(layout)
  it.each(FILTERS)('lists places inside the fort for %s', (filter) => {
    const places = placesFor(filter, layout, terrain)
    expect(places.length).toBeGreaterThan(3)
    expect(new Set(places.map((p) => p.id)).size).toBe(places.length)
    if (filter !== 'see') for (const p of places) expect(terrain.inFort(...p.at)).toBe(true)
  })
})
