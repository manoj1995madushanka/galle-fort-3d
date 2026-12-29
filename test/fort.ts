import { readFileSync } from 'node:fs'
import { LAYERS, tidy, type Layout } from '../src/data'

export const layout = tidy(Object.fromEntries(
  LAYERS.map((n) => [n, JSON.parse(readFileSync(new URL(`../public/world/layout/${n}.json`, import.meta.url), 'utf8'))]),
) as unknown as Layout)
