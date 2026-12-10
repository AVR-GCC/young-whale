import { describe, expect, it } from 'vitest'
import {
  decodeTokenSlug,
  getTokenPath,
  getTokenSlugSearchPattern,
  normalizeTokenSlug,
} from './token-slug'

describe('token slugs', () => {
  it.each([
    ['lecoon', 'lecoon'],
    ['%20wif', ' wif'],
    ['agent%20city', 'agent city'],
    ['usd%C5%A7', 'usdŧ'],
    ['%E5%A6%96%E8%9D%B6', '妖蝶'],
    ['e/acc', 'e/acc'],
  ])('decodes %s', (encoded, decoded) => {
    expect(decodeTokenSlug(encoded)).toBe(decoded)
  })

  it('leaves malformed encodings unchanged', () => {
    expect(decodeTokenSlug('bad%slug')).toBe('bad%slug')
  })

  it('normalizes case and surrounding whitespace without changing internal whitespace', () => {
    expect(normalizeTokenSlug(' CRAWLER ')).toBe('crawler')
    expect(normalizeTokenSlug('AGENT CITY')).toBe('agent city')
  })

  it('escapes user-controlled LIKE wildcards', () => {
    expect(getTokenSlugSearchPattern('%20wif')).toBe('%wif%')
    expect(getTokenSlugSearchPattern('50%_off')).toBe('%50\\%\\_off%')
  })

  it.each([
    ['test', '/token/test'],
    ['LECOon', '/token/LECOon'],
    [' WIF', '/token/%20WIF'],
    ['AGENT CITY', '/token/AGENT%20CITY'],
    ['USDŧ', '/token/USD%C5%A7'],
    ['妖蝶-2', '/token/%E5%A6%96%E8%9D%B6-2'],
    ['E/ACC', '/token/E/ACC'],
  ])('builds an encoded path for %s', (slug, path) => {
    expect(getTokenPath(slug)).toBe(path)
  })
})
