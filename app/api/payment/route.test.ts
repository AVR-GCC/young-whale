import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { supabaseService } from '@/lib/supabase/service'

const { balanceOfMock, fromExtendedKeyMock, deriveChildMock } = vi.hoisted(() => ({
  balanceOfMock: vi.fn(),
  fromExtendedKeyMock: vi.fn(),
  deriveChildMock: vi.fn(),
}))

vi.mock('server-only', () => ({}))
vi.mock('ethers', () => ({
  Contract: vi.fn(function MockContract() {
    return { balanceOf: balanceOfMock }
  }),
  formatUnits: (value: bigint, decimals: number) => String(Number(value) / 10 ** decimals),
  HDNodeWallet: {
    fromExtendedKey: fromExtendedKeyMock,
  },
  JsonRpcProvider: vi.fn(function MockJsonRpcProvider() {}),
}))
vi.mock('@/lib/supabase/service', () => ({
  supabaseService: {
    from: vi.fn(),
  },
}))

import { GET } from './route'

const derivedAddress = '0x1234567890abcdef1234567890abcdef12345678'
const tokenId = '00000000-0000-4000-8000-000000000001'

type QueryResult = {
  data: unknown
  error: { message: string } | null
}

function createQueryBuilder(result: QueryResult) {
  const builder = {
    select: vi.fn(),
    eq: vi.fn(),
    maybeSingle: vi.fn(),
  }
  builder.select.mockReturnValue(builder)
  builder.eq.mockReturnValue(builder)
  builder.maybeSingle.mockResolvedValue(result)
  return builder
}

function asQueryBuilder(builder: unknown) {
  return builder as ReturnType<typeof supabaseService.from>
}

function mockDatabase(options: {
  tokenResult?: QueryResult
  promotionResult?: QueryResult
} = {}) {
  const tokenQuery = createQueryBuilder(options.tokenResult ?? { data: { id: tokenId }, error: null })
  const promotionQuery = createQueryBuilder(options.promotionResult ?? {
    data: { type: 'pin', amount_paid: 0 },
    error: null,
  })

  vi.mocked(supabaseService.from).mockImplementation((table: string) => {
    return asQueryBuilder(table === 'tokens' ? tokenQuery : promotionQuery)
  })

  return { tokenQuery, promotionQuery }
}

function createRequest(index: string) {
  return new Request(`http://localhost/api/payment?index=${index}`)
}

describe('GET /api/payment', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(supabaseService.from).mockReset()
    vi.stubEnv('XPUB', 'test-xpub')
    vi.stubEnv('ALCHEMY_ENDPOINT', 'https://rpc.example')
    vi.stubEnv('ALCHEMY_API_KEY', 'test-key')
    vi.stubEnv('USDT_ADDRESS', '0x0000000000000000000000000000000000000001')
    vi.spyOn(console, 'error').mockImplementation(() => {})
    deriveChildMock.mockReturnValue({ address: derivedAddress })
    fromExtendedKeyMock.mockReturnValue({ deriveChild: deriveChildMock })
    balanceOfMock.mockResolvedValue(BigInt(10000000))
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('subtracts collected payments and the current USDT balance from the promotion price', async () => {
    const { tokenQuery, promotionQuery } = mockDatabase({
      promotionResult: { data: { type: 'pin', amount_paid: '500' }, error: null },
    })

    const response = await GET(createRequest('7'))
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json).toEqual({
      address: derivedAddress,
      balance: '10000000',
      amountRemaining: 1490,
    })
    expect(tokenQuery.eq).toHaveBeenCalledWith('index', 7)
    expect(promotionQuery.eq).toHaveBeenCalledWith('token_id', tokenId)
    expect(promotionQuery.eq).toHaveBeenCalledWith('payment_status', 'pending')
    expect(deriveChildMock).toHaveBeenCalledWith(7)
    expect(balanceOfMock).toHaveBeenCalledWith(derivedAddress, { blockTag: 'latest' })
  })

  it('finds a pending promotion by index when no token exists yet', async () => {
    const { promotionQuery } = mockDatabase({
      tokenResult: { data: null, error: null },
      promotionResult: { data: { type: 'pin', amount_paid: 0 }, error: null },
    })

    const response = await GET(createRequest('7'))
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.amountRemaining).toBe(1990)
    expect(promotionQuery.eq).toHaveBeenCalledWith('index', 7)
    expect(promotionQuery.eq).toHaveBeenCalledWith('payment_status', 'pending')
    expect(deriveChildMock).toHaveBeenCalledWith(7)
  })

  it('uses the selected promotion price from the database', async () => {
    mockDatabase({
      promotionResult: { data: { type: 'pin-highlight', amount_paid: 500 }, error: null },
    })

    const response = await GET(createRequest('7'))
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.amountRemaining).toBe(2490)
  })

  it('uses the tip price when checking a tip promotion', async () => {
    balanceOfMock.mockResolvedValue(BigInt(1000000))
    mockDatabase({
      promotionResult: { data: { type: 'tip', amount_paid: 2 }, error: null },
    })

    const response = await GET(createRequest('7'))
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json).toEqual({
      address: derivedAddress,
      balance: '1000000',
      amountRemaining: 2,
    })
  })

  it('clamps the amount remaining to zero after an overpayment', async () => {
    mockDatabase({
      promotionResult: { data: { type: 'pin', amount_paid: 1995 }, error: null },
    })

    const response = await GET(createRequest('7'))
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.amountRemaining).toBe(0)
  })

  it('returns not found when there is no pending promotion', async () => {
    mockDatabase({ promotionResult: { data: null, error: null } })

    const response = await GET(createRequest('7'))

    expect(response.status).toBe(404)
    expect(fromExtendedKeyMock).not.toHaveBeenCalled()
    expect(balanceOfMock).not.toHaveBeenCalled()
  })

  it('rejects an invalid collected amount before checking the chain', async () => {
    mockDatabase({
      promotionResult: { data: { type: 'pin', amount_paid: 'invalid' }, error: null },
    })

    const response = await GET(createRequest('7'))

    expect(response.status).toBe(500)
    expect(fromExtendedKeyMock).not.toHaveBeenCalled()
    expect(balanceOfMock).not.toHaveBeenCalled()
  })

  it.each(['', '-1', '1.5', 'abc', '2147483648'])('rejects invalid index %s', async (index) => {
    const response = await GET(createRequest(index))

    expect(response.status).toBe(400)
    expect(supabaseService.from).not.toHaveBeenCalled()
    expect(fromExtendedKeyMock).not.toHaveBeenCalled()
    expect(balanceOfMock).not.toHaveBeenCalled()
  })
})
