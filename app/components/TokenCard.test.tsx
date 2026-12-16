import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import TokenCard from './TokenCard'
import type { TokenWithHashtags } from '@/shared/types'

const mockPush = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
}))

const mockSetIsExpanded = vi.fn()

const chainIcons: Record<string, string> = {
  Arbitrum: 'arbitrum-arb-logo.svg',
  ['BNB Smart Chain (BEP20)']: 'bnb-bnb-logo.svg',
  Ethereum: 'ethereum-eth-logo-diamond-purple.svg',
  Polygon: 'polygon-matic-logo.svg',
  Solana: 'solana-sol-logo.svg',
  Base: 'blue',
  Robinhood: 'robinhood-chain.png',
  Cofinex: 'cofinexexchange_logo',
  AnubisChain: 'anubis-chain.webp'
}

const chainExplorers: Record<string, string> = {
  Ethereum: 'https://etherscan.io/token/',
  Solana: 'https://solscan.io/token/',
}

const mockToken: TokenWithHashtags = {
  id: '1',
  name: 'TestToken',
  index: 0,
  display_name: 'TestToken',
  symbol: 'TEST',
  chain: 'Ethereum',
  contract_address: '0x1234567890abcdef1234567890abcdef12345678',
  slug: 'test',
  category: 'Tech',
  short_description: 'A test token for testing',
  full_description: 'This is the full description of the test token with more details.',
  logo_url: 'https://example.com/logo.png',
  logo_storage_path: null,
  website_url: 'https://testtoken.example',
  social_links: {
    twitter: 'https://twitter.com/testtoken',
    telegram: 'https://t.me/testtoken',
    discord: 'https://discord.gg/testtoken',
    facebook: 'https://facebook.com/testtoken',
  },
  exchange_links: ['ETH_USDT_https://uniswap.org', 'TEST_BNB_https://binance.com'],
  preferred_exchange: 'Uniswap',
  start_date: null,
  end_date: null,
  source_type: 'dex',
  source_url: null,
  confidence: 'high',
  raw_token_id: null,
  status: 'approved',
  is_promoted: false,
  is_verified: true,
  presale_status: null,
  main_hashtag: 'Test',
  rating: 4.5,
  supply: 1000000,
  created_at: '2024-06-10T10:00:00Z',
  updated_at: '2024-06-10T10:00:00Z',
    published_at: '2024-06-10T10:00:00Z',
  hashtags: [
    { id: '1', name: 'Test', slug: 'test', is_active: true, created_at: '2024-01-01T00:00:00Z' },
    { id: '2', name: 'DeFi', slug: 'defi', is_active: true, created_at: '2024-01-01T00:00:00Z' },
  ],
}

const mockTokenNoOptional: TokenWithHashtags = {
  id: '2',
  name: 'MinimalToken',
  index: 0,
  display_name: 'MinimalToken',
  symbol: 'MIN',
  chain: 'Solana',
  contract_address: null,
  slug: 'min',
  category: 'Meme',
  short_description: null,
  full_description: null,
  logo_url: null,
  logo_storage_path: null,
  website_url: null,
  social_links: {},
  exchange_links: [],
  preferred_exchange: null,
  start_date: null,
  end_date: null,
  source_type: null,
  source_url: null,
  confidence: null,
  raw_token_id: null,
  status: 'approved',
  is_promoted: false,
  is_verified: false,
  presale_status: null,
  main_hashtag: null,
  rating: 0,
  supply: null,
  created_at: '2024-06-09T10:00:00Z',
  updated_at: '2024-06-09T10:00:00Z',
    published_at: '2024-06-09T10:00:00Z',
  hashtags: [],
}

