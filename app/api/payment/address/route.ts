import 'server-only'

import { HDNodeWallet } from 'ethers'
import { supabaseService } from '@/lib/supabase/service'
import { PROMOTION_OPTIONS, isPromotionType, type PromotionType } from '@/shared/promotions'

export const dynamic = 'force-dynamic'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export async function GET(request: Request) {
  const searchParams = new URL(request.url).searchParams
  const indexParam = searchParams.get('index')
  const hasIndex = indexParam !== null && indexParam !== 'undefined'
  const index = hasIndex ? Number(indexParam) : undefined
  const type = searchParams.get('type')
  const email = searchParams.get('email')?.trim().toLowerCase()
  const websiteUrl = searchParams.get('url')?.trim()

  if (
    hasIndex &&
    (!indexParam || index === undefined || !Number.isSafeInteger(index) || index < 0 || index >= 0x80000000)
  ) {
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
    let token: { id: string; index: number } | null = null
    if (index !== undefined) {
      const { data: foundToken, error: tokenError } = await supabaseService
        .from('tokens')
        .select('id')
        .eq('index', index)
        .maybeSingle()

      if (tokenError) {
        console.error('Failed to find token for promotion:', tokenError.message)
        return Response.json({ error: 'Failed to create promotion' }, { status: 500 })
      }

      if (!foundToken) {
        return Response.json({ error: 'Token not found' }, { status: 404 })
      }

      token = { id: foundToken.id, index }
    }

    let activePinPromotion: { id: string; amount_paid?: number | string | null; contact_email?: string | null } | null = null
    if (token && type === 'pin-highlight') {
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

    let promotion: {
      id: string
      type: string
      amount_paid?: number | string | null
      website_url?: string | null
    } | null = null

    if (token) {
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

      promotion = existingPromotion
    }

    let derivationIndex = index

    if (!promotion) {
      const insertData: {
        token_id: string | null
        index?: number
        type: PromotionType
        amount_paid: number
        currency: string
        contact_email: string
        website_url: string
        payment_status: 'pending'
      } = token
        ? {
            token_id: token.id,
            index: token.index,
            type,
            amount_paid: activePinAmountPaid,
            currency: 'USDT',
            contact_email: contactEmail,
            website_url: websiteUrl,
            payment_status: 'pending',
          }
        : {
            token_id: null,
            type,
            amount_paid: 0,
            currency: 'USDT',
            contact_email: contactEmail,
            website_url: websiteUrl,
            payment_status: 'pending',
          }

      const { data: insertedPromotion, error: insertError } = await supabaseService
        .from('promotions')
        .insert(insertData)
        .select('id, type, amount_paid, website_url, index')
        .single()

      if (insertError?.code === '23505' && token) {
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

        if (derivationIndex === undefined) {
          const insertedIndex = Number(insertedPromotion.index)
          if (
            typeof insertedPromotion.index !== 'number' ||
            !Number.isSafeInteger(insertedIndex) ||
            insertedIndex < 0 ||
            insertedIndex >= 0x80000000
          ) {
            console.error('Inserted promotion has an invalid derivation index')
            return Response.json({ error: 'Failed to create promotion' }, { status: 500 })
          }

          derivationIndex = insertedIndex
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

    if (derivationIndex === undefined) {
      console.error('Promotion is missing a derivation index')
      return Response.json({ error: 'Failed to create promotion' }, { status: 500 })
    }

    const address = HDNodeWallet.fromExtendedKey(xpub).deriveChild(derivationIndex).address
    const resJson = {
      address,
      promotionId: promotion.id,
      amountRemaining,
      index: derivationIndex,
    }

    return Response.json(resJson)
  } catch (error) {
    console.error('Failed to create payment address:', error)
    return Response.json({ error: 'Failed to create payment address' }, { status: 500 })
  }
}
