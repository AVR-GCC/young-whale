import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import PromotionsSection from './PromotionsSection'

const mockFetch = vi.fn()
global.fetch = mockFetch

const mockPromotions = [
  {
    id: 'promotion-1',
    type: 'pin',
    contact_email: 'one@example.com',
    payment_status: 'confirmed',
    amount_paid: 2000,
    currency: 'USDT',
    created_at: '2024-01-02T00:00:00Z',
    website_url: 'https://one.example.com',
    index: 1,
    tokens: { name: 'Token One', symbol: 'ONE' },
  },
  {
    id: 'promotion-2',
    type: 'pin-highlight',
    contact_email: 'two@example.com',
    payment_status: 'confirmed',
    amount_paid: 3000,
    currency: 'USDT',
    created_at: '2024-01-03T00:00:00Z',
    website_url: 'https://two.example.com',
    index: 2,
    tokens: { name: 'Token Two', symbol: 'TWO' },
  },
  {
    id: 'promotion-3',
    type: 'tip',
    contact_email: 'three@example.com',
    payment_status: 'confirmed',
    amount_paid: 5,
    currency: 'USDT',
    created_at: '2024-01-04T00:00:00Z',
    website_url: 'https://three.example.com',
    index: 3,
    tokens: { name: 'Token Three', symbol: 'THREE' },
  },
]

describe('PromotionsSection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockFetch.mockReset()
  })

  it('loads and displays confirmed promotions with token details and totals', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        promotions: mockPromotions,
        total: 3,
        totals: { tip: 1, pin: 1, 'pin-highlight': 1 },
      }),
    })

    render(<PromotionsSection />)

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/api/admin/promotions')
    })

    await waitFor(() => {
      expect(screen.getByText('Token One')).toBeDefined()
    })

    expect(screen.getByText('ONE')).toBeDefined()
    expect(screen.getByText('https://one.example.com')).toBeDefined()
    expect(screen.getByText('one@example.com')).toBeDefined()
    expect(screen.getByText('Token Two')).toBeDefined()
    expect(screen.getByText('TWO')).toBeDefined()
    expect(screen.getByText('https://two.example.com')).toBeDefined()
    expect(screen.getByText('two@example.com')).toBeDefined()
    expect(screen.getByText('Token Three')).toBeDefined()
    expect(screen.getByText('THREE')).toBeDefined()
    expect(screen.getByText('three@example.com')).toBeDefined()
    expect(screen.getByText('tip')).toBeDefined()
    expect(screen.getAllByText('Show appreciation')).toHaveLength(2)
    expect(screen.getByText('Confirmed Promotions')).toBeDefined()
  })

  it('copies confirmed promotion details as JSON', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        promotions: mockPromotions,
        total: 3,
        totals: { tip: 1, pin: 1, 'pin-highlight': 1 },
      }),
    })

    render(<PromotionsSection />)

    await waitFor(() => {
      expect(screen.getByText('Token One')).toBeDefined()
    })

    fireEvent.click(screen.getByText('Copy Indexes'))

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(JSON.stringify([
        { index: 1, promotionType: 'pin', promotionId: 'promotion-1' },
        { index: 2, promotionType: 'pin-highlight', promotionId: 'promotion-2' },
        { index: 3, promotionType: 'tip', promotionId: 'promotion-3' },
      ]))
    })
    expect(screen.getByText('Copied!')).toBeDefined()
  })

  it('shows an error when copying token indexes fails', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('Clipboard unavailable'))
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        promotions: mockPromotions,
        total: 3,
        totals: { tip: 1, pin: 1, 'pin-highlight': 1 },
      }),
    })

    render(<PromotionsSection />)

    await waitFor(() => {
      expect(screen.getByText('Token One')).toBeDefined()
    })

    fireEvent.click(screen.getByText('Copy Indexes'))

    await waitFor(() => {
      expect(screen.getByText('Failed to copy token indexes')).toBeDefined()
    })
  })

  it('shows empty state when there are no confirmed promotions', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        promotions: [],
        total: 0,
        totals: { tip: 0, pin: 0, 'pin-highlight': 0 },
      }),
    })

    render(<PromotionsSection />)

    await waitFor(() => {
      expect(screen.getByText('No confirmed promotions found')).toBeDefined()
    })
  })

  it('handles API errors gracefully', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      json: async () => ({ error: 'Database connection failed' }),
    })

    render(<PromotionsSection />)

    await waitFor(() => {
      expect(screen.getByText('Database connection failed')).toBeDefined()
    })
  })
})
