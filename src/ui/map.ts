import { LANDMARKS } from '../content/landmarks'
import type { Layout, Poi, Pt } from '../data'
import type { Terrain } from '../world/terrain'

const VIEW = { x: -392, z: -428, w: 742, h: 842 }
const points = (p: Pt[]) => p.map(([x, z]) => `${x.toFixed(1)},${z.toFixed(1)}`).join(' ')

/** The plan of the fort, drawn from the same data as the 3D world. */
export function mapArt(layout: Layout, terrain: Terrain) {
  const coast = layout.coastline.find((c) => !c.closed)!.path.filter((p) => Math.abs(p[0]) < 700 && p[1] > -900)
  const land: Pt[] = [...coast, [700, -900], [-700, -900]]
  const tint: Record<string, string> = { grass: 'm-green', park: 'm-green', garden: 'm-green', forest: 'm-wood', wood: 'm-wood', beach: 'm-sand', stadium: 'm-pitch', playground: 'm-green', bare_rock: 'm-rock' }
  const reef = layout.areas.filter((a) => a.type === 'reef')
  const near = (p: Pt) => p[1] > VIEW.z - 40
  return [
    ...reef.map((a) => `<polygon class="m-reef" points="${points(a.outline)}"/>`),
    `<polygon class="m-land" points="${points(land)}"/>`,
    `<polygon class="m-fort" points="${points(terrain.fort)}"/>`,
    ...layout.areas.filter((a) => tint[a.type] && a.outline.some(near)).map((a) => `<polygon class="${tint[a.type]}" points="${points(a.outline)}"/>`),
    ...layout.roads.filter((r) => !r.area && /^(residential|tertiary|primary|service|pedestrian)$/.test(r.type) && r.path.some(near)).map((r) => `<polyline class="m-road" stroke-width="${Math.min(r.width, 8)}" points="${points(r.path)}"/>`),
    ...layout.buildings.filter((b) => b.type !== 'wall' && b.footprint.some(near)).map((b) => `<polygon class="m-house" points="${points(b.footprint)}"/>`),
    `<polyline class="m-wall" points="${points(terrain.wall)}"/>`,
  ].join('')
}

export type Filter = 'see' | 'eat' | 'stay' | 'shop' | 'useful'
export const FILTERS: [Filter, string][] = [['see', 'Sights'], ['eat', 'Eat'], ['stay', 'Stay'], ['shop', 'Shop'], ['useful', 'Useful']]

const RULES: Record<Exclude<Filter, 'see'>, (p: Poi) => boolean> = {
  eat: (p) => /^(restaurant|cafe|fast_food|ice_cream|bar|pub)$/.test(p.type),
  stay: (p) => /^(hotel|guest_house|hostel)$/.test(p.type),
  shop: (p) => p.category === 'shop' && !/^(ticket|hairdresser|paint)$/.test(p.type),
  useful: (p) => /^(atm|bank|toilets|police|post_office|pharmacy|information|taxi|library)$/.test(p.type),
}

export interface Place {
  id: string
  name: string
  kind: string
  at: Pt
}
export function placesFor(filter: Filter, layout: Layout, terrain: Terrain): Place[] {
  if (filter === 'see') return LANDMARKS.map((l) => ({ id: l.id, name: l.name, kind: l.year, at: l.at }))
  const seen = new Set<string>()
  return layout.pois
    .filter((p) => RULES[filter](p) && terrain.inFort(p.position[0], p.position[1]))
    .filter((p) => !seen.has(p.name.toLowerCase()) && seen.add(p.name.toLowerCase()))
    .map((p) => ({ id: p.id, name: p.name, kind: label(p.type), at: p.position }))
}
const NAMES: Record<string, string> = { yes: 'Shop', jewelry: 'Jewellery', atm: 'Cash machine', clothes: 'Clothes and textiles', beverages: 'Drinks', interior_decoration: 'Homeware', bar: 'Bar', pub: 'Bar' }
function label(type: string) {
  const t = NAMES[type] ?? type.replace(/_/g, ' ')
  return t[0]!.toUpperCase() + t.slice(1)
}

export const googleLink = (name: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name}, Galle Fort, Sri Lanka`)}`

export function mapSvg(art: string, places: Place[], selected: string | null, you: { x: number; z: number; yaw: number }, numbered: boolean, done: (id: string) => boolean) {
  const pins = places
    .map((p, i) => {
      const on = p.id === selected
      const r = numbered ? 15 : on ? 12 : 8
      return `<g class="pin${on ? ' on' : ''}${numbered && done(p.id) ? ' done' : ''}" data-place="${p.id}" transform="translate(${p.at[0]} ${p.at[1]})"><circle r="24" class="hit"/><circle r="${r}"/>${numbered ? `<text dy="6.500">${i + 1}</text>` : ''}</g>`
    })
    .sort((a) => (a.includes('pin on') ? 1 : -1))
    .join('')
  return `<svg class="map" viewBox="${VIEW.x} ${VIEW.z} ${VIEW.w} ${VIEW.h}" role="img" aria-label="Map of the fort">${art}${pins}<g class="you" transform="translate(${you.x.toFixed(1)} ${you.z.toFixed(1)}) rotate(${((-you.yaw * 180) / Math.PI).toFixed(0)})"><path d="M0 0L-26 -62a68 68 0 0 1 52 0z" class="cone"/><circle r="11"/></g><g class="north" transform="translate(${VIEW.x + VIEW.w - 38} ${VIEW.z + 44})"><path d="M0 -24L9 6 0 0-9 6z"/><text y="26">N</text></g></svg>`
}
