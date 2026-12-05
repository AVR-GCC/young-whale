import { afterEach, describe, expect, it, vi } from 'vitest'
import { processTokenCMC, type CMCDetails, type CMCListing } from './coinmarketcap'

const listing: CMCListing = {
  id: 1,
  name: 'Token',
  symbol: 'TKN',
  date_added: '2024-01-01',
  total_supply: 1000,
}

function createDetails(urls: CMCDetails['urls']): CMCDetails {
  return {
    name: 'Token',
    symbol: 'TKN',
    slug: 'token',
    logo: 'https://example.com/logo.png',
    description: 'Test token',
    total_supply: 1000,
    urls,
    category: 'token',
    tags: [],
    'tag-names': [],
  }
}

async function processWithUrls(urls: CMCDetails['urls']) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ data: { [listing.id]: createDetails(urls) } }),
  }))

  return processTokenCMC(listing, [], new Map())
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('processTokenCMC social links', () => {
  it('omits social links that only contain a host', async () => {
    const token = await processWithUrls({
      facebook: ['https://facebook.com/'],
      reddit: ['https://www.reddit.com'],
      twitter: ['https://twitter.com/'],
      telegram: ['https://t.me/'],
      chat: ['https://t.me/', 'https://discord.gg/'],
    })

    expect(token.social_links).toEqual({})
  })

  it('uses later social links with a path and falls back to valid chat links', async () => {
    const token = await processWithUrls({
      twitter: ['https://twitter.com/', 'https://twitter.com/youngwhale'],
      telegram: ['https://t.me/'],
      chat: [
        'https://t.me/',
        'https://t.me/youngwhale',
        'https://discord.gg/',
        'https://discord.gg/youngwhale',
      ],
    })

    expect(token.social_links).toEqual({
      twitter: 'https://twitter.com/youngwhale',
      telegram: 'https://t.me/youngwhale',
      discord: 'https://discord.gg/youngwhale',
    })
  })
})
