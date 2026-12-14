import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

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
  HDNodeWallet: {
    fromExtendedKey: fromExtendedKeyMock,
  },
  JsonRpcProvider: vi.fn(function MockJsonRpcProvider() {}),
}))

import { GET } from './route'

const derivedAddress = '0x1234567890abcdef1234567890abcdef12345678'

describe('GET /api/payment', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('XPUB', 'test-xpub')
    vi.stubEnv('ALCHEMY_ENDPOINT', 'https://rpc.example')
    vi.stubEnv('ALCHEMY_API_KEY', 'test-key')
    vi.stubEnv('USDT_ADDRESS', '0x0000000000000000000000000000000000000001')
    deriveChildMock.mockReturnValue({ address: derivedAddress })
    fromExtendedKeyMock.mockReturnValue({ deriveChild: deriveChildMock })
    balanceOfMock.mockResolvedValue(BigInt(10000000))
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('returns a JSON-serializable payment balance', async () => {
    const response = await GET()
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json).toEqual({
      address: derivedAddress,
      amount: '10',
      balance: '10000000',
    })
    expect(deriveChildMock).toHaveBeenCalledWith(1)
    expect(balanceOfMock).toHaveBeenCalledWith(derivedAddress, { blockTag: 'latest' })
  })
})
