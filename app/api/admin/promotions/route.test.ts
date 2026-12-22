import { describe, it, expect, vi, beforeEach } from 'vitest'
import { GET } from './route'
import { supabaseService } from '@/lib/supabase/service'

vi.mock('@/lib/admin-auth', () => ({
  requireAdminApi: vi.fn(() => Promise.resolve({ id: 'admin-1', email: 'admin@test.com', role: 'admin' })),
}))

vi.mock('@/lib/supabase/service', () => ({
  supabaseService: {
    from: vi.fn(),
  },
}))

function createMockQueryBuilder(
  finalResolution: { data: unknown; error: unknown } = { data: null, error: null }
) {
  const builder = {
    select: vi.fn(() => builder),
    eq: vi.fn(() => builder),
    in: vi.fn(() => builder),
    is: vi.fn(() => builder),
    order: vi.fn(() => builder),
    then: (onfulfilled?: (value: { data: unknown; error: unknown }) => unknown) =>
      Promise.resolve(finalResolution).then(onfulfilled),
  }
  return builder
}

const mockPromotions = [
  {
    id: 'promotion-1',
    type: 'pin',
    contact_email: 'one@example.com',
    payment_status: 'confirmed',
    amount_paid: 2000,
    currency: 'USDT',
    created_at: '2024-01-02T00:00:00Z',
    tokens: { name: 'Token One', symbol: 'ONE', website_url: 'https://one.example.com', index: 1 },
  },
  {
    id: 'promotion-2',
    type: 'pin',
    contact_email: 'two@example.com',
    payment_status: 'confirmed',
    amount_paid: 2000,
    currency: 'USDT',
    created_at: '2024-01-01T00:00:00Z',
    tokens: { name: 'Token Two', symbol: 'TWO', website_url: 'https://two.example.com', index: 2 },
  },
  {
    id: 'promotion-3',
    type: 'pin-highlight',
    contact_email: 'three@example.com',
    payment_status: 'confirmed',
    amount_paid: 3000,
    currency: 'USDT',
    created_at: '2024-01-03T00:00:00Z',
    tokens: { name: 'Token Three', symbol: 'THREE', website_url: 'https://three.example.com', index: 3 },
  },
  {
    id: 'promotion-4',
    type: 'tip',
    contact_email: 'four@example.com',
    payment_status: 'confirmed',
    amount_paid: 5,
    currency: 'USDT',
    created_at: '2024-01-04T00:00:00Z',
    tokens: { name: 'Token Four', symbol: 'FOUR', website_url: 'https://four.example.com', index: 4 },
  },
]

describe('GET /api/admin/promotions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns confirmed promotions and totals by type', async () => {
    const builder = createMockQueryBuilder({ data: mockPromotions, error: null })
    vi.mocked(supabaseService.from).mockReturnValue(
      builder as unknown as ReturnType<typeof supabaseService.from>
    )

    const response = await GET()
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(supabaseService.from).toHaveBeenCalledWith('promotions')
    expect(builder.eq).toHaveBeenCalledWith('payment_status', 'confirmed')
    expect(json.promotions).toHaveLength(4)
    expect(json.total).toBe(4)
    expect(json.totals).toEqual({ tip: 1, pin: 2, 'pin-highlight': 1 })
  })

  it('returns zero totals when there are no confirmed promotions', async () => {
    const builder = createMockQueryBuilder({ data: [], error: null })
    vi.mocked(supabaseService.from).mockReturnValue(
      builder as unknown as ReturnType<typeof supabaseService.from>
    )

    const response = await GET()
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.promotions).toHaveLength(0)
    expect(json.total).toBe(0)
    expect(json.totals).toEqual({ tip: 0, pin: 0, 'pin-highlight': 0 })
  })

  it('returns only promotions without a token when unlinked is requested', async () => {
    const unlinkedPromotion = {
      id: 'promotion-unlinked',
      type: 'pin',
      index: 5,
      contact_email: 'pending@example.com',
      payment_status: 'pending',
      amount_paid: 0,
      currency: 'USDT',
      created_at: '2024-01-05T00:00:00Z',
    }
    const builder = createMockQueryBuilder({ data: [unlinkedPromotion], error: null })
    vi.mocked(supabaseService.from).mockReturnValue(
      builder as unknown as ReturnType<typeof supabaseService.from>
    )

    const response = await GET(new Request('http://localhost/api/admin/promotions?unlinked=true'))
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(builder.is).toHaveBeenCalledWith('token_id', null)
    expect(builder.in).toHaveBeenCalledWith('payment_status', ['confirmed', 'collected'])
    expect(builder.eq).toHaveBeenCalledWith('is_active', true)
    expect(json.promotions).toEqual([unlinkedPromotion])
    expect(json.total).toBe(1)
  })

  it('handles database errors', async () => {
    const builder = createMockQueryBuilder({
      data: null,
      error: { message: 'Database connection failed' },
    })
    vi.mocked(supabaseService.from).mockReturnValue(
      builder as unknown as ReturnType<typeof supabaseService.from>
    )

    const response = await GET()
    const json = await response.json()

    expect(response.status).toBe(500)
    expect(json.error).toBe('Database connection failed')
  })
})
