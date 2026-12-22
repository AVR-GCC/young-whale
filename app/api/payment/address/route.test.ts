import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { supabaseService } from '@/lib/supabase/service'

const { fromExtendedKeyMock, deriveChildMock } = vi.hoisted(() => ({
  fromExtendedKeyMock: vi.fn(),
  deriveChildMock: vi.fn(),
}))

vi.mock('server-only', () => ({}))
vi.mock('ethers', () => ({
  HDNodeWallet: {
    fromExtendedKey: fromExtendedKeyMock,
  },
}))
vi.mock('@/lib/supabase/service', () => ({
  supabaseService: {
    from: vi.fn(),
  },
}))

import { GET } from './route'

const derivedAddress = '0x1234567890abcdef1234567890abcdef12345678'
const tokenId = '00000000-0000-4000-8000-000000000001'
const promotionId = '00000000-0000-4000-8000-000000000002'
const websiteUrl = 'https://testtoken.example'
const createdPromotion = { id: promotionId, type: 'pin', amount_paid: 0, website_url: websiteUrl }

type QueryResult = {
  data: unknown
  error: { message: string; code?: string } | null
}

function createQueryBuilder(result: QueryResult) {
  const builder = {
    select: vi.fn(),
    eq: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    in: vi.fn(),
    maybeSingle: vi.fn(),
    single: vi.fn(),
  }
  builder.select.mockReturnValue(builder)
  builder.eq.mockReturnValue(builder)
  builder.in.mockReturnValue(builder)
  builder.insert.mockReturnValue(builder)
  builder.update.mockReturnValue(builder)
  builder.maybeSingle.mockResolvedValue(result)
  builder.single.mockResolvedValue(result)
  return builder
}

function asQueryBuilder(builder: unknown) {
  return builder as ReturnType<typeof supabaseService.from>
}

function mockDatabase(options: {
  tokenResult?: QueryResult
  existingResult?: QueryResult
  insertResult?: QueryResult
  concurrentResult?: QueryResult
  activePinResult?: QueryResult
  updateResult?: QueryResult
  requestType?: string
  noTokenLookup?: boolean
} = {}) {
  const tokenQuery = createQueryBuilder(options.tokenResult ?? { data: { id: tokenId }, error: null })
  const pendingQuery = createQueryBuilder(options.existingResult ?? { data: null, error: null })
  const insertQuery = createQueryBuilder(options.insertResult ?? { data: createdPromotion, error: null })
  const concurrentQuery = createQueryBuilder(options.concurrentResult ?? { data: createdPromotion, error: null })
  const activePinQuery = createQueryBuilder(options.activePinResult ?? { data: null, error: null })
  const updateQuery = createQueryBuilder(options.updateResult ?? { data: { id: promotionId }, error: null })
  const promotionQueries: ReturnType<typeof createQueryBuilder>[] = []

  if (!options.noTokenLookup) {
    if (options.requestType === 'pin-highlight') {
      promotionQueries.push(activePinQuery)
    }
    promotionQueries.push(pendingQuery)
  }
  if (!options.existingResult?.data) {
    promotionQueries.push(insertQuery)
    if (options.insertResult?.error?.code === '23505') {
      promotionQueries.push(concurrentQuery)
    }
  }
  promotionQueries.push(updateQuery)

  let promotionIndex = 0
  vi.mocked(supabaseService.from).mockImplementation((table: string) => {
    return asQueryBuilder(table === 'tokens' ? tokenQuery : promotionQueries[promotionIndex++])
  })

  return { tokenQuery, pendingQuery, insertQuery, concurrentQuery, activePinQuery, updateQuery }
}

function createRequest({
  index = '1',
  type = 'pin',
  email = 'operator@example.com',
  url = websiteUrl,
}: { index?: string | null; type?: string; email?: string; url?: string } = {}) {
  const params = new URLSearchParams({ type, email, url })
  if (index !== null) params.set('index', index)
  return new Request(`http://localhost/api/payment/address?${params}`)
}

