import { NextResponse } from 'next/server'
import { supabaseService } from '@/lib/supabase/service'
import { requireAdminApi } from '@/lib/admin-auth'
import type { Token, TokenStatus, TokenCategory, Confidence, SourceType } from '@/shared/types'

export const maxDuration = 60

interface TokenFilters {
  search?: string
  status?: TokenStatus[]
  category?: TokenCategory[]
  confidence?: Confidence[]
  chain?: string[]
  source_type?: SourceType[]
  created_after?: string
  created_before?: string
  published_after?: string
  published_before?: string
  has_issues?: boolean
  review_queue?: boolean
}

interface TokenSort {
  column: keyof Token | 'hashtags'
  direction: 'asc' | 'desc'
}

function buildTokenQuery(
  filters: TokenFilters,
  sort: TokenSort,
  page: number,
  pageSize: number
) {
  let query = supabaseService
    .from('tokens')
    .select(
      `*,
      token_hashtags(
        hashtags(id, name, slug)
      )`,
      { count: 'exact' }
    )

  if (filters.search) {
    const searchTerm = `%${filters.search}%`
    query = query.or(
      `name.ilike.${searchTerm},symbol.ilike.${searchTerm},contract_address.ilike.${searchTerm}`
    )
  }

  if (filters.status?.length) {
    query = query.in('status', filters.status)
  }

  if (filters.category?.length) {
    query = query.in('category', filters.category)
  }

  if (filters.confidence?.length) {
    query = query.in('confidence', filters.confidence)
  }

  if (filters.chain?.length) {
    query = query.in('chain', filters.chain)
  }

  if (filters.source_type?.length) {
    query = query.in('source_type', filters.source_type)
  }

  if (filters.created_after) {
    query = query.gte('created_at', filters.created_after)
  }

  if (filters.created_before) {
    query = query.lte('created_at', filters.created_before)
  }

  if (filters.published_after) {
    query = query.gte('published_at', filters.published_after)
  }

  if (filters.published_before) {
    query = query.lte('published_at', filters.published_before)
  }

  if (filters.has_issues) {
    query = query.or(
      'short_description.is.null,short_description.eq.,full_description.is.null,full_description.eq.,category.is.null,confidence.eq.low'
    )
  }

  if (filters.review_queue) {
    query = query.eq('status', 'pending_review').order('created_at', { ascending: true })
  } else {
    const ascending = sort.direction === 'asc'
    query = query.order(sort.column as string, { ascending })
  }

  const from = (page - 1) * pageSize
  const to = from + pageSize - 1
  query = query.range(from, to)

  return query
}

