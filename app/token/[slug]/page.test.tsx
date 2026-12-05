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

const mockToken = {
  id: '1',
  name: 'TestToken',
  symbol: 'TEST',
  chain: 'Ethereum',
  category: 'Tech',
  full_description: 'A test token description.',
  short_description: 'A test token.',
  logo_url: null,
  contract_address: null,
  published_at: '2024-06-10T10:00:00Z',
  created_at: '2024-06-10T10:00:00Z',
  updated_at: '2024-06-10T10:00:00Z',
}

function mockDatabase() {
  const tokenQuery = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    not: vi.fn().mockReturnThis(),
    single: vi.fn().mockResolvedValue({
      data: { ...mockToken, token_hashtags: [] },
      error: null,
    }),
  }
  const chainsQuery = {
    select: vi.fn().mockResolvedValue({ data: [], error: null }),
  }

  vi.mocked(supabaseService.from).mockImplementation((table: string) => {
    if (table === 'tokens') {
      return tokenQuery as unknown as ReturnType<typeof supabaseService.from>
    }
    return chainsQuery as unknown as ReturnType<typeof supabaseService.from>
  })
}

describe('Token page SEO', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockDatabase()
  })

  it('generates a self-referencing canonical URL', async () => {
    const metadata = await generateMetadata({ params: Promise.resolve({ slug: 'test' }) })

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
})
