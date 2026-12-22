import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { supabaseService } from '@/lib/supabase/service'
import { verifyCronRequest } from '@/lib/cron/verify'

const {
  balanceOfMock,
  providerSendMock,
  fromExtendedKeyMock,
  deriveChildMock,
} = vi.hoisted(() => ({
  balanceOfMock: vi.fn(),
  providerSendMock: vi.fn(),
  fromExtendedKeyMock: vi.fn(),
  deriveChildMock: vi.fn(),
}))

vi.mock('server-only', () => ({}))
vi.mock('ethers', () => ({
  Contract: vi.fn(function MockContract() {
    return {
      balanceOf: balanceOfMock,
    }
  }),
  formatUnits: (value: bigint, decimals: number) => String(Number(value) / 10 ** decimals),
  HDNodeWallet: {
    fromExtendedKey: fromExtendedKeyMock,
  },
  JsonRpcProvider: vi.fn(function MockJsonRpcProvider() {
    return { send: providerSendMock }
  }),
}))
vi.mock('@/lib/supabase/service', () => ({
  supabaseService: {
    from: vi.fn(),
  },
}))
vi.mock('@/lib/cron/verify', () => ({
  verifyCronRequest: vi.fn(),
}))

import { GET } from './route'

const derivedAddress = '0x1234567890abcdef1234567890abcdef12345678'
const lastTransactionHash = '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'

type QueryResult = {
  data: unknown
  error: { message: string } | null
}

function createQueryBuilder(result: QueryResult) {
  const builder = {
    select: vi.fn(),
    eq: vi.fn(),
    neq: vi.fn(),
    update: vi.fn(),
    maybeSingle: vi.fn(),
    then: vi.fn(),
  }
  builder.select.mockReturnValue(builder)
  builder.eq.mockReturnValue(builder)
  builder.neq.mockReturnValue(builder)
  builder.update.mockReturnValue(builder)
  builder.maybeSingle.mockResolvedValue(result)
  builder.then.mockImplementation((resolve, reject) => Promise.resolve(result).then(resolve, reject))
  return builder
}

function asQueryBuilder(builder: unknown) {
  return builder as ReturnType<typeof supabaseService.from>
}

function createRequest(authHeader?: string) {
  const headers: Record<string, string> = {}
  if (authHeader) headers.Authorization = authHeader
  return new Request('http://localhost/api/cron/payments', { headers })
}

function mockDatabase(options: {
  promotions?: QueryResult
  updates?: QueryResult[]
  deactivationUpdates?: QueryResult[]
  tokenUpdates?: QueryResult[]
} = {}) {
  const listQuery = createQueryBuilder(options.promotions ?? { data: [], error: null })
  const updateQueries = (options.updates ?? []).map((result) => createQueryBuilder(result))
  const deactivationQueries = (options.deactivationUpdates ?? (options.updates ?? []).map(() => ({ data: null, error: null })))
    .map((result) => createQueryBuilder(result))
  const tokenQueries = (options.tokenUpdates ?? []).map((result) => createQueryBuilder(result))
  let promotionCalls = 0
  let tokenIndex = 0

  vi.mocked(supabaseService.from).mockImplementation((table: string) => {
    if (table === 'tokens') {
      return asQueryBuilder(tokenQueries[tokenIndex++])
    }
    const call = promotionCalls++
    if (call === 0) return asQueryBuilder(listQuery)
    const promotionCall = call - 1
    if (promotionCall % 2 === 0) {
      return asQueryBuilder(updateQueries[promotionCall / 2])
    }
    return asQueryBuilder(deactivationQueries[Math.floor(promotionCall / 2)])
  })

  return { listQuery, updateQueries, deactivationQueries, tokenQueries }
}

