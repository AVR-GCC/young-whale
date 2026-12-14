import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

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

import { GET } from './route'

const derivedAddress = '0x1234567890abcdef1234567890abcdef12345678'

function createRequest(index: string) {
  return new Request(`http://localhost/api/payment/address?index=${index}`)
}

describe('GET /api/payment/address', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('XPUB', 'test-xpub')
    deriveChildMock.mockReturnValue({ address: derivedAddress })
    fromExtendedKeyMock.mockReturnValue({ deriveChild: deriveChildMock })
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('derives and returns only the address for the requested index', async () => {
    const response = await GET(createRequest('1'))
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json).toEqual({ address: derivedAddress })
    expect(fromExtendedKeyMock).toHaveBeenCalledWith('test-xpub')
    expect(deriveChildMock).toHaveBeenCalledWith(1)
  })

  it.each(['', '-1', '1.5', 'abc', '2147483648'])('rejects invalid index %s', async (index) => {
    const response = await GET(createRequest(index))

    expect(response.status).toBe(400)
    expect(fromExtendedKeyMock).not.toHaveBeenCalled()
  })

  it('returns a server error when XPUB is not configured', async () => {
    vi.stubEnv('XPUB', '')

    const response = await GET(createRequest('1'))

    expect(response.status).toBe(500)
    expect(fromExtendedKeyMock).not.toHaveBeenCalled()
  })
})
