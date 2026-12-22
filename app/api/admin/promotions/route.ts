import { NextResponse } from 'next/server'
import { supabaseService } from '@/lib/supabase/service'
import { requireAdminApi } from '@/lib/admin-auth'
import { PROMOTION_OPTIONS, isPromotionType, type PromotionType } from '@/shared/promotions'

export async function GET(request?: Request) {
  const authResult = await requireAdminApi()
  if (authResult instanceof NextResponse) return authResult

  try {
    const unlinked = request
      ? new URL(request.url).searchParams.get('unlinked') === 'true'
      : false

    if (unlinked) {
      const { data, error } = await supabaseService
        .from('promotions')
        .select('id, type, index, contact_email, payment_status, amount_paid, currency, created_at, website_url')
        .in('payment_status', ['confirmed', 'collected'])
        .eq('is_active', true)
        .is('token_id', null)
        .order('created_at', { ascending: false })

      if (error) {
        console.error('Failed to fetch unlinked promotions:', error.message)
        return NextResponse.json({ error: error.message }, { status: 500 })
      }

      const promotions = data ?? []
      return NextResponse.json({ promotions, total: promotions.length })
    }

    const { data, error } = await supabaseService
      .from('promotions')
      .select('id, type, contact_email, payment_status, amount_paid, currency, created_at, website_url, index, tokens(name, symbol)')
      .eq('payment_status', 'confirmed')
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Failed to fetch confirmed promotions:', error.message)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    const promotions = data ?? []
    const totals = Object.fromEntries(
      Object.keys(PROMOTION_OPTIONS).map((type) => [type, 0])
    ) as Record<PromotionType, number>

    for (const promotion of promotions) {
      if (isPromotionType(promotion.type)) {
        totals[promotion.type] += 1
      }
    }

    return NextResponse.json({
      promotions,
      total: promotions.length,
      totals,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    console.error('Confirmed promotions GET error:', message)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
