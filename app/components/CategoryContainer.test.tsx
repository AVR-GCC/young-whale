import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import CategoryContainer from './CategoryContainer'
import type { TokenWithHashtags } from '@/shared/types'
import { categories } from '../lib/categories'

const mockPush = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
}))

const mockSetSelectedToken = vi.fn()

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

const mockTokens: TokenWithHashtags[] = [
  {
    id: '1',
    name: 'Token1',
    index: 0,
    display_name: 'Token1',
    symbol: 'TK1',
    chain: 'Ethereum',
    contract_address: '0x123',
    slug: 'tk1',
    category: 'Tech',
    short_description: 'First token',
    full_description: 'Full description of first token',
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
    supply: 1000000,
    created_at: '2024-06-10T10:00:00Z',
    updated_at: '2024-06-10T10:00:00Z',
    published_at: null,
    hashtags: [],
  },
  {
    id: '2',
    name: 'Token2',
    index: 0,
    display_name: 'Token2',
    symbol: 'TK2',
    chain: 'Solana',
    contract_address: null,
    slug: 'tk2',
    category: 'Tech',
    short_description: 'Second token',
    full_description: 'Full description of second token',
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
    supply: 500000000,
    created_at: '2024-06-09T10:00:00Z',
    updated_at: '2024-06-09T10:00:00Z',
    published_at: null,
    hashtags: [],
  },
  {
    id: '3',
    name: 'Token3',
    index: 0,
    display_name: 'Token3',
    symbol: 'TK3',
    chain: 'Base',
    contract_address: null,
    slug: 'tk3',
    category: 'Tech',
    short_description: 'Third token',
    full_description: 'Full description of third token',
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
    supply: 10000000,
    created_at: '2024-06-08T10:00:00Z',
    updated_at: '2024-06-08T10:00:00Z',
    published_at: null,
    hashtags: [],
  },
  {
    id: '4',
    name: 'Token4',
    index: 0,
    display_name: 'Token4',
    symbol: 'TK4',
    chain: 'Ethereum',
    contract_address: null,
    slug: 'tk4',
    category: 'Tech',
    short_description: 'Fourth token',
    full_description: 'Full description of fourth token',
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
    supply: 21000000,
    created_at: '2024-06-07T10:00:00Z',
    updated_at: '2024-06-07T10:00:00Z',
    published_at: null,
    hashtags: [],
  },
  {
    id: '5',
    name: 'Token5',
    index: 0,
    display_name: 'Token5',
    symbol: 'TK5',
    chain: 'Solana',
    contract_address: null,
    slug: 'tk5',
    category: 'Tech',
    short_description: 'Fifth token',
    full_description: 'Full description of fifth token',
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
    supply: 1000000000,
    created_at: '2024-06-06T10:00:00Z',
    updated_at: '2024-06-06T10:00:00Z',
    published_at: null,
    hashtags: [],
  },
  {
    id: '6',
    name: 'Token6',
    index: 0,
    display_name: 'Token6',
    symbol: 'TK6',
    chain: 'Base',
    contract_address: null,
    slug: 'tk6',
    category: 'Tech',
    short_description: 'Sixth token',
    full_description: 'Full description of sixth token',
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
    created_at: '2024-06-05T10:00:00Z',
    updated_at: '2024-06-05T10:00:00Z',
    published_at: null,
    hashtags: [],
  },
]

