export interface Passport {
  /** Landmark id to the day it was stamped, as YYYY-MM-DD. */
  stamps: Record<string, string>
}
const KEY = 'galle-fort.passport.v1'

export function parsePassport(text: string | null): Passport {
  try {
    const raw = JSON.parse(text ?? 'null') as unknown
    const stamps = (raw as Passport | null)?.stamps
    if (stamps && typeof stamps === 'object') {
      return { stamps: Object.fromEntries(Object.entries(stamps).filter(([, day]) => typeof day === 'string' && /^\d{4}-\d\d-\d\d$/.test(day))) }
    }
  } catch {
    /* unreadable: start again */
  }
  return { stamps: {} }
}
export function loadPassport(): Passport {
  try {
    return parsePassport(localStorage.getItem(KEY))
  } catch {
    return { stamps: {} } // private mode
  }
}
export function savePassport(p: Passport) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p))
  } catch {
    /* private mode: the passport lasts for this visit */
  }
}
export const today = (now = new Date()) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
