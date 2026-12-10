import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { proxy } from '../proxy'

const mockFrom = vi.hoisted(() => vi.fn())

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({ from: mockFrom })),
}))

interface MockTokenRow {
  slug: string
  symbol: string
  published_at: string | null
}

function matchesIlike(value: string, pattern: string): boolean {
  let source = '^'
  for (let index = 0; index < pattern.length; index++) {
    const character = pattern[index]
    if (character === '\\') {
      index++
      source += pattern[index].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    } else if (character === '%') {
      source += '.*'
    } else if (character === '_') {
      source += '.'
    } else {
      source += character.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    }
  }
  return new RegExp(`${source}$`, 'iu').test(value)
}

function createTokenQuery(rows: MockTokenRow[]) {
  let results = [...rows]
  const query = {
    select: vi.fn(),
    eq: vi.fn((field: keyof MockTokenRow, value: unknown) => {
      results = results.filter((row) => row[field] === value)
      return query
    }),
    ilike: vi.fn((field: 'slug' | 'symbol', pattern: string) => {
      results = results.filter((row) => matchesIlike(row[field], pattern))
      return query
    }),
    maybeSingle: vi.fn(() => Promise.resolve({ data: results[0] ?? null, error: null })),
    then: (onfulfilled?: (value: { data: MockTokenRow[]; error: null }) => unknown) =>
      Promise.resolve({ data: results, error: null }).then(onfulfilled),
  }
  query.select.mockReturnValue(query)
  return query
}

let tokenQueries: ReturnType<typeof createTokenQuery>[] = []

function mockDatabase(tokens: MockTokenRow[]) {
  tokenQueries = []
  mockFrom.mockImplementation(() => {
    const query = createTokenQuery(tokens)
    tokenQueries.push(query)
    return query
  })
}

function published(slug: string, symbol = slug): MockTokenRow {
  return { slug, symbol, published_at: '2024-01-15T14:30:00Z' }
}

function rejected(slug: string, symbol = slug): MockTokenRow {
  return { slug, symbol, published_at: null }
}

describe('proxy', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockDatabase([])
  })

  it('adds noindex, follow header to URLs with filter params', async () => {
    const request = new NextRequest('http://localhost:3000/?filter=tech')
    const response = await proxy(request)

    expect(response.headers.get('X-Robots-Tag')).toBe('noindex, follow')
  })

  it('adds noindex, follow header to URLs with sort params', async () => {
    const request = new NextRequest('http://localhost:3000/?sort=score')
    const response = await proxy(request)

    expect(response.headers.get('X-Robots-Tag')).toBe('noindex, follow')
  })

  it('adds noindex, follow header to URLs with search params', async () => {
    const request = new NextRequest('http://localhost:3000/?search=bitcoin')
    const response = await proxy(request)

    expect(response.headers.get('X-Robots-Tag')).toBe('noindex, follow')
  })

  it('adds noindex, follow header to URLs with category params', async () => {
    const request = new NextRequest('http://localhost:3000/?category=meme')
    const response = await proxy(request)

    expect(response.headers.get('X-Robots-Tag')).toBe('noindex, follow')
  })

  it('does not add noindex header to clean URLs without filter/sort params', async () => {
    const request = new NextRequest('http://localhost:3000/')
    const response = await proxy(request)

    expect(response.headers.get('X-Robots-Tag')).toBeNull()
  })

  it('looks up token pages by slug', async () => {
    mockDatabase([published('bitcoin', 'BITCOIN')])

    const request = new NextRequest('http://localhost:3000/token/bitcoin')
    const response = await proxy(request)

    expect(response.status).toBe(200)
    expect(tokenQueries[0].eq).toHaveBeenCalledWith('slug', 'bitcoin')
    expect(tokenQueries[0].eq).not.toHaveBeenCalledWith('symbol', 'BITCOIN')
  })

  it('does not add noindex header to paginated archive pages', async () => {
    const request = new NextRequest('http://localhost:3000/page/2')
    const response = await proxy(request)

    expect(response.headers.get('X-Robots-Tag')).toBeNull()
  })

  it('returns 410 Gone for delisted tokens', async () => {
    mockDatabase([rejected('bitcoin', 'BITCOIN')])

    const request = new NextRequest('http://localhost:3000/token/bitcoin')
    const response = await proxy(request)

    expect(response.status).toBe(410)
    expect(response.statusText).toBe('Gone')
  })

  it('returns 410 Gone for case-insensitive delisted slug matches', async () => {
    mockDatabase([rejected('BITCOIN')])

    const request = new NextRequest('http://localhost:3000/token/bitcoin')
    const response = await proxy(request)

    expect(response.status).toBe(410)
  })

  it('continues normally for non-existent tokens', async () => {
    const request = new NextRequest('http://localhost:3000/token/faketoken')
    const response = await proxy(request)

    expect(response.status).toBe(200)
    expect(response.headers.get('X-Robots-Tag')).toBeNull()
  })

  it.each([
    ['clu', published('Clu'), rejected('CLU')],
    ['crawler', published('CRAWLER '), rejected('CRAWLER')],
    ['hotdog', published('HOTDOG '), rejected('HOTDOG')],
    ['shrub', published('SHRUB '), rejected('SHRUB')],
  ])('does not return 410 for published collision %s', async (requested, publishedToken, rejectedToken) => {
    mockDatabase([publishedToken, rejectedToken])

    const request = new NextRequest(`http://localhost:3000/token/${requested}`)
    const response = await proxy(request)

    expect(response.status).toBe(200)
  })

  it('checks the published symbol fallback before returning 410', async () => {
    mockDatabase([
      published('妖蝶-2', '妖蝶'),
      rejected('妖蝶', '妖蝶'),
    ])

    const request = new NextRequest('http://localhost:3000/token/%E5%A6%96%E8%9D%B6')
    const response = await proxy(request)

    expect(response.status).toBe(200)
  })

  it('checks the complete slash-containing slug', async () => {
    mockDatabase([published('E/ACC')])

    const request = new NextRequest('http://localhost:3000/token/e/acc')
    const response = await proxy(request)

    expect(response.status).toBe(200)
    expect(tokenQueries[0].eq).toHaveBeenCalledWith('slug', 'e/acc')
  })
})