// 8 unpromoted tokens (newest first) plus 2 promoted tokens, so the
// created_at sort order is predictable: Norm1..Norm8, PromoA, PromoB.
const makeTokensWithPromoted = (): TokenWithHashtags[] => {
  const unpromoted = Array.from({ length: 8 }, (_, i) => ({
    ...mockTokens[0],
    id: `norm-${i + 1}`,
    name: `Norm${i + 1}`,
    display_name: `Norm${i + 1}`,
    symbol: `N${i + 1}`,
    slug: `norm-${i + 1}`,
    short_description: `Unpromoted token ${i + 1}`,
    is_promoted: false,
    created_at: `2024-06-${String(20 - i).padStart(2, '0')}T10:00:00Z`,
  }))
  const promoted = ['A', 'B'].map((suffix, i) => ({
    ...mockTokens[0],
    id: `promo-${suffix.toLowerCase()}`,
    name: `Promo${suffix}`,
    display_name: `Promo${suffix}`,
    symbol: `P${suffix}`,
    slug: `promo-${suffix.toLowerCase()}`,
    short_description: `Promoted token ${suffix}`,
    is_promoted: true,
    created_at: `2024-06-${String(12 - i).padStart(2, '0')}T10:00:00Z`,
  }))
  return [...unpromoted, ...promoted]
}

