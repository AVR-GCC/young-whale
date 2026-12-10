import { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { supabaseService } from '@/lib/supabase/service'
import TokenTerminal from '@/app/components/TokenTerminal'
import { categories } from '@/app/lib/categories'
import type { TokenWithHashtags } from '@/shared/types'
import {
  decodeTokenSlug,
  getTokenPath,
  getTokenSlugSearchPattern,
  normalizeTokenSlug,
} from '@/lib/token-slug'

async function getChains(): Promise<{ chainIcons: Record<string, string>, chainExplorers: Record<string, string> }> {
  const { data, error } = await supabaseService
    .from('chains')
    .select('id, icon, explorer_prefix')

  if (error) {
    console.error('Error fetching chains:', error.message)
    return { chainIcons: {}, chainExplorers: {} }
  }

  const chainIcons: Record<string, string> = {}
  const chainExplorers: Record<string, string> = {}
  data?.forEach((chain: { id: string; icon: string | null; explorer_prefix: string | null }) => {
    if (chain.icon) {
      chainIcons[chain.id] = chain.icon
    }
    if (chain.explorer_prefix) {
      chainExplorers[chain.id] = chain.explorer_prefix
    }
  })
  return { chainIcons, chainExplorers }
}

interface TokenPageProps {
  params: Promise<{ slug: string }>
}

async function getToken(slug: string): Promise<TokenWithHashtags | null> {
  const decodedSlug = decodeTokenSlug(slug)
  const normalizedSlug = normalizeTokenSlug(decodedSlug)
  const selectTokens = () => supabaseService
    .from('tokens')
    .select(
      `*,
      token_hashtags(
        hashtags(id, name, slug)
      )`
    )

  // exact
  const { data: exactToken, error: exactError } = await selectTokens()
    .eq('slug', decodedSlug)
    .not('published_at', 'is', null)
    .maybeSingle()

  if (exactError) {
    return null
  }

  let token = exactToken

  if (!token) {
    // ilike
    const { data, error } = await selectTokens()
      .ilike('slug', getTokenSlugSearchPattern(decodedSlug))
      .not('published_at', 'is', null)
      .order('created_at', { ascending: true })

    if (error) {
      return null
    }

    const matches = (data ?? []).filter(
      (candidate) => normalizeTokenSlug(candidate.slug) === normalizedSlug
    )
    token = matches.find(
      (candidate) => candidate.slug.toLowerCase() === decodedSlug.toLowerCase()
    ) ?? matches[0] ?? null
  }

  if (!token) {
    // symbol
    const { data, error } = await selectTokens()
      .ilike('symbol', getTokenSlugSearchPattern(decodedSlug))
      .not('published_at', 'is', null)
      .order('created_at', { ascending: true })

    if (error) {
      return null
    }

    token = (data ?? []).find(
      (candidate) => normalizeTokenSlug(candidate.symbol) === normalizedSlug
    ) ?? null
  }

  if (!token) {
    return null
  }

  return {
    ...token,
    hashtags:
      token.token_hashtags?.map(
        (th: { hashtags: { id: string; name: string; slug: string } }) => th.hashtags
      ) ?? [],
  }
}

export async function generateMetadata({ params }: TokenPageProps): Promise<Metadata> {
  const { slug } = await params
  const token = await getToken(slug)

  if (!token) {
    return {
      title: 'Token Not Found | Young Whale',
      description: 'This token could not be found.',
    }
  }

  const title = `${token.name} (${token.symbol}) on ${token.chain} | Young Whale`
  const description = token.full_description || token.short_description || `Explore ${token.name} (${token.symbol}) token details on ${token.chain}.`
  const canonicalUrl = `https://youngwhale.io${getTokenPath(token.slug)}`

  return {
    title,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title,
      description,
      type: 'article',
      url: canonicalUrl,
      images: token.logo_url ? [token.logo_url] : [],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: token.logo_url ? [token.logo_url] : [],
    },
  }
}

export default async function TokenPage({ params }: TokenPageProps) {
  const { slug } = await params
  const token = await getToken(slug)

  if (!token) {
    notFound()
  }

  const { chainIcons, chainExplorers } = await getChains()
  const category = categories.find((c) => c.id === token.category)
  const themeColor = category?.color ?? '#22D3EE'
  const canonicalUrl = `https://youngwhale.io${getTokenPath(token.slug)}`

  const now = new Date()
  const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000)
  const isExpired = new Date(token.created_at) < oneDayAgo

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: `${token.name} (${token.symbol})`,
    description: token.full_description || token.short_description || '',
    url: canonicalUrl,
    image: token.logo_url || undefined,
    datePublished: token.published_at || token.created_at,
    dateModified: token.updated_at,
    mainEntity: {
      '@type': 'Thing',
      name: token.name,
      identifier: token.contract_address || undefined,
      additionalType: `Cryptocurrency on ${token.chain}`,
    },
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <div className="w-full px-4 pt-4 sm:px-5 sm:pt-6">
        <Link
          href="/"
          className="inline-flex items-center text-sm font-medium text-slate-400 transition-colors hover:text-cyan-400"
        >
          <div style={{ fontSize: 25, marginBottom: 5 }}>←</div> Back to Young Whale
        </Link>
        <h1 className="mt-3 break-words font-oxanium text-2xl font-bold leading-tight tracking-wide text-[#F8FAFC] sm:text-3xl">
          {token.name} ({token.symbol}) on {token.chain}
        </h1>
      </div>
      <TokenTerminal
        token={token}
        themeColor={themeColor}
        isExpired={isExpired}
        isExpanded={true}
        chainIcons={chainIcons}
        chainExplorers={chainExplorers}
      />
    </>
  )
}
