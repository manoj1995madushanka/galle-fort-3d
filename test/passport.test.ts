import { expect, it } from 'vitest'
import { parsePassport, today } from '../src/play/passport'

it('reads a saved passport and drops anything damaged', () => {
  expect(parsePassport('{"stamps":{"temple":"2026-12-29","mosque":7}}').stamps).toEqual({ temple: '2026-12-29' })
  for (const bad of [null, '', '{', '[]', '{"stamps":3}']) expect(parsePassport(bad).stamps).toEqual({})
})
it('writes local days', () => expect(today(new Date(2026, 0, 5))).toBe('2026-01-05'))
