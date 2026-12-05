import { afterEach, describe, expect, it, vi } from 'vitest'
import { processTokenCR, type CRDetails, type CRListing } from './coinranking'

const listing: CRListing = {
  uuid: 'uuid-1',
  symbol: 'TKN',
  name: 'Token',
  iconUrl: 'https://example.com/logo.png',
  marketCap: '1000000',
  price: '1',
  listedAt: 0,
  tier: 1,
  change: '0',
  rank: 1,
  '24hVolume': '1000',
  btcPrice: '0.00001',
  contractAddresses: [],
}

function socialLink(type: string, url: string): CRDetails['links'][number] {
  return { name: type, url, type }
}

function createDetails(links: CRDetails['links']): CRDetails {
  return {
    uuid: listing.uuid,
    symbol: 'TKN',
    name: 'Token',
    description: 'Test token',
    color: '#000000',
    iconUrl: 'https://example.com/logo.png',
    websiteUrl: 'https://example.com',
    links,
    supply: {
      confirmed: true,
      supplyAt: null,
      circulating: '1000',
      total: '1000',
      max: '1000',
    },
    numberOfMarkets: 0,
    numberOfExchanges: 0,
    marketCap: '1000000',
    fullyDilutedMarketCap: '1000000',
    price: '1',
    btcPrice: '0.00001',
    priceAt: null,
    '24hVolume': '1000',
    change: '0',
    rank: 1,
    sparkline: null,
    allTimeHigh: { price: null, timestamp: null },
    coinrankingUrl: 'https://coinranking.com/coin/uuid-1',
    tier: 1,
    lowVolume: false,
    listedAt: 0,
    notices: [],
    contractAddresses: [],
    tags: [],
    isWrappedTrustless: false,
    wrappedTo: null,
    coinGeckoId: null,
    coinMarketCapId: null,
  }
}

async function processWithLinks(links: CRDetails['links']) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({ data: { coin: createDetails(links) } }),
  }))

  return processTokenCR(listing, [], new Map())
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('processTokenCR social links', () => {
  it('omits social links that only contain a host', async () => {
    const token = await processWithLinks([
      socialLink('twitter', 'https://twitter.com/'),
      socialLink('reddit', 'https://www.reddit.com'),
      socialLink('telegram', 'https://t.me/'),
      socialLink('discord', 'https://discord.gg/'),
      socialLink('facebook', 'https://facebook.com/'),
    ])

    expect(token.social_links).toEqual({})
  })

  it('uses valid links without letting empty links overwrite them', async () => {
    const token = await processWithLinks([
      socialLink('twitter', 'https://twitter.com/'),
      socialLink('twitter', 'https://twitter.com/youngwhale'),
      socialLink('telegram', 'https://t.me/youngwhale'),
      socialLink('telegram', 'https://t.me/'),
      socialLink('discord', 'https://discord.gg/'),
      socialLink('discord', 'https://discord.gg/youngwhale'),
    ])

    expect(token.social_links).toEqual({
      twitter: 'https://twitter.com/youngwhale',
      telegram: 'https://t.me/youngwhale',
      discord: 'https://discord.gg/youngwhale',
    })
  })
})