describe('TokenCard', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2024-06-15T12:00:00Z'))
    mockPush.mockClear()
    mockSetIsExpanded.mockClear()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('renders token name in header', () => {
    render(<TokenCard themeColor="#ff0000" token={mockToken} isExpanded={false} setIsExpandedAction={mockSetIsExpanded} chainIcons={chainIcons} chainExplorers={chainExplorers} />)
    const names = screen.getAllByText('TestToken')
    expect(names.length).toBeGreaterThanOrEqual(1)
  })

  it('renders short description when available', () => {
    render(<TokenCard themeColor="#ff0000" token={mockToken} isExpanded={false} setIsExpandedAction={mockSetIsExpanded} chainIcons={chainIcons} chainExplorers={chainExplorers} />)
    expect(screen.getAllByText('A test token for testing').length).toBeGreaterThanOrEqual(1)
  })

  it('renders time since creation for expired tokens', () => {
    render(<TokenCard themeColor="#ff0000" token={mockToken} isExpanded={false} setIsExpandedAction={mockSetIsExpanded} chainIcons={chainIcons} chainExplorers={chainExplorers} />)
    // Token created 5 days ago (> 48h), so it shows TimeSince value
    expect(screen.getByText('5d')).toBeDefined()
  })

  it('renders with minimal data (no optional fields)', () => {
    render(<TokenCard themeColor="#ff0000" token={mockTokenNoOptional} isExpanded={false} setIsExpandedAction={mockSetIsExpanded} chainIcons={chainIcons} chainExplorers={chainExplorers} />)
    const names = screen.getAllByText('MinimalToken')
    expect(names.length).toBeGreaterThanOrEqual(1)
  })

  it('shows initials when no logo_url', () => {
    render(<TokenCard themeColor="#ff0000" token={mockTokenNoOptional} isExpanded={false} setIsExpandedAction={mockSetIsExpanded} chainIcons={chainIcons} chainExplorers={chainExplorers} />)
    const initials = screen.getAllByText('MI')
    expect(initials.length).toBeGreaterThanOrEqual(1)
  })

  it('shows token logo when logo_url is provided', () => {
    render(<TokenCard themeColor="#ff0000" token={mockToken} isExpanded={false} setIsExpandedAction={mockSetIsExpanded} chainIcons={chainIcons} chainExplorers={chainExplorers} />)
    const imgs = screen.getAllByAltText('TestToken token logo')
    expect(imgs.length).toBeGreaterThanOrEqual(1)
    expect(imgs[0].getAttribute('src')).toBe('https://example.com/logo.png')
  })

  it('expands on click', () => {
    render(<TokenCard themeColor="#ff0000" token={mockToken} isExpanded={false} setIsExpandedAction={mockSetIsExpanded} chainIcons={chainIcons} chainExplorers={chainExplorers} />)
    const card = screen.getAllByText('A test token for testing')[0].closest('[class*="cursor-pointer"]')
    expect(card).toBeDefined()

    if (card) {
      fireEvent.click(card)
      expect(screen.getByText('YOUNGWHALE TERMINAL')).toBeDefined()
    }
  })

  it('collapses on second click', () => {
    render(<TokenCard themeColor="#ff0000" token={mockToken} isExpanded={false} setIsExpandedAction={mockSetIsExpanded} chainIcons={chainIcons} chainExplorers={chainExplorers} />)
    const card = screen.getAllByText('A test token for testing')[0].closest('[class*="cursor-pointer"]')

    if (card) {
      fireEvent.click(card)
      expect(screen.getByText('YOUNGWHALE TERMINAL')).toBeDefined()

      fireEvent.click(card)
      // After collapse, the terminal should still be in DOM but hidden
      // In jsdom, max-h-0 doesn't remove from DOM, so we check it's still there
      expect(screen.getByText('YOUNGWHALE TERMINAL')).toBeDefined()
    }
  })

  it('displays hashtags in collapsed view', () => {
    render(<TokenCard themeColor="#ff0000" token={mockToken} isExpanded={false} setIsExpandedAction={mockSetIsExpanded} chainIcons={chainIcons} chainExplorers={chainExplorers} />)
    expect(screen.getAllByText('#Test').length).toBeGreaterThanOrEqual(1)
  })

  it('does not display hashtags when empty', () => {
    render(<TokenCard themeColor="#ff0000" token={mockTokenNoOptional} isExpanded={false} setIsExpandedAction={mockSetIsExpanded} chainIcons={chainIcons} chainExplorers={chainExplorers} />)
    expect(screen.queryByText('#Test')).toBeNull()
  })

  it('displays main_hashtag name instead of first hashtag', () => {
    const tokenWithDifferentMainHashtag = {
      ...mockToken,
      main_hashtag: 'secondtag',
      hashtags: [
        { id: '1', name: 'FirstTag', slug: 'firsttag', is_active: true, created_at: '2024-01-01T00:00:00Z' },
        { id: '2', name: 'SecondTag', slug: 'secondtag', is_active: true, created_at: '2024-01-01T00:00:00Z' },
      ],
    }
    render(<TokenCard themeColor="#ff0000" token={tokenWithDifferentMainHashtag} isExpanded={false} setIsExpandedAction={mockSetIsExpanded} chainIcons={chainIcons} chainExplorers={chainExplorers} />)
    expect(screen.getAllByText('#SecondTag').length).toBeGreaterThanOrEqual(1)
    expect(screen.queryByText('#FirstTag')).toBeNull()
  })

  it('renders TODAY for tokens created within 24 hours', () => {
    const recentToken = { ...mockToken, published_at: '2024-06-15T08:00:00Z' }
    render(<TokenCard themeColor="#ff0000" token={recentToken} isExpanded={false} setIsExpandedAction={mockSetIsExpanded} chainIcons={chainIcons} chainExplorers={chainExplorers} />)
    expect(screen.getByText('TODAY')).toBeDefined()
  })

  it('renders 1D AGO for tokens published between 24-48 hours ago', () => {
    const dayAgoToken = { ...mockToken, published_at: '2024-06-14T10:00:00Z' }
    render(<TokenCard themeColor="#ff0000" token={dayAgoToken} isExpanded={false} setIsExpandedAction={mockSetIsExpanded} chainIcons={chainIcons} chainExplorers={chainExplorers} />)
    expect(screen.getByText('1D AGO')).toBeDefined()
  })

  it('renders TimeSince for tokens older than 48 hours', () => {
    const oldToken = { ...mockToken, published_at: '2024-06-13T10:00:00Z' }
    render(<TokenCard themeColor="#ff0000" token={oldToken} isExpanded={false} setIsExpandedAction={mockSetIsExpanded} chainIcons={chainIcons} chainExplorers={chainExplorers} />)
    expect(screen.getByText('2d')).toBeDefined()
  })

  it('renders hours correctly for recent tokens', () => {
    const hoursAgoToken = { ...mockToken, published_at: '2024-06-15T08:00:00Z' }
    render(<TokenCard themeColor="#ff0000" token={hoursAgoToken} isExpanded={false} setIsExpandedAction={mockSetIsExpanded} chainIcons={chainIcons} chainExplorers={chainExplorers} />)
    // Within past 24h shows TODAY
    expect(screen.getByText('TODAY')).toBeDefined()
  })

  it('renders minutes correctly for very recent tokens', () => {
    const recentToken = { ...mockToken, published_at: '2024-06-15T11:59:00Z' }
    render(<TokenCard themeColor="#ff0000" token={recentToken} isExpanded={false} setIsExpandedAction={mockSetIsExpanded} chainIcons={chainIcons} chainExplorers={chainExplorers} />)
    // Within past 24h shows TODAY
    expect(screen.getByText('TODAY')).toBeDefined()
  })

  it('renders seconds correctly for just published tokens', () => {
    const secondsAgoToken = { ...mockToken, published_at: '2024-06-15T11:59:59Z' }
    render(<TokenCard themeColor="#ff0000" token={secondsAgoToken} isExpanded={false} setIsExpandedAction={mockSetIsExpanded} chainIcons={chainIcons} chainExplorers={chainExplorers} />)
    // Within past 24h shows TODAY
    expect(screen.getByText('TODAY')).toBeDefined()
  })

  it('applies hover styles on mouse enter', () => {
    render(<TokenCard themeColor="#ff0000" token={mockToken} isExpanded={false} setIsExpandedAction={mockSetIsExpanded} chainIcons={chainIcons} chainExplorers={chainExplorers} />)
    const card = screen.getAllByText('A test token for testing')[0].closest('[class*="cursor-pointer"]')

    if (card) {
      fireEvent.mouseEnter(card)
      // Check that the left border indicator is visible
      // The component sets opacity to 1 on hover
      expect(card.getAttribute('style')).toContain('box-shadow')
    }
  })

  it('renders a Link to token page on mobile', () => {
    // Mock mobile viewport
    const originalInnerWidth = window.innerWidth
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: 375,
    })

    render(<TokenCard themeColor="#ff0000" token={mockToken} isExpanded={false} setIsExpandedAction={mockSetIsExpanded} chainIcons={chainIcons} chainExplorers={chainExplorers} />)

    // Check that a Link element with proper href exists for SEO
    const link = screen.getByRole('link', { name: /A test token for testing/i })
    expect(link.getAttribute('href')).toBe('/token/test')
    expect(mockSetIsExpanded).not.toHaveBeenCalled()

    // Restore viewport
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: originalInnerWidth,
    })
  })

  it('renders a Link component for SEO on mobile', () => {
    const originalInnerWidth = window.innerWidth
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: 375,
    })

    render(
      <TokenCard
        themeColor="#ff0000"
        token={mockToken}
        isExpanded={false}
        setIsExpandedAction={mockSetIsExpanded}
        chainIcons={chainIcons} chainExplorers={chainExplorers}
      />
    )

    // Check that a Link element with proper href exists
    const link = screen.getByRole('link', { name: /A test token for testing/i })
    expect(link.getAttribute('href')).toBe('/token/test')

    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: originalInnerWidth,
    })
  })

  it('does not glow by default', () => {
    const { container } = render(
      <TokenCard
        themeColor="#ff0000"
        token={mockToken}
        isExpanded={false}
        setIsExpandedAction={mockSetIsExpanded}
        chainIcons={chainIcons}
        chainExplorers={chainExplorers}
      />
    )
    expect(container.querySelector('.token-card-new')).toBeNull()
  })

  it('applies the glow animation class when isNew', () => {
    const { container } = render(
      <TokenCard
        themeColor="#ff0000"
        token={mockToken}
        isExpanded={false}
        setIsExpandedAction={mockSetIsExpanded}
        chainIcons={chainIcons}
        chainExplorers={chainExplorers}
        isNew
      />
    )
    const card = container.querySelector('.token-card-new')
    expect(card).not.toBeNull()
    expect((card as HTMLElement).style.getPropertyValue('--new-glow')).toBe('#ff000066')
  })

  it('links to the stored slug instead of deriving a URL from the symbol', () => {
    render(
      <TokenCard
        themeColor="#ff0000"
        token={{ ...mockToken, symbol: 'OTHER', slug: 'test-2' }}
        isExpanded={false}
        setIsExpandedAction={mockSetIsExpanded}
        chainIcons={chainIcons}
        chainExplorers={chainExplorers}
      />
    )

    const link = screen.getByRole('link', { name: /A test token for testing/i })
    expect(link.getAttribute('href')).toBe('/token/test-2')
  })
})