describe('CategoryContainer', () => {
  it('renders category title', () => {
    render(
      <CategoryContainer
        category={categories[0]}
        tokenCount={5}
        tokens={mockTokens.slice(0, 5)}
        selectedToken={null}
        setSelectedTokenAction={mockSetSelectedToken}
        loading={false}
        isMobile={false}
        chainIcons={chainIcons}
        chainExplorers={chainExplorers}
      />
    )
    expect(screen.getByText(categories[0].title)).toBeDefined()
  })

  it('does not render category title when isMobile is true', () => {
    render(
      <CategoryContainer
        category={categories[0]}
        tokenCount={5}
        tokens={mockTokens.slice(0, 5)}
        selectedToken={null}
        setSelectedTokenAction={mockSetSelectedToken}
        loading={false}
        isMobile={true}
        chainIcons={chainIcons}
        chainExplorers={chainExplorers}
      />
    )
    expect(screen.queryByText(categories[0].title)).toBeNull()
  })

  it('shows empty state when no tokens', () => {
    render(
      <CategoryContainer
        category={categories[0]}
        tokenCount={0}
        tokens={[]}
        selectedToken={null}
        setSelectedTokenAction={mockSetSelectedToken}
        loading={false}
        isMobile={false}
        chainIcons={chainIcons}
        chainExplorers={chainExplorers}
      />
    )
    expect(
      screen.getByText('NO CHANNELS DISCOVERED UNDER ACTIVE SCAN SECTORS')
    ).toBeDefined()
  })

  it('shows scan-deeper (+) control when there are more than 5 tokens', () => {
    render(
      <CategoryContainer
        category={categories[0]}
        tokenCount={6}
        tokens={mockTokens}
        selectedToken={null}
        setSelectedTokenAction={mockSetSelectedToken}
        loading={false}
        isMobile={false}
        chainIcons={chainIcons}
        chainExplorers={chainExplorers}
      />
    )
    expect(screen.getByText('+')).toBeDefined()
    // Surface (−) control is hidden until expanded past the initial limit
    expect(screen.queryByText('−')).toBeNull()
  })

  it('does not show expand controls when there are 5 or fewer tokens', () => {
    render(
      <CategoryContainer
        category={categories[0]}
        tokenCount={5}
        tokens={mockTokens.slice(0, 5)}
        selectedToken={null}
        setSelectedTokenAction={mockSetSelectedToken}
        loading={false}
        isMobile={false}
        chainIcons={chainIcons}
        chainExplorers={chainExplorers}
      />
    )
    expect(screen.queryByText('+')).toBeNull()
    expect(screen.queryByText('−')).toBeNull()
  })

  it('reveals more tokens and surface control after clicking scan-deeper', () => {
    const manyTokens = Array.from({ length: 12 }, (_, i) => ({
      ...mockTokens[0],
      id: `${i + 1}`,
      name: `Token${i + 1}`,
      symbol: `TK${i + 1}`,
      rating: 12 - i,
      created_at: `2024-06-${String(15 - i).padStart(2, '0')}T10:00:00Z`,
    }))

    render(
      <CategoryContainer
        category={categories[0]}
        tokenCount={12}
        tokens={manyTokens}
        selectedToken={null}
        setSelectedTokenAction={mockSetSelectedToken}
        loading={false}
        isMobile={false}
        chainIcons={chainIcons}
        chainExplorers={chainExplorers}
      />
    )

    // Initially limited to 5, so the scan-deeper control is present
    const scanDeeper = screen.getByText('+')
    fireEvent.click(scanDeeper)

    // Now expanded past the initial limit, the surface (−) control appears
    expect(screen.getByText('−')).toBeDefined()
  })

  it('requests the next category page when all loaded rows are visible', async () => {
    const onLoadMore = vi.fn().mockResolvedValue(true)

    render(
      <CategoryContainer
        category={categories[0]}
        tokenCount={5}
        tokens={mockTokens.slice(0, 5)}
        selectedToken={null}
        setSelectedTokenAction={mockSetSelectedToken}
        loading={false}
        isMobile={false}
        chainIcons={chainIcons}
        chainExplorers={chainExplorers}
        hasMore={true}
        onLoadMore={onLoadMore}
      />
    )

    fireEvent.click(screen.getByText('+'))

    await waitFor(() => {
      expect(onLoadMore).toHaveBeenCalledWith('Tech')
    })
  })

  it('disables the scan-deeper control while loading another page', () => {
    render(
      <CategoryContainer
        category={categories[0]}
        tokenCount={5}
        tokens={mockTokens.slice(0, 5)}
        selectedToken={null}
        setSelectedTokenAction={mockSetSelectedToken}
        loading={false}
        isMobile={false}
        chainIcons={chainIcons}
        chainExplorers={chainExplorers}
        hasMore={true}
        loadingMore={true}
      />
    )

    expect(screen.getByText('…').closest('button')?.disabled).toBe(true)
  })

  it('renders for every category', () => {
    categories.forEach((category) => {
      const { unmount } = render(
        <CategoryContainer
          category={category}
          tokenCount={0}
          tokens={[]}
          selectedToken={null}
          setSelectedTokenAction={mockSetSelectedToken}
          loading={false}
          isMobile={false}
          chainIcons={chainIcons}
          chainExplorers={chainExplorers}
        />
      )
      expect(screen.getByText(category.title)).toBeDefined()
      unmount()
    })
  })

  it('shows skeleton rows when loading is true', () => {
    render(
      <CategoryContainer
        category={categories[0]}
        tokenCount={6}
        tokens={mockTokens}
        selectedToken={null}
        setSelectedTokenAction={mockSetSelectedToken}
        loading={true}
        isMobile={false}
        chainIcons={chainIcons}
        chainExplorers={chainExplorers}
      />
    )
    // Token names should not be visible while loading
    expect(screen.queryByText('Token1')).toBeNull()
    // Skeleton rows should be present (animate-pulse class indicates skeleton)
    expect(document.querySelectorAll('.animate-pulse').length).toBe(5)
  })

  it('on mobile, hides the title and separator and shows all tokens', () => {
    render(
      <CategoryContainer
        category={categories[0]}
        tokenCount={10}
        tokens={makeTokensWithPromoted()}
        selectedToken={null}
        setSelectedTokenAction={mockSetSelectedToken}
        loading={false}
        isMobile={true}
        chainIcons={chainIcons}
        chainExplorers={chainExplorers}
      />
    )
    expect(screen.queryByText(categories[0].title)).toBeNull()
    expect(screen.queryByText('+')).toBeNull()
    expect(screen.queryByText('−')).toBeNull()
    // All tokens are shown, including those beyond the desktop limit of 5
    expect(screen.getAllByText('Norm8').length).toBeGreaterThan(0)
  })

  it('on mobile, places promoted tokens after the fifth non-promoted token', () => {
    render(
      <CategoryContainer
        category={categories[0]}
        tokenCount={10}
        tokens={makeTokensWithPromoted()}
        selectedToken={null}
        setSelectedTokenAction={mockSetSelectedToken}
        loading={false}
        isMobile={true}
        chainIcons={chainIcons}
        chainExplorers={chainExplorers}
      />
    )
    const norm5 = screen.getAllByText('Norm5')[0]
    const promoA = screen.getAllByText('PromoA')[0]
    const promoB = screen.getAllByText('PromoB')[0]
    const norm6 = screen.getAllByText('Norm6')[0]
    expect(norm5.compareDocumentPosition(promoA) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(promoA.compareDocumentPosition(promoB) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(promoB.compareDocumentPosition(norm6) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('renders every promoted token regardless of the unpromoted display limit', () => {
    const promotedTokens = Array.from({ length: 8 }, (_, index) => ({
      ...mockTokens[0],
      id: `promoted-${index}`,
      name: `Promoted ${index}`,
      display_name: `Promoted ${index}`,
      is_promoted: true,
    }))

    render(
      <CategoryContainer
        category={categories[0]}
        tokenCount={13}
        tokens={[...mockTokens.slice(0, 5), ...promotedTokens]}
        selectedToken={null}
        setSelectedTokenAction={mockSetSelectedToken}
        loading={false}
        isMobile={false}
        chainIcons={chainIcons}
        chainExplorers={chainExplorers}
      />
    )

    promotedTokens.forEach((token) => {
      expect(screen.getAllByText(token.name).length).toBeGreaterThan(0)
    })
  })

  it('treats tipped tokens as unpromoted when ordering tokens', () => {
    const tippedToken = {
      ...mockTokens[0],
      id: 'tipped-token',
      name: 'Tipped',
      display_name: 'Tipped',
      symbol: 'TIP',
      slug: 'tipped',
      short_description: 'Tipped token',
      is_promoted: true,
      promotion_type: 'tip' as unknown as TokenWithHashtags['promotion_type'],
    }
    const promotedToken = {
      ...mockTokens[0],
      id: 'promoted-token',
      name: 'Promoted',
      display_name: 'Promoted',
      symbol: 'PRO',
      slug: 'promoted',
      short_description: 'Promoted token',
      is_promoted: true,
      promotion_type: 'pin' as unknown as TokenWithHashtags['promotion_type'],
    }

    render(
      <CategoryContainer
        category={categories[0]}
        tokenCount={7}
        tokens={[tippedToken, ...mockTokens.slice(0, 5), promotedToken]}
        selectedToken={null}
        setSelectedTokenAction={mockSetSelectedToken}
        loading={false}
        isMobile={false}
        chainIcons={chainIcons}
        chainExplorers={chainExplorers}
      />
    )

    const tipped = screen.getAllByText('Tipped')[0]
    const promoted = screen.getAllByText('Promoted')[0]
    const plus = screen.getByText('+')
    expect(tipped.compareDocumentPosition(plus) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(plus.compareDocumentPosition(promoted) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('renders promoted tokens after the separator when not isMobile', () => {
    render(
      <CategoryContainer
        category={categories[0]}
        tokenCount={10}
        tokens={makeTokensWithPromoted()}
        selectedToken={null}
        setSelectedTokenAction={mockSetSelectedToken}
        loading={false}
        isMobile={false}
        chainIcons={chainIcons}
        chainExplorers={chainExplorers}
      />
    )
    expect(screen.getByText('+')).toBeDefined()
    // Unpromoted tokens beyond the desktop limit of 5 stay hidden
    expect(screen.queryByText('Norm6')).toBeNull()
    const plus = screen.getByText('+')
    const norm5 = screen.getAllByText('Norm5')[0]
    const promoA = screen.getAllByText('PromoA')[0]
    const promoB = screen.getAllByText('PromoB')[0]
    expect(plus.compareDocumentPosition(norm5) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy()
    expect(plus.compareDocumentPosition(promoA) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(promoA.compareDocumentPosition(promoB) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})