export async function GET(request: Request) {
  const authResult = await requireAdminApi()
  if (authResult instanceof NextResponse) return authResult

  try {
    const { searchParams } = new URL(request.url)

    const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10))
    const pageSize = Math.min(100, Math.max(1, parseInt(searchParams.get('pageSize') ?? '25', 10)))

    const filters: TokenFilters = {
      search: searchParams.get('search') ?? undefined,
      status: searchParams.getAll('status') as TokenStatus[],
      category: searchParams.getAll('category') as TokenCategory[],
      confidence: searchParams.getAll('confidence') as Confidence[],
      chain: searchParams.getAll('chain'),
      source_type: searchParams.getAll('source_type') as SourceType[],
      created_after: searchParams.get('created_after') ?? undefined,
      created_before: searchParams.get('created_before') ?? undefined,
      published_after: searchParams.get('published_after') ?? undefined,
      published_before: searchParams.get('published_before') ?? undefined,
      has_issues: searchParams.get('has_issues') === 'true',
      review_queue: searchParams.get('review_queue') === 'true',
    }

    const sort: TokenSort = {
      column: (searchParams.get('sortColumn') as keyof Token) ?? 'created_at',
      direction: (searchParams.get('sortDirection') as 'asc' | 'desc') ?? 'desc',
    }

    const { data, error, count } = await buildTokenQuery(filters, sort, page, pageSize)

    if (error) {
      console.error('Failed to fetch tokens:', error.message)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    const tokens = (data ?? []).map((token) => ({
      ...token,
      hashtags: token.token_hashtags?.map((th: { hashtags: { id: string; name: string; slug: string } }) => th.hashtags) ?? [],
    }))

    return NextResponse.json({
      tokens,
      pagination: {
        page,
        pageSize,
        total: count ?? 0,
        totalPages: Math.ceil((count ?? 0) / pageSize),
      },
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    console.error('Tokens GET error:', message)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const authResult = await requireAdminApi()
  if (authResult instanceof NextResponse) return authResult

  try {
    const body = await request.json()

    // Required fields
    const { name, symbol, chain, contract_address, category } = body
    const rawPromotionId = body.promotion_id
    const promotionId =
      typeof rawPromotionId === 'string' && rawPromotionId.trim().length > 0
        ? rawPromotionId.trim()
        : null

    if (rawPromotionId !== undefined && rawPromotionId !== null && rawPromotionId !== '' && !promotionId) {
      return NextResponse.json({ error: 'Invalid promotion ID' }, { status: 400 })
    }

    if (!name || !symbol || !chain || !category) {
      return NextResponse.json(
        { error: 'Missing required fields: name, symbol, chain, category' },
        { status: 400 }
      )
    }

    let promotionToAttach: { id: string; index: number } | null = null
    if (promotionId) {
      const { data: promotion, error: promotionError } = await supabaseService
        .from('promotions')
        .select('id, index')
        .eq('id', promotionId)
        .is('token_id', null)
        .maybeSingle()

      if (promotionError) {
        console.error('Failed to find unlinked promotion:', promotionError.message)
        return NextResponse.json({ error: promotionError.message }, { status: 500 })
      }

      if (!promotion) {
        return NextResponse.json(
          { error: 'Promotion not found or already attached' },
          { status: 400 }
        )
      }

      const promotionIndex = Number(promotion.index)
      if (
        typeof promotion.index !== 'number' ||
        !Number.isSafeInteger(promotionIndex) ||
        promotionIndex < 1
      ) {
        console.error('Promotion has an invalid derivation index')
        return NextResponse.json({ error: 'Invalid promotion index' }, { status: 500 })
      }

      promotionToAttach = { id: promotion.id, index: promotionIndex }
    }

    const { data: existingTokens } = await supabaseService
      .from('tokens')
      .select('slug')

    const slugSet = new Set(
      (existingTokens ?? []).map((t: { slug: string }) => t.slug)
    )

    function generateUniqueSlug(symbol: string, slugSet: Set<string>): string {
      let slug = symbol
      let counter = 2

      while (slugSet.has(slug)) {
        slug = `${symbol}-${counter}`
        counter++
      }

      slugSet.add(slug)
      return slug
    }

    const slug = generateUniqueSlug(symbol, slugSet)

    const tokenData = {
      ...(promotionToAttach ? { index: promotionToAttach.index } : {}),
      name,
      display_name: name,
      slug,
      symbol,
      chain,
      contract_address: contract_address || null,
      category,
      short_description: body.short_description || null,
      full_description: body.full_description || null,
      logo_url: body.logo_url || null,
      website_url: body.website_url || null,
      social_links: body.social_links || {},
      exchange_links: body.exchange_links || [],
      preferred_exchange: body.preferred_exchange || null,
      start_date: body.start_date || null,
      end_date: body.end_date || null,
      source_type: body.source_type || 'user_paid',
      source_url: body.source_url || null,
      confidence: body.confidence || 'medium',
      status: body.status || 'pending_review',
      is_promoted: body.is_promoted || false,
      is_verified: body.is_verified || false,
      main_hashtag: body.main_hashtag || null,
      rating: body.rating || null,
    }

    const { data, error } = await supabaseService.from('tokens').insert(tokenData).select().single()

    if (error) {
      console.error('Failed to create token:', error.message)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    const tokenId = data.id

    if (promotionToAttach) {
      const { data: attachedPromotion, error: attachError } = await supabaseService
        .from('promotions')
        .update({ token_id: tokenId })
        .eq('id', promotionToAttach.id)
        .is('token_id', null)
        .select('id')
        .maybeSingle()

      if (attachError) {
        console.error('Failed to attach promotion:', attachError.message)
        return NextResponse.json({ error: attachError.message }, { status: 500 })
      }

      if (!attachedPromotion) {
        return NextResponse.json(
          { error: 'Promotion not found or already attached' },
          { status: 400 }
        )
      }
    }

    const hashtagIds: string[] = body.hashtags ?? []
    const newHashtagNames: string[] = body.new_hashtags ?? []

    // Create new hashtags if provided
    if (newHashtagNames.length > 0) {
      const newHashtagData = newHashtagNames.map((name: string) => ({
        slug: name.toLowerCase().replace(/\s+/g, '-'),
        name: name,
        is_active: true,
      }))

      const { data: createdHashtags, error: createError } = await supabaseService
        .from('hashtags')
        .insert(newHashtagData)
        .select('id')

      if (createError) {
        console.error('Failed to create hashtags:', createError.message)
      } else if (createdHashtags) {
        hashtagIds.push(...createdHashtags.map((h: { id: string }) => h.id))
      }
    }

    // Associate hashtags with token
    if (hashtagIds.length > 0) {
      const tokenHashtags = hashtagIds.map((hashtagId: string) => ({
        token_id: tokenId,
        hashtag_id: hashtagId,
      }))

      const { error: assocError } = await supabaseService
        .from('token_hashtags')
        .insert(tokenHashtags)

      if (assocError) {
        console.error('Failed to associate hashtags:', assocError.message)
      }
    }

    return NextResponse.json(data, { status: 201 })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    console.error('Tokens POST error:', message)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  const authResult = await requireAdminApi()
  if (authResult instanceof NextResponse) return authResult

  try {
    const body = await request.json()
    const ids: string[] = body.ids

    if (!Array.isArray(ids) || ids.length === 0) {
      return NextResponse.json({ error: 'No token IDs provided' }, { status: 400 })
    }

    const { error } = await supabaseService.from('tokens').delete().in('id', ids)

    if (error) {
      console.error('Failed to delete tokens:', error.message)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ success: true, deleted: ids.length })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    console.error('Tokens DELETE error:', message)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