describe('GET /api/cron/payments', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(supabaseService.from).mockReset()
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('CRON_SECRET', 'test-cron-secret')
    vi.stubEnv('XPUB', 'test-xpub')
    vi.stubEnv('USDT_ADDRESS', '0x0000000000000000000000000000000000000001')
    vi.stubEnv('ALCHEMY_ENDPOINT', 'https://rpc.example')
    vi.stubEnv('ALCHEMY_API_KEY', 'test-key')
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(verifyCronRequest).mockReturnValue(true)
    deriveChildMock.mockReturnValue({ address: derivedAddress })
    fromExtendedKeyMock.mockReturnValue({ deriveChild: deriveChildMock })
    balanceOfMock.mockResolvedValue(BigInt(2000_000000))
    providerSendMock.mockResolvedValue({ transfers: [{ hash: lastTransactionHash }] })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('returns 401 when not in development and Authorization header is invalid', async () => {
    vi.mocked(verifyCronRequest).mockReturnValue(false)

    const response = await GET(createRequest('Bearer wrong-secret'))

    expect(response.status).toBe(401)
    expect(supabaseService.from).not.toHaveBeenCalled()
  })

  it('confirms a pending promotion when the safe balance is sufficient', async () => {
    const { listQuery, updateQueries, deactivationQueries, tokenQueries } = mockDatabase({
      promotions: {
        data: [{
          id: 'promotion-1',
          token_id: 'token-1',
          type: 'pin',
          amount_paid: 0,
          tokens: { index: 7 },
        }],
        error: null,
      },
      updates: [{ data: { id: 'promotion-1' }, error: null }],
      tokenUpdates: [{ data: null, error: null }],
    })

    const response = await GET(createRequest('Bearer test-cron-secret'))
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json).toEqual({ checked: 1, confirmed: 1, failed: 0 })
    expect(listQuery.eq).toHaveBeenCalledWith('payment_status', 'pending')
    expect(deriveChildMock).toHaveBeenCalledWith(7)
    expect(balanceOfMock).toHaveBeenCalledWith(derivedAddress, { blockTag: 'safe' })
    expect(providerSendMock).toHaveBeenCalledWith('alchemy_getAssetTransfers', {
      fromBlock: '0x0',
      toBlock: 'latest',
      toAddress: derivedAddress,
      contractAddresses: ['0x0000000000000000000000000000000000000001'],
      category: ['erc20'],
      order: 'desc',
      maxCount: '0x1',
      excludeZeroValue: true,
      withMetadata: false,
    })
    expect(updateQueries[0].update).toHaveBeenCalledWith({
      payment_status: 'confirmed',
      is_active: true,
      invoice_id: lastTransactionHash,
      starts_at: expect.any(String),
      expires_at: expect.any(String),
    })
    expect(updateQueries[0].eq).toHaveBeenCalledWith('id', 'promotion-1')
    expect(updateQueries[0].eq).toHaveBeenCalledWith('payment_status', 'pending')
    expect(deactivationQueries[0].update).toHaveBeenCalledWith({ is_active: false })
    expect(deactivationQueries[0].eq).toHaveBeenCalledWith('token_id', 'token-1')
    expect(deactivationQueries[0].eq).toHaveBeenCalledWith('is_active', true)
    expect(deactivationQueries[0].neq).toHaveBeenCalledWith('id', 'promotion-1')
    expect(tokenQueries[0].update).toHaveBeenCalledWith({ is_promoted: true })
    expect(tokenQueries[0].eq).toHaveBeenCalledWith('id', 'token-1')
  })

  it('adds the promotion website url to the token when it has none', async () => {
    const { tokenQueries } = mockDatabase({
      promotions: {
        data: [{
          id: 'promotion-1',
          token_id: 'token-1',
          type: 'pin',
          amount_paid: 0,
          website_url: 'https://testtoken.example',
          tokens: { index: 7, website_url: null },
        }],
        error: null,
      },
      updates: [{ data: { id: 'promotion-1' }, error: null }],
      tokenUpdates: [{ data: null, error: null }],
    })

    const response = await GET(createRequest('Bearer test-cron-secret'))

    expect(response.status).toBe(200)
    expect(tokenQueries[0].update).toHaveBeenCalledWith({
      is_promoted: true,
      website_url: 'https://testtoken.example',
    })
  })

  it('does not overwrite an existing token website url', async () => {
    const { tokenQueries } = mockDatabase({
      promotions: {
        data: [{
          id: 'promotion-1',
          token_id: 'token-1',
          type: 'pin',
          amount_paid: 0,
          website_url: 'https://promotion.example',
          tokens: { index: 7, website_url: 'https://original.example' },
        }],
        error: null,
      },
      updates: [{ data: { id: 'promotion-1' }, error: null }],
      tokenUpdates: [{ data: null, error: null }],
    })

    const response = await GET(createRequest('Bearer test-cron-secret'))

    expect(response.status).toBe(200)
    expect(tokenQueries[0].update).toHaveBeenCalledWith({ is_promoted: true })
  })

  it('does not confirm a promotion when the safe balance is insufficient', async () => {
    balanceOfMock.mockResolvedValue(BigInt(1999_000000))
    mockDatabase({
      promotions: {
        data: [{
          id: 'promotion-1',
          token_id: 'token-1',
          type: 'pin',
          amount_paid: 0,
          tokens: { index: 7 },
        }],
        error: null,
      },
    })

    const response = await GET(createRequest('Bearer test-cron-secret'))
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json).toEqual({ checked: 1, confirmed: 0, failed: 0 })
    expect(providerSendMock).not.toHaveBeenCalled()
  })

  it('subtracts already collected amounts from the promotion price', async () => {
    balanceOfMock.mockResolvedValue(BigInt(1500_000000))
    const { updateQueries, tokenQueries } = mockDatabase({
      promotions: {
        data: [{
          id: 'promotion-1',
          token_id: 'token-1',
          type: 'pin',
          amount_paid: 500,
          tokens: { index: 7 },
        }],
        error: null,
      },
      updates: [{ data: { id: 'promotion-1' }, error: null }],
      tokenUpdates: [{ data: null, error: null }],
    })

    const response = await GET(createRequest('Bearer test-cron-secret'))
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json).toEqual({ checked: 1, confirmed: 1, failed: 0 })
    expect(updateQueries[0].update).toHaveBeenCalledWith({
      payment_status: 'confirmed',
      is_active: true,
      invoice_id: lastTransactionHash,
      starts_at: expect.any(String),
      expires_at: expect.any(String),
    })
    expect(tokenQueries[0].update).toHaveBeenCalledWith({ is_promoted: true })
  })

  it('sets starts_at to now and expires_at using the promotion duration', async () => {
    const now = new Date('2026-12-20T12:00:00.000Z')
    vi.useFakeTimers()
    vi.setSystemTime(now)
    const { updateQueries } = mockDatabase({
      promotions: {
        data: [{
          id: 'promotion-1',
          token_id: 'token-1',
          type: 'pin',
          amount_paid: 0,
          tokens: { index: 7 },
        }],
        error: null,
      },
      updates: [{ data: { id: 'promotion-1' }, error: null }],
      tokenUpdates: [{ data: null, error: null }],
    })

    const response = await GET(createRequest('Bearer test-cron-secret'))

    expect(response.status).toBe(200)
    expect(updateQueries[0].update).toHaveBeenCalledWith({
      payment_status: 'confirmed',
      is_active: true,
      invoice_id: lastTransactionHash,
      starts_at: '2026-12-20T12:00:00.000Z',
      expires_at: '2027-01-19T12:00:00.000Z',
    })
  })

  it('confirms a tip promotion and expires it after its short duration', async () => {
    const now = new Date('2026-12-20T12:00:00.000Z')
    vi.useFakeTimers()
    vi.setSystemTime(now)
    balanceOfMock.mockResolvedValue(BigInt(5_000000))
    const { updateQueries, tokenQueries } = mockDatabase({
      promotions: {
        data: [{
          id: 'promotion-tip',
          token_id: 'token-1',
          type: 'tip',
          amount_paid: 0,
          tokens: { index: 7 },
        }],
        error: null,
      },
      updates: [{ data: { id: 'promotion-tip' }, error: null }],
      tokenUpdates: [{ data: null, error: null }],
    })

    const response = await GET(createRequest('Bearer test-cron-secret'))
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json).toEqual({ checked: 1, confirmed: 1, failed: 0 })
    expect(updateQueries[0].update).toHaveBeenCalledWith({
      payment_status: 'confirmed',
      is_active: true,
      invoice_id: lastTransactionHash,
      starts_at: '2026-12-20T12:00:00.000Z',
      expires_at: '2026-12-20T12:20:00.000Z',
    })
    expect(tokenQueries[0].update).toHaveBeenCalledWith({ is_promoted: true })
  })

  it('uses the most recent transfer returned for the payment address', async () => {
    const earlierTransactionHash = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
    providerSendMock.mockResolvedValue({
      transfers: [
        { hash: lastTransactionHash },
        { hash: earlierTransactionHash },
      ],
    })
    const { updateQueries } = mockDatabase({
      promotions: {
        data: [{
          id: 'promotion-1',
          token_id: 'token-1',
          type: 'pin',
          amount_paid: 0,
          tokens: { index: 7 },
        }],
        error: null,
      },
      updates: [{ data: { id: 'promotion-1' }, error: null }],
      tokenUpdates: [{ data: null, error: null }],
    })

    const response = await GET(createRequest('Bearer test-cron-secret'))

    expect(response.status).toBe(200)
    expect(updateQueries[0].update).toHaveBeenCalledWith({
      payment_status: 'confirmed',
      is_active: true,
      invoice_id: lastTransactionHash,
      starts_at: expect.any(String),
      expires_at: expect.any(String),
    })
  })

  it('skips promotions with an invalid token index without checking the chain', async () => {
    mockDatabase({
      promotions: {
        data: [{
          id: 'promotion-1',
          token_id: 'token-1',
          type: 'pin',
          amount_paid: 0,
          tokens: { index: null },
        }],
        error: null,
      },
    })

    const response = await GET(createRequest('Bearer test-cron-secret'))
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json).toEqual({ checked: 1, confirmed: 0, failed: 1 })
    expect(balanceOfMock).not.toHaveBeenCalled()
  })

  it('returns 500 on database error', async () => {
    mockDatabase({ promotions: { data: null, error: { message: 'DB error' } } })

    const response = await GET(createRequest('Bearer test-cron-secret'))
    const json = await response.json()

    expect(response.status).toBe(500)
    expect(json.error).toBe('DB error')
  })
})
