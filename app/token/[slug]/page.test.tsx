import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import TokenPage, { generateMetadata } from './page'
import { supabaseService } from '@/lib/supabase/service'

vi.mock('@/lib/supabase/service', () => ({
  supabaseService: {
    from: vi.fn(),
  },
}))

vi.mock('@/app/components/TokenTerminal', () => ({
  default: () => <div data-testid="token-terminal" />,
}))

interface MockTokenRow {
  id: string
  name: string
  symbol: string
  slug: string
  published_at: string | null
  created_at: string
  [key: string]: unknown
}

function makeToken(overrides: Partial<MockTokenRow> = {}): MockTokenRow {
  return {
    id: '1',
    name: 'TestToken',
    display_name: 'TestToken',
    symbol: 'TEST',
    slug: 'test',
    chain: 'Ethereum',
    category: 'Tech',
    full_description: 'A test token description.',
    short_description: 'A test token.',
    logo_url: null,
    contract_address: null,
    published_at: '2024-06-10T10:00:00Z',
    created_at: '2024-06-10T10:00:00Z',
    updated_at: '2024-06-10T10:00:00Z',
    token_hashtags: [],
    ...overrides,
  }
}

function matchesIlike(value: unknown, pattern: string): boolean {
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
  return new RegExp(`${source}$`, 'iu').test(String(value))
}

function createTokenQuery(rows: MockTokenRow[]) {
  let results = [...rows]
  const query = {
    select: vi.fn(),
    eq: vi.fn((field: string, value: unknown) => {
      results = results.filter((row) => row[field] === value)
      return query
    }),
    ilike: vi.fn((field: string, pattern: string) => {
      results = results.filter((row) => matchesIlike(row[field], pattern))
      return query
    }),
    not: vi.fn((field: string, _operator: string, value: unknown) => {
      results = results.filter((row) => row[field] !== value)
      return query
    }),
    order: vi.fn((field: string, { ascending }: { ascending: boolean }) => {
      results.sort((left, right) => {
        const comparison = String(left[field]).localeCompare(String(right[field]))
        return ascending ? comparison : -comparison
      })
      return Promise.resolve({ data: results, error: null })
    }),
    maybeSingle: vi.fn(() => Promise.resolve({ data: results[0] ?? null, error: null })),
  }
  query.select.mockReturnValue(query)
  return query
}

let tokenQueries: ReturnType<typeof createTokenQuery>[] = []

function mockDatabase(tokens: MockTokenRow[] = [makeToken()]) {
  tokenQueries = []
  const chainsQuery = {
    select: vi.fn().mockResolvedValue({ data: [], error: null }),
  }

  vi.mocked(supabaseService.from).mockImplementation((table: string) => {
    if (table === 'tokens') {
      const query = createTokenQuery(tokens)
      tokenQueries.push(query)
      return query as unknown as ReturnType<typeof supabaseService.from>
    }
    return chainsQuery as unknown as ReturnType<typeof supabaseService.from>
  })
}

