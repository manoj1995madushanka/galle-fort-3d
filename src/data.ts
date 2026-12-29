export type Pt = [number, number]

export interface Building {
  id: string
  name: string | null
  type: string
  height: number
  heightIsGuess: boolean
  roof: string | null
  footprint: Pt[]
  holes: Pt[][]
  tags: Record<string, string>
}
export interface Road {
  id: string
  name: string | null
  type: string
  width: number
  area: boolean
  path: Pt[]
}
export interface Wall {
  id: string
  type: string
  closed: boolean
  path: Pt[]
}
export interface Area {
  id: string
  name: string | null
  type: string
  outline: Pt[]
  holes: Pt[][]
}
export interface Poi {
  id: string
  name: string
  category: string
  type: string
  position: Pt
  tags: Record<string, string>
}
export interface Layout {
  buildings: Building[]
  roads: Road[]
  walls: Wall[]
  areas: Area[]
  coastline: { closed: boolean; path: Pt[] }[]
  trees: Pt[]
  pois: Poi[]
}

export const LAYERS = ['buildings', 'roads', 'walls', 'areas', 'coastline', 'trees', 'pois'] as const

export async function loadLayout(base: string): Promise<Layout> {
  const parts = await Promise.all(
    LAYERS.map(async (name) => {
      const res = await fetch(`${base}world/layout/${name}.json`)
      if (!res.ok) throw new Error(`Could not load the ${name} layer (${res.status})`)
      return [name, await res.json()] as const
    }),
  )
  return tidy(Object.fromEntries(parts) as unknown as Layout)
}


/** Small corrections where the map and a walkable fort disagree. */
export function tidy(layout: Layout): Layout {
  // Drawn hard against the wall by the Akersloot Bastion. Trimmed by a metre so the rampart walk stays open.
  const tight = layout.buildings.find((b) => b.id === 'way/398205374')
  if (tight) tight.footprint = tight.footprint.map(([x, z]) => [Math.min(x, 312.9), z])
  return layout
}
