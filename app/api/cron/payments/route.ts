import { NextResponse } from 'next/server'
import { Contract, formatUnits, HDNodeWallet, JsonRpcProvider } from 'ethers'
import { supabaseService } from '@/lib/supabase/service'
import { verifyCronRequest } from '@/lib/cron/verify'
import { isPromotionType, PROMOTION_OPTIONS } from '@/shared/promotions'

export const dynamic = 'force-dynamic'

const USDT_DECIMALS = 6

type JoinedToken = {
  index: number | null
  website_url?: string | null
}

type PendingPromotion = {
  id: string
  token_id: string | null
  index: number | null
  type: string
  amount_paid: number | string | null
  website_url?: string | null
  tokens: JoinedToken | JoinedToken[] | null
}

type ExpiredPromotion = {
  id: string
  token_id: string | null
}

type AssetTransfersResponse = {
  transfers?: Array<{ hash?: string | null }>
}

function getRpcUrl() {
  if (process.env.RPC_URL) return process.env.RPC_URL
  return `${process.env.ALCHEMY_ENDPOINT}/${process.env.ALCHEMY_API_KEY}`
}

async function getLastTransactionHash(
  provider: JsonRpcProvider,
  address: string,
  usdtAddress: string,
) {
  const result = await provider.send('alchemy_getAssetTransfers', {
    fromBlock: '0x0',
    toBlock: 'latest',
    toAddress: address,
    contractAddresses: [usdtAddress],
    category: ['erc20'],
    order: 'desc',
    maxCount: '0x1',
    excludeZeroValue: true,
    withMetadata: false,
  }) as AssetTransfersResponse | null

  const hash = result?.transfers?.[0]?.hash
  return typeof hash === 'string' && hash.length > 0 ? hash : null
}

