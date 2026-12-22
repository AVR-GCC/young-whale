import 'server-only'

import { HDNodeWallet } from 'ethers'
import { supabaseService } from '@/lib/supabase/service'
import { PROMOTION_OPTIONS, isPromotionType, type PromotionType } from '@/shared/promotions'

export const dynamic = 'force-dynamic'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export async function GET(request: Request) {
  const searchParams = new URL(request.url).searchParams
  const indexParam = searchParams.get('index')
  const index = Number(indexParam)
  const type = searchParams.get('type')
  const email = searchParams.get('email')?.trim().toLowerCase()
  const websiteUrl = searchParams.get('url')?.trim()

  if (!indexParam || !Number.isSafeInteger(index) || index < 0 || index >= 0x80000000) {
    return Response.json({ error: 'Invalid derivation index' }, { status: 400 })
  }

  if (!isPromotionType(type)) {
    return Response.json({ error: 'Invalid promotion type' }, { status: 400 })
  }

  if ((email && !EMAIL_PATTERN.test(email)) || (!email && type !== 'pin-highlight')) {
    return Response.json({ error: 'Invalid email address' }, { status: 400 })
  }

  if (!websiteUrl) {
    return Response.json({ error: 'Invalid website URL' }, { status: 400 })
  }

  const xpub = process.env.XPUB
  if (!xpub) {
    return Response.json({ error: 'Payment address is not configured' }, { status: 500 })
  }

  try {
    const { data: token, error: tokenError } = await supabaseService
      .from('tokens')
      .select('id')
      .eq('index', index)
      .maybeSingle()

    if (tokenError) {
      console.error('Failed to find token for promotion:', tokenError.message)
      return Response.json({ error: 'Failed to create promotion' }, { status: 500 })
    }

    if (!token) {
      return Response.json({ error: 'Token not found' }, { status: 404 })
    }

    let activePinPromotion: { id: string; amount_paid?: number | string | null; contact_email?: string | null } | null = null
    if (type === 'pin-highlight') {
      const { data, error: activePinPromotionError } = await supabaseService
        .from('promotions')
        .select('id, amount_paid, contact_email')
        .eq('token_id', token.id)
        .eq('type', 'pin')
        .in('payment_status', ['confirmed', 'collected'])
        .eq('is_active', true)
        .maybeSingle()

      if (activePinPromotionError) {
        console.error('Failed to find active pin promotion:', activePinPromotionError.message)
        return Response.json({ error: 'Failed to create promotion' }, { status: 500 })
      }

      activePinPromotion = data
    }

    const activePinEmail = typeof activePinPromotion?.contact_email === 'string'
      ? activePinPromotion.contact_email.trim().toLowerCase()
      : ''
    const contactEmail = email || activePinEmail
    if (!contactEmail || !EMAIL_PATTERN.test(contactEmail)) {
      return Response.json({ error: 'Invalid email address' }, { status: 400 })
    }

    const activePinAmountPaid = Number(activePinPromotion?.amount_paid ?? 0)
    if (!Number.isFinite(activePinAmountPaid) || activePinAmountPaid < 0) {
      console.error('Active pin promotion has an invalid paid amount')
      return Response.json({ error: 'Failed to create promotion' }, { status: 500 })
    }

    const { data: existingPromotion, error: existingPromotionError } = await supabaseService
      .from('promotions')
      .select('id, type, amount_paid, website_url')
      .eq('token_id', token.id)
      .eq('payment_status', 'pending')
      .maybeSingle()

    if (existingPromotionError) {
      console.error('Failed to find pending promotion:', existingPromotionError.message)
      return Response.json({ error: 'Failed to create promotion' }, { status: 500 })
    }

    let promotion = existingPromotion

    if (!promotion) {
      const { data: insertedPromotion, error: insertError } = await supabaseService
        .from('promotions')
        .insert({
          token_id: token.id,
          type,
          amount_paid: activePinAmountPaid,
          currency: 'USDT',
          contact_email: contactEmail,
          website_url: websiteUrl,
          payment_status: 'pending',
        })
        .select('id, type, amount_paid, website_url')
        .single()

      if (insertError?.code === '23505') {
        const { data: concurrentPromotion, error: concurrentPromotionError } = await supabaseService
          .from('promotions')
          .select('id, type, amount_paid, website_url')
          .eq('token_id', token.id)
          .eq('payment_status', 'pending')
          .maybeSingle()

        if (concurrentPromotionError || !concurrentPromotion) {
          console.error('Failed to load concurrent promotion:', concurrentPromotionError?.message)
          return Response.json({ error: 'Failed to create promotion' }, { status: 500 })
        }

        promotion = concurrentPromotion
      } else {
        if (insertError || !insertedPromotion) {
          console.error('Failed to insert promotion:', insertError?.message)
          return Response.json({ error: 'Failed to create promotion' }, { status: 500 })
        }

        promotion = insertedPromotion
      }
    }

    const amountPaid = Number(promotion.amount_paid ?? 0)
    if (!Number.isFinite(amountPaid) || amountPaid < 0) {
      console.error('Pending promotion has an invalid paid amount')
      return Response.json({ error: 'Failed to create promotion' }, { status: 500 })
    }

    const amountRemaining = Math.max(PROMOTION_OPTIONS[type].amount - amountPaid, 0)
    const updates: { type?: PromotionType; payment_status?: 'confirmed'; website_url?: string } = {}

    if (promotion.type !== type) {
      updates.type = type
    }

    if (promotion.website_url !== websiteUrl) {
      updates.website_url = websiteUrl
    }

    if (amountRemaining === 0) {
      updates.payment_status = 'confirmed'
    }

    if (Object.keys(updates).length > 0) {
      const { data: updatedPromotion, error: updateError } = await supabaseService
        .from('promotions')
        .update(updates)
        .eq('id', promotion.id)
        .eq('payment_status', 'pending')
        .select('id')
        .single()

      if (updateError || !updatedPromotion) {
        console.error('Failed to update pending promotion:', updateError?.message)
        return Response.json({ error: 'Failed to create promotion' }, { status: 500 })
      }
    }

    const address = HDNodeWallet.fromExtendedKey(xpub).deriveChild(index).address

    return Response.json({
      address,
      promotionId: promotion.id,
      amountRemaining,
    })
  } catch (error) {
    console.error('Failed to create payment address:', error)
    return Response.json({ error: 'Failed to create payment address' }, { status: 500 })
  }
}
