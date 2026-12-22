'use client'

import { useState, useEffect } from 'react'
import { PROMOTION_OPTIONS, type PromotionType } from '@/shared/promotions'

interface PromotionToken {
  name: string | null
  symbol: string | null
  website_url: string | null
  index: number | null
}

interface ConfirmedPromotion {
  id: string
  type: string
  contact_email: string | null
  payment_status: string
  amount_paid: number | null
  currency: string
  created_at: string
  tokens: PromotionToken | PromotionToken[] | null
  website_url: string
  index: number
}

function getToken(promotion: ConfirmedPromotion): PromotionToken | null {
  if (Array.isArray(promotion.tokens)) {
    return promotion.tokens[0] ?? null
  }
  return promotion.tokens
}

export default function PromotionsSection() {
  const [isLoading, setIsLoading] = useState(false)
  const [promotions, setPromotions] = useState<ConfirmedPromotion[]>([])
  const [error, setError] = useState<string>('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [copiedIndexes, setCopiedIndexes] = useState(false)

  useEffect(() => {
    let cancelled = false

    async function load() {
      setIsLoading(true)
      setError('')
      try {
        const res = await fetch('/api/admin/promotions')
        const data = await res.json()

        if (cancelled) return

        if (res.ok) {
          setPromotions(data.promotions ?? [])
        } else {
          setError(data.error || 'Failed to fetch confirmed promotions')
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to fetch confirmed promotions')
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false)
        }
      }
    }

    load()

    return () => {
      cancelled = true
    }
  }, [refreshKey])

  const totals = Object.fromEntries(
    Object.keys(PROMOTION_OPTIONS).map((type) => [type, 0])
  ) as Record<PromotionType, number>

  for (const promotion of promotions) {
    if (promotion.type in totals) {
      totals[promotion.type as PromotionType] += 1
    }
  }

  const copyIndexes = async () => {
    const entries = promotions
      .map((promotion) => {
        const index = promotion?.index
        if (index === null || index === undefined) return null
        return {
          index,
          promotionType: promotion.type,
          promotionId: promotion.id,
        }
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null)

    try {
      await navigator.clipboard.writeText(JSON.stringify(entries))
      setCopiedIndexes(true)
      setTimeout(() => setCopiedIndexes(false), 2000)
    } catch {
      setError('Failed to copy token indexes')
    }
  }

  return (
    <div className="border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden">
      <div className="px-6 py-4 bg-zinc-100 dark:bg-zinc-900 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-semibold text-black dark:text-zinc-50">
            Confirmed Promotions
          </h2>
          <span className="px-2 py-0.5 bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200 rounded text-xs font-medium">
            {promotions.length}
          </span>
        </div>
        <button
          onClick={() => setRefreshKey((k) => k + 1)}
          disabled={isLoading}
          className="px-3 py-1.5 bg-blue-600 text-white rounded text-sm hover:bg-blue-700 transition-colors disabled:opacity-50"
        >
          {isLoading ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      <div className="bg-white dark:bg-black">
        {error && (
          <div className="px-6 py-3 bg-red-50 dark:bg-red-900/20 border-b border-red-200 dark:border-red-800">
            <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
          </div>
        )}

        <div className="px-6 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4">
          <div className="flex flex-wrap gap-4 text-sm">
            <div className="flex items-center gap-1.5">
              <span className="text-zinc-500 dark:text-zinc-400">Total:</span>
              <span className="font-semibold text-black dark:text-zinc-50">{promotions.length}</span>
            </div>
            {(Object.entries(PROMOTION_OPTIONS) as [PromotionType, (typeof PROMOTION_OPTIONS)[PromotionType]][]).map(
              ([type, option]) => (
                <div key={type} className="flex items-center gap-1.5">
                  <span className="text-zinc-500 dark:text-zinc-400">{type}:</span>
                  <span className="text-xs text-zinc-400 dark:text-zinc-500">{option.message}</span>
                  <span className="font-semibold text-black dark:text-zinc-50">{totals[type]}</span>
                </div>
              )
            )}
          </div>
          <button
            onClick={copyIndexes}
            disabled={promotions.length === 0}
            title="Copy token indexes"
            className="px-3 py-1.5 bg-zinc-200 text-zinc-700 rounded text-xs hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700 transition-colors disabled:opacity-50 shrink-0"
          >
            {copiedIndexes ? 'Copied!' : 'Copy Indexes'}
          </button>
        </div>

        {isLoading && promotions.length === 0 ? (
          <div className="px-6 py-8">
            <div className="space-y-3">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="h-12 bg-zinc-200 dark:bg-zinc-800 rounded animate-pulse" />
              ))}
            </div>
          </div>
        ) : promotions.length === 0 ? (
          <div className="px-6 py-12 text-center text-zinc-500 dark:text-zinc-400">
            No confirmed promotions found
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800 text-left text-xs uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                  <th className="px-6 py-3 font-medium">Token</th>
                  <th className="px-6 py-3 font-medium">Symbol</th>
                  <th className="px-6 py-3 font-medium">Website</th>
                  <th className="px-6 py-3 font-medium">Contact Email</th>
                  <th className="px-6 py-3 font-medium">Type</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {promotions.map((promotion) => {
                      console.log('promotion', promotion);
                  const token = getToken(promotion)
                  const option = promotion.type in PROMOTION_OPTIONS
                    ? PROMOTION_OPTIONS[promotion.type as PromotionType]
                    : null

                  return (
                    <tr key={promotion.id}>
                      <td className="px-6 py-3 text-black dark:text-zinc-50">
                        {token?.name || 'Not entered'}
                      </td>
                      <td className="px-6 py-3 text-zinc-600 dark:text-zinc-400">
                        {token?.symbol || '-'}
                      </td>
                      <td className="px-6 py-3">
                        {promotion?.website_url ? (
                          <a
                            href={promotion.website_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-600 dark:text-blue-400 hover:underline"
                          >
                            {promotion.website_url}
                          </a>
                        ) : (
                          <span className="text-zinc-400 dark:text-zinc-500">-</span>
                        )}
                      </td>
                      <td className="px-6 py-3">
                        {promotion.contact_email ? (
                          <a
                            href={`mailto:${promotion.contact_email}`}
                            className="text-blue-600 dark:text-blue-400 hover:underline"
                          >
                            {promotion.contact_email}
                          </a>
                        ) : (
                          <span className="text-zinc-400 dark:text-zinc-500">-</span>
                        )}
                      </td>
                      <td className="px-6 py-3">
                        <div className="flex flex-col">
                          <span className="text-black dark:text-zinc-50">{promotion.type}</span>
                          {option && (
                            <span className="text-xs text-zinc-500 dark:text-zinc-400">
                              {option.message}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