describe('Token page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockDatabase()
  })

  it('looks up the exact stored slug and generates its canonical URL', async () => {
    const metadata = await generateMetadata({ params: Promise.resolve({ slug: 'test' }) })

    expect(tokenQueries[0].eq).toHaveBeenCalledWith('slug', 'test')
    expect(tokenQueries[0].eq).not.toHaveBeenCalledWith('symbol', 'TEST')
    expect(metadata.alternates).toEqual({
      canonical: 'https://youngwhale.io/token/test',
    })
    expect(metadata.openGraph?.url).toBe('https://youngwhale.io/token/test')
  })

  it('renders a token H1 and a link back to the homepage', async () => {
    const page = await TokenPage({ params: Promise.resolve({ slug: 'test' }) })
    render(page)

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'TestToken (TEST) on Ethereum',
      })
    ).toBeDefined()
    expect(screen.getByRole('link', { name: '← Back to Young Whale' }).getAttribute('href')).toBe('/')
  })

  it('resolves mixed-case legacy URLs with ILIKE', async () => {
    mockDatabase([makeToken({ name: 'Leco', symbol: 'LECOon', slug: 'LECOon' })])

    const metadata = await generateMetadata({ params: Promise.resolve({ slug: 'lecoon' }) })

    expect(metadata.title).toBe('Leco (LECOon) on Ethereum | Young Whale')
    expect(tokenQueries[1].ilike).toHaveBeenCalledWith('slug', '%lecoon%')
  })

  it('uses unique suffixed slugs to resolve duplicate symbols', async () => {
    mockDatabase([
      makeToken({ id: '1', name: 'First AI', symbol: 'AI', slug: 'ai', created_at: '2024-01-01' }),
      makeToken({ id: '2', name: 'Second AI', symbol: 'AI', slug: 'ai-2', created_at: '2024-01-02' }),
    ])

    const metadata = await generateMetadata({ params: Promise.resolve({ slug: 'ai-2' }) })

    expect(metadata.title).toBe('Second AI (AI) on Ethereum | Young Whale')
  })

  it.each([
    ['clu', 'Clu', 'Clu', 'CLU'],
    ['crawler', 'CRAWLER ', 'CRAWLER ', 'CRAWLER'],
    ['hotdog', 'HOTDOG ', 'HOTDOG ', 'HOTDOG'],
    ['shrub', 'SHRUB ', 'SHRUB ', 'SHRUB'],
  ])('prefers a published row for colliding legacy URL %s', async (requested, symbol, slug, rejectedSlug) => {
    mockDatabase([
      makeToken({ id: 'published', name: 'Published', symbol, slug, created_at: '2024-01-01' }),
      makeToken({ id: 'rejected', name: 'Rejected', symbol: rejectedSlug, slug: rejectedSlug, published_at: null, created_at: '2024-01-02' }),
    ])

    const metadata = await generateMetadata({ params: Promise.resolve({ slug: requested }) })

    expect(metadata.title).toBe(`Published (${symbol}) on Ethereum | Young Whale`)
  })

  it.each([
    ['%20wif', ' WIF', ' WIF'],
    ['%20zeno', ' ZENO', ' ZENO'],
    ['$arus', '$ARUS', '$ARUS'],
    ['$ket', '$KET', '$KET'],
    ['$micro', '$MICRO', '$micro'],
    ['$ninjacat', '$NINJACAT', '$NINJACAT'],
    ['$obn', '$OBN', '$OBN'],
    ['agent%20city', 'AGENT CITY', 'AGENT CITY'],
    ['elysion%20pad', 'ELYSION PAD', 'ELYSION PAD'],
    ['usd%C5%A7', 'USDŧ', 'USDŧ'],
    ['%E5%A6%96%E8%9D%B6', '妖蝶', '妖蝶-2'],
    ['%E6%97%BA%E6%9F%B4', '旺柴', '旺柴'],
  ])('resolves encoded legacy URL %s', async (requested, symbol, slug) => {
    mockDatabase([
      makeToken({ name: 'Encoded', symbol, slug }),
      makeToken({ id: 'rejected', name: 'Rejected', symbol, slug: symbol, published_at: null }),
    ])

    const metadata = await generateMetadata({ params: Promise.resolve({ slug: requested }) })

    expect(metadata.title).toBe(`Encoded (${symbol}) on Ethereum | Young Whale`)
  })

  it('resolves a slash inside a legacy symbol', async () => {
    mockDatabase([makeToken({ name: 'E Acc', symbol: 'E/ACC', slug: 'E/ACC' })])

    const metadata = await generateMetadata({ params: Promise.resolve({ slug: 'e/acc' }) })

    expect(metadata.title).toBe('E Acc (E/ACC) on Ethereum | Young Whale')
    expect(metadata.alternates).toEqual({
      canonical: 'https://youngwhale.io/token/E/ACC',
    })
  })
})
