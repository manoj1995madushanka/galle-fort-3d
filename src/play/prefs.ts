import { TIMES, type Time } from '../world/sky'
import type { Quality } from '../world/world'

export interface Prefs {
  quality: Quality | 'auto'
  time: Time
  sound: boolean
  names: boolean
}
const KEY = 'galle-fort.prefs.v1'
const FRESH: Prefs = { quality: 'auto', time: 'morning', sound: true, names: true }

export function parsePrefs(text: string | null): Prefs {
  let raw: Partial<Prefs> = {}
  try {
    raw = (JSON.parse(text ?? '{}') as Partial<Prefs> | null) ?? {}
  } catch {
    /* unreadable: use the defaults */
  }
  return {
    quality: (['auto', 'low', 'medium', 'high'] as const).find((q) => q === raw.quality) ?? FRESH.quality,
    time: TIMES.find((t) => t === raw.time) ?? FRESH.time,
    sound: typeof raw.sound === 'boolean' ? raw.sound : FRESH.sound,
    names: typeof raw.names === 'boolean' ? raw.names : FRESH.names,
  }
}
export function loadPrefs(): Prefs {
  try {
    return parsePrefs(localStorage.getItem(KEY))
  } catch {
    return { ...FRESH }
  }
}
export function savePrefs(p: Prefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p))
  } catch {
    /* private mode */
  }
}