export async function GET(request: Request) {
  const isDev = process.env.NODE_ENV === 'development';
  if (!isDev) {
    if (!verifyCronRequest(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
  }

  const xpub = process.env.XPUB
  const usdtAddress = process.env.USDT_ADDRESS
  if (!xpub || !usdtAddress) {
    return NextResponse.json({ error: 'Payment configuration is missing' }, { status: 500 })
  }

  try {
    const { data, error } = await supabaseService
      .from('promotions')
      .select('id, token_id, index, type, amount_paid, website_url, tokens(index, website_url)')
      .eq('payment_status', 'pending')

    if (error) {
      console.error('Failed to fetch pending promotions:', error.message)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    const promotions = (data ?? []) as PendingPromotion[]
    const root = HDNodeWallet.fromExtendedKey(xpub)
    const provider = new JsonRpcProvider(getRpcUrl())
    const usdt = new Contract(
      usdtAddress,
      ['function balanceOf(address) view returns (uint256)'],
      provider,
    )

    let confirmed = 0
    let failed = 0

    for (const promotion of promotions) {
      try {
        if (!isPromotionType(promotion.type)) {
          console.error(`Pending promotion ${promotion.id} has an invalid type`)
          failed++
          continue
        }

        const token = Array.isArray(promotion.tokens) ? promotion.tokens[0] : promotion.tokens
        const index = promotion.index ?? token?.index
        if (typeof index !== 'number' || !Number.isSafeInteger(index) || index < 0 || index >= 0x80000000) {
          console.error(`Pending promotion ${promotion.id} has an invalid derivation index`)
          failed++
          continue
        }

        const amountPaid = Number(promotion.amount_paid ?? 0)
        if (!Number.isFinite(amountPaid) || amountPaid < 0) {
          console.error(`Pending promotion ${promotion.id} has an invalid paid amount`)
          failed++
          continue
        }

        const address = root.deriveChild(index).address
        const blockTag = isDev ? 'latest' : 'finalized'
        const balance: bigint = await usdt.balanceOf(address, { blockTag })
        const balanceAmount = Number(formatUnits(balance, USDT_DECIMALS))
        if (!Number.isFinite(balanceAmount) || balanceAmount < 0) {
          console.error(`Payment address for promotion ${promotion.id} has an invalid balance`)
          failed++
          continue
        }

        const amountRemaining = Math.max(PROMOTION_OPTIONS[promotion.type].amount - amountPaid, 0)
        if (balanceAmount < amountRemaining) {
          continue
        }

        const lastTransactionHash = await getLastTransactionHash(provider, address, usdtAddress)
        const now = new Date()
        const expiresAt = new Date(
          now.getTime() + PROMOTION_OPTIONS[promotion.type].duration * 24 * 60 * 60 * 1000,
        )

        const { data: updatedPromotion, error: updateError } = await supabaseService
          .from('promotions')
          .update({
            payment_status: 'confirmed',
            is_active: true,
            ...(lastTransactionHash ? { invoice_id: lastTransactionHash } : {}),
            starts_at: now.toISOString(),
            expires_at: expiresAt.toISOString(),
          })
          .eq('id', promotion.id)
          .eq('payment_status', 'pending')
          .select('id')
          .maybeSingle()

        if (updateError) {
          console.error(`Failed to confirm promotion ${promotion.id}:`, updateError.message)
          failed++
          continue
        }

        if (updatedPromotion) {
          if (promotion.token_id) {
            const { error: deactivatePromotionsError } = await supabaseService
              .from('promotions')
              .update({ is_active: false })
              .eq('token_id', promotion.token_id)
              .eq('is_active', true)
              .neq('id', promotion.id)

            if (deactivatePromotionsError) {
              console.error(`Failed to deactivate other promotions for token ${promotion.token_id}:`, deactivatePromotionsError.message)
              failed++
              continue
            }

            const tokenUpdate: { is_promoted: boolean; website_url?: string } = { is_promoted: true }
            if (promotion.website_url && !token?.website_url) {
              tokenUpdate.website_url = promotion.website_url
            }

            const { error: tokenUpdateError } = await supabaseService
              .from('tokens')
              .update(tokenUpdate)
              .eq('id', promotion.token_id)

            console.log('tokenUpdateError', tokenUpdateError);
            if (tokenUpdateError) {
              console.error(`Failed to mark token ${promotion.token_id} as promoted:`, tokenUpdateError.message)
              failed++
              continue
            }
          }

          confirmed++
        }
      } catch (promotionError) {
        console.error(`Failed to process promotion ${promotion.id}:`, promotionError)
        failed++
      }
    }

    let expired = 0
    const nowIso = new Date().toISOString()
    const { data: expiredData, error: expiredError } = await supabaseService
      .from('promotions')
      .select('id, token_id')
      .eq('is_active', true)
      .lte('expires_at', nowIso)

    if (expiredError) {
      console.error('Failed to fetch expired promotions:', expiredError.message)
      return NextResponse.json({ error: expiredError.message }, { status: 500 })
    }

    const expiredPromotions = (expiredData ?? []) as ExpiredPromotion[]

    for (const promotion of expiredPromotions) {
      try {
        const { error: expireError } = await supabaseService
          .from('promotions')
          .update({ is_active: false })
          .eq('id', promotion.id)
          .eq('is_active', true)

        if (expireError) {
          console.error(`Failed to deactivate expired promotion ${promotion.id}:`, expireError.message)
          failed++
          continue
        }

        if (promotion.token_id) {
          const { data: activePromotion, error: activePromotionError } = await supabaseService
            .from('promotions')
            .select('id')
            .eq('token_id', promotion.token_id)
            .eq('is_active', true)
            .maybeSingle()

          if (activePromotionError) {
            console.error(`Failed to check active promotions for token ${promotion.token_id}:`, activePromotionError.message)
            failed++
            continue
          }

          if (!activePromotion) {
            const { error: tokenUpdateError } = await supabaseService
              .from('tokens')
              .update({ is_promoted: false })
              .eq('id', promotion.token_id)

            if (tokenUpdateError) {
              console.error(`Failed to unpromote token ${promotion.token_id}:`, tokenUpdateError.message)
              failed++
              continue
            }
          }
        }

        expired++
      } catch (expirePromotionError) {
        console.error(`Failed to process expired promotion ${promotion.id}:`, expirePromotionError)
        failed++
      }
    }

    return NextResponse.json({
      checked: promotions.length,
      confirmed,
      expired,
      failed,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    console.error('Cron payments error:', message)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