describe('GET /api/payment/address', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(supabaseService.from).mockReset()
    vi.stubEnv('XPUB', 'test-xpub')
    vi.spyOn(console, 'error').mockImplementation(() => {})
    deriveChildMock.mockReturnValue({ address: derivedAddress })
    fromExtendedKeyMock.mockReturnValue({ deriveChild: deriveChildMock })
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('creates a pending promotion and returns its address and canonical details', async () => {
    const { tokenQuery, pendingQuery, insertQuery } = mockDatabase()

    const response = await GET(createRequest({ email: ' Operator@Example.com ' }))
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json).toEqual({
      address: derivedAddress,
      promotionId,
      amountRemaining: 2000,
      index: 1,
    })
    expect(tokenQuery.eq).toHaveBeenCalledWith('index', 1)
    expect(pendingQuery.eq).toHaveBeenCalledWith('token_id', tokenId)
    expect(pendingQuery.eq).toHaveBeenCalledWith('payment_status', 'pending')
    expect(insertQuery.insert).toHaveBeenCalledWith({
      token_id: tokenId,
      index: 1,
      type: 'pin',
      amount_paid: 0,
      currency: 'USDT',
      contact_email: 'operator@example.com',
      website_url: websiteUrl,
      payment_status: 'pending',
    })
    expect(fromExtendedKeyMock).toHaveBeenCalledWith('test-xpub')
    expect(deriveChildMock).toHaveBeenCalledWith(1)
  })

  it('creates a tokenless promotion and derives its address from the inserted index', async () => {
    const derivedIndex = 42
    const tokenlessPromotion = {
      id: promotionId,
      type: 'pin',
      amount_paid: 0,
      website_url: websiteUrl,
      index: derivedIndex,
    }
    const { insertQuery } = mockDatabase({
      insertResult: { data: tokenlessPromotion, error: null },
      noTokenLookup: true,
    })

    const response = await GET(createRequest({ index: null }))
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json).toEqual({
      address: derivedAddress,
      promotionId,
      amountRemaining: 2000,
      index: derivedIndex,
    })
    expect(insertQuery.insert).toHaveBeenCalledWith({
      token_id: null,
      type: 'pin',
      amount_paid: 0,
      currency: 'USDT',
      contact_email: 'operator@example.com',
      website_url: websiteUrl,
      payment_status: 'pending',
    })
    expect(deriveChildMock).toHaveBeenCalledWith(derivedIndex)
  })

  it('treats an undefined index string as a tokenless promotion', async () => {
    const tokenlessPromotion = {
      id: promotionId,
      type: 'pin',
      amount_paid: 0,
      website_url: websiteUrl,
      index: 9,
    }
    const { insertQuery } = mockDatabase({
      insertResult: { data: tokenlessPromotion, error: null },
      noTokenLookup: true,
    })

    const response = await GET(createRequest({ index: 'undefined' }))
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.amountRemaining).toBe(2000)
    expect(insertQuery.insert).toHaveBeenCalledWith(expect.objectContaining({
      token_id: null,
      amount_paid: 0,
    }))
    expect(deriveChildMock).toHaveBeenCalledWith(9)
  })

  it('creates a highlighted promotion for the pin-highlight type', async () => {
    const highlightedPromotion = { id: promotionId, type: 'pin-highlight', amount_paid: 0, website_url: websiteUrl }
    const { insertQuery } = mockDatabase({
      insertResult: { data: highlightedPromotion, error: null },
      requestType: 'pin-highlight',
    })

    const response = await GET(createRequest({ type: 'pin-highlight' }))
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.amountRemaining).toBe(3000)
    expect(insertQuery.insert).toHaveBeenCalledWith(expect.objectContaining({
      type: 'pin-highlight',
      amount_paid: 0,
    }))
  })

  it('charges only the difference when upgrading an active pin promotion', async () => {
    const highlightedPromotion = { id: promotionId, type: 'pin-highlight', amount_paid: 2000, website_url: websiteUrl }
    const { insertQuery, activePinQuery } = mockDatabase({
      insertResult: { data: highlightedPromotion, error: null },
      activePinResult: { data: { id: 'pin-promotion-id', amount_paid: '2000' }, error: null },
      requestType: 'pin-highlight',
    })

    const response = await GET(createRequest({ type: 'pin-highlight' }))
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.amountRemaining).toBe(1000)
    expect(activePinQuery.eq).toHaveBeenCalledWith('token_id', tokenId)
    expect(activePinQuery.eq).toHaveBeenCalledWith('type', 'pin')
    expect(activePinQuery.in).toHaveBeenCalledWith('payment_status', ['confirmed', 'collected'])
    expect(activePinQuery.eq).toHaveBeenCalledWith('is_active', true)
    expect(insertQuery.insert).toHaveBeenCalledWith(expect.objectContaining({
      type: 'pin-highlight',
      amount_paid: 2000,
    }))
  })

  it('reuses the active pin contact email when upgrading without an email', async () => {
    const highlightedPromotion = { id: promotionId, type: 'pin-highlight', amount_paid: 2000, website_url: websiteUrl }
    const { insertQuery } = mockDatabase({
      insertResult: { data: highlightedPromotion, error: null },
      activePinResult: {
        data: { id: 'pin-promotion-id', amount_paid: 2000, contact_email: 'Upgrade@Example.com' },
        error: null,
      },
      requestType: 'pin-highlight',
    })

    const response = await GET(createRequest({ type: 'pin-highlight', email: '' }))
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.amountRemaining).toBe(1000)
    expect(insertQuery.insert).toHaveBeenCalledWith(expect.objectContaining({
      amount_paid: 2000,
      contact_email: 'upgrade@example.com',
    }))
  })

  it('creates a tip promotion with its configured price', async () => {
    const tipPromotion = { id: promotionId, type: 'tip', amount_paid: 0, website_url: websiteUrl }
    const { insertQuery } = mockDatabase({
      insertResult: { data: tipPromotion, error: null },
    })

    const response = await GET(createRequest({ type: 'tip' }))
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.amountRemaining).toBe(5)
    expect(insertQuery.insert).toHaveBeenCalledWith(expect.objectContaining({
      type: 'tip',
      amount_paid: 0,
    }))
  })

  it('updates the website url of an existing pending promotion when it changes', async () => {
    const existingPromotion = { id: promotionId, type: 'pin', amount_paid: 500, website_url: 'https://old.example' }
    const { updateQuery } = mockDatabase({
      existingResult: { data: existingPromotion, error: null },
    })

    const response = await GET(createRequest())

    expect(response.status).toBe(200)
    expect(updateQuery.update).toHaveBeenCalledWith({ website_url: websiteUrl })
  })

  it('reuses an existing pending promotion and subtracts its paid amount', async () => {
    const existingPromotion = { id: promotionId, type: 'pin-highlight', amount_paid: '500', website_url: websiteUrl }
    const { insertQuery, updateQuery } = mockDatabase({
      existingResult: { data: existingPromotion, error: null },
      requestType: 'pin-highlight',
    })

    const response = await GET(createRequest({ type: 'pin-highlight' }))
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json).toEqual({
      address: derivedAddress,
      promotionId,
      amountRemaining: 2500,
      index: 1,
    })
    expect(insertQuery.insert).not.toHaveBeenCalled()
    expect(updateQuery.update).not.toHaveBeenCalled()
  })

  it('changes an existing pending promotion to the client-selected type', async () => {
    const existingPromotion = { id: promotionId, type: 'pin-highlight', amount_paid: 500, website_url: websiteUrl }
    const { updateQuery } = mockDatabase({
      existingResult: { data: existingPromotion, error: null },
    })

    const response = await GET(createRequest({ type: 'pin' }))
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.amountRemaining).toBe(1500)
    expect(updateQuery.update).toHaveBeenCalledWith({ type: 'pin' })
    expect(updateQuery.eq).toHaveBeenCalledWith('id', promotionId)
    expect(updateQuery.eq).toHaveBeenCalledWith('payment_status', 'pending')
  })

  it.each([2000, 2500])('confirms a promotion when its paid amount is %s', async (amountPaid) => {
    const existingPromotion = { id: promotionId, type: 'pin', amount_paid: amountPaid, website_url: websiteUrl }
    const { updateQuery } = mockDatabase({
      existingResult: { data: existingPromotion, error: null },
    })

    const response = await GET(createRequest({ type: 'pin' }))
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.amountRemaining).toBe(0)
    expect(updateQuery.update).toHaveBeenCalledWith({ payment_status: 'confirmed' })
  })

  it('changes the type and confirms when the paid amount covers the new price', async () => {
    const existingPromotion = { id: promotionId, type: 'pin-highlight', amount_paid: 2500, website_url: websiteUrl }
    const { updateQuery } = mockDatabase({
      existingResult: { data: existingPromotion, error: null },
    })

    const response = await GET(createRequest({ type: 'pin' }))
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.amountRemaining).toBe(0)
    expect(updateQuery.update).toHaveBeenCalledWith({
      type: 'pin',
      payment_status: 'confirmed',
    })
  })

  it('loads the winning pending promotion after a concurrent insert conflict', async () => {
    const concurrentPromotion = { id: promotionId, type: 'pin', amount_paid: 0, website_url: websiteUrl }
    const { concurrentQuery } = mockDatabase({
      insertResult: { data: null, error: { message: 'duplicate key', code: '23505' } },
      concurrentResult: { data: concurrentPromotion, error: null },
    })

    const response = await GET(createRequest())
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.promotionId).toBe(promotionId)
    expect(json.amountRemaining).toBe(2000)
    expect(concurrentQuery.maybeSingle).toHaveBeenCalledTimes(1)
  })

  it.each(['', '-1', '1.5', 'abc', '2147483648'])('rejects invalid index %s', async (index) => {
    const response = await GET(createRequest({ index }))

    expect(response.status).toBe(400)
    expect(supabaseService.from).not.toHaveBeenCalled()
    expect(fromExtendedKeyMock).not.toHaveBeenCalled()
  })

  it.each(['', '2000', '3000', 'abc'])('rejects invalid type %s', async (type) => {
    const response = await GET(createRequest({ type }))

    expect(response.status).toBe(400)
    expect(supabaseService.from).not.toHaveBeenCalled()
  })

  it('rejects a missing website url', async () => {
    const response = await GET(createRequest({ url: '' }))

    expect(response.status).toBe(400)
    expect(supabaseService.from).not.toHaveBeenCalled()
  })

  it.each(['', 'invalid', 'a@b'])('rejects invalid email %s', async (email) => {
    const response = await GET(createRequest({ email }))

    expect(response.status).toBe(400)
    expect(supabaseService.from).not.toHaveBeenCalled()
  })

  it('returns a server error when XPUB is not configured', async () => {
    vi.stubEnv('XPUB', '')

    const response = await GET(createRequest())

    expect(response.status).toBe(500)
    expect(supabaseService.from).not.toHaveBeenCalled()
    expect(fromExtendedKeyMock).not.toHaveBeenCalled()
  })

  it('returns not found when the derivation index has no token', async () => {
    mockDatabase({ tokenResult: { data: null, error: null } })

    const response = await GET(createRequest())

    expect(response.status).toBe(404)
    expect(fromExtendedKeyMock).not.toHaveBeenCalled()
  })

  it('returns a server error when promotion insertion fails', async () => {
    mockDatabase({
      insertResult: { data: null, error: { message: 'database unavailable' } },
    })

    const response = await GET(createRequest())

    expect(response.status).toBe(500)
    expect(fromExtendedKeyMock).not.toHaveBeenCalled()
  })
})
