import type { Kind, Landmark } from '../content/landmarks'
import { hash } from '../world/grid'

/** Line drawings on a 48 by 48 grid. */
const ART: Record<Kind, string> = {
  gate: '<path d="M7 40V15h34v25M7 15v-4h5v4M18 15v-4h5v4M25 15v-4h5v4M36 15v-4h5v4M16 40V29a8 8 0 0 1 16 0v11M4 40h40"/>',
  tower: '<path d="M17 41V13l7-6 7 6v28M14 41h20M17 25h14M17 33h14M22 41v-5h4v5"/><circle cx="24" cy="18.5" r="3.8"/><path d="M24 16.5v2l1.4 1"/>',
  bastion: '<path d="M5 38l5-18h28l5 18M10 20v-5h5v5M20 20v-5h8v5M33 20v-5h5v5M3 38h42M8 29h32M18 29l-1 9M30 29l1 9"/>',
  temple: '<path d="M10 38h28M13 38v-3h22v3M16 35c-1-9 3-14 8-15 5 1 9 6 8 15M22 20v-4h4v4M24 16V6M22 12h4M6 41h36"/>',
  church: '<path d="M10 41V25c4 0 4-4 6-6s3-1 4-5c1-3 2-4 4-5 2 1 3 2 4 5 1 4 2 3 4 5s2 6 6 6v16M7 41h34M20 41v-9a4 4 0 0 1 8 0v9"/><circle cx="24" cy="21" r="2.6"/>',
  mosque: '<path d="M8 41V19h7v22M33 41V19h7v22M15 27h18M8 19c0-4 7-4 7 0M33 19c0-4 7-4 7 0M11.500 16v-4M36.500 16v-4M17 27c0-9 14-9 14 0M24 20v-5M20 41v-7a4 4 0 0 1 8 0v7M5 41h38"/>',
  lighthouse: '<path d="M19 41l2-25h6l2 25M18 16h12M21 16v-5h6v5M20 11l4-4 4 4M15 41h18M20 28h8M31 12l9-3M31 14l9 3M17 12L8 9M17 14l-9 3"/>',
  museum: '<path d="M6 18l18-9 18 9zM9 18v18M17 18v18M24 18v18M31 18v18M39 18v18M5 36h38M4 41h40"/>',
  house: '<path d="M5 22L12 12h24l7 10M8 22v19M40 22v19M5 41h38M8 26h32M14 26v15M20 26v15M28 26v15M34 26v15"/>',
  tree: '<path d="M24 42V24M24 33l-7-6M24 30l6-5M15 28c-7 0-9-8-3-10-1-7 7-10 11-6 5-5 13 0 11 6 6 2 5 10-2 10M16 42h16"/>',
  hospital: '<path d="M4 20L9 11h30l5 9zM7 20v21M41 20v21M4 41h40M7 30h34M15 20v21M24 20v21M33 20v21"/>',
  rock: '<path d="M6 40c2-8 6-10 9-16l5-2 6-1 6 5 4 7 6 7M22 21V6M22 7c4-2 6 2 11 0v7c-5 2-7-2-11 0M3 43c4-3 7 2 11 0s7 2 11 0 7 2 11 0 5 1 8 0"/>',
  square: '<path d="M24 41V25M12 22c-5-7 4-13 9-10 4-6 14-3 13 4 7 3 3 11-3 10-5 4-14 4-19-4M8 41h32M11 41v-5h9v5M28 41v-5h9v5"/>',
}
export const INKS = ['#a8322a', '#1f5f7a', '#2e6b45', '#6a3d78', '#9a5b16', '#1d3f63']

export function drawing(kind: Kind) {
  return `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ART[kind]}</svg>`
}

export const inkOf = (l: Landmark) => INKS[hash(l.id) % INKS.length]!
const date = (day: string) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y!, m! - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase()
}

/** A rubber stamp, slightly crooked, in its own ink. Unstamped places show a dashed outline. */
export function stampSvg(l: Landmark, day: string | undefined) {
  const h = hash(l.id)
  const tilt = ((h >> 4) % 17) - 8
  const round = (h >> 9) % 3
  const ink = day ? inkOf(l) : 'var(--faint)'
  const dash = day ? '' : 'stroke-dasharray="3 4"'
  const frame =
    round === 0
      ? `<circle cx="60" cy="60" r="55" ${dash}/>${day ? '<circle cx="60" cy="60" r="50" stroke-width="1"/>' : ''}`
      : round === 1
        ? `<rect x="6" y="14" width="108" height="92" rx="9" ${dash}/>${day ? '<rect x="11" y="19" width="98" height="82" rx="6" stroke-width="1"/>' : ''}`
        : `<path d="M60 4l49 28v56l-49 28-49-28V32z" ${dash}/>${day ? '<path d="M60 10.500l43.500 25v49L60 109.500l-43.500-25v-49z" stroke-width="1"/>' : ''}`
  const name = l.name.replace(/^(Old |National |Galle |Sudharmalaya |Meeran Jumma )/, (m) => (/(National|Galle|Old)/.test(m) && l.name.length < 17 ? m : ''))
  return `<svg class="stamp" viewBox="0 0 120 120" style="color:${ink};--tilt:${day ? tilt : 0}deg" role="img" aria-label="${l.name}, ${day ? `stamped ${date(day)}` : 'not yet visited'}">
    <g fill="none" stroke="currentColor" stroke-width="2.4">${frame}</g>
    <g transform="translate(36 ${day ? 25 : 30})" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" opacity="${day ? 1 : 0.55}">${ART[l.kind]}</g>
    ${day ? `<text x="60" y="85" text-anchor="middle" class="s-name" textLength="${Math.min(78, name.length * 7.2)}" lengthAdjust="spacingAndGlyphs">${name.toUpperCase()}</text><text x="60" y="96" text-anchor="middle" class="s-date">${date(day)}</text>` : ''}
  </svg>`
}
