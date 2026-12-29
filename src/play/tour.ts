import { LANDMARKS, type Landmark } from '../content/landmarks'
import type { Pt } from '../data'
import type { Passport } from './passport'

/** The next unstamped stop in walking order after `after`, wrapping round, or null when every stamp is in. */
export function nextStop(passport: Passport, after?: string): Landmark | null {
  const from = LANDMARKS.findIndex((l) => l.id === after) + 1
  for (let i = 0; i < LANDMARKS.length; i++) {
    const l = LANDMARKS[(from + i) % LANDMARKS.length]!
    if (!passport.stamps[l.id]) return l
  }
  return null
}

const REACH = 13
/** The landmark a visitor on foot is standing at, if any. */
export function landmarkAt(x: number, z: number): Landmark | null {
  let best: Landmark | null = null
  let d = REACH
  for (const l of LANDMARKS) {
    const m = Math.min(Math.hypot(l.visit[0] - x, l.visit[1] - z), Math.hypot(l.at[0] - x, l.at[1] - z))
    if (m < d) {
      d = m
      best = l
    }
  }
  return best
}

export const nearestLandmark = (x: number, z: number) =>
  LANDMARKS.reduce((a, b) => (dist(a.at, x, z) < dist(b.at, x, z) ? a : b))
const dist = (p: Pt, x: number, z: number) => Math.hypot(p[0] - x, p[1] - z)
