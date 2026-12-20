export const PROMOTION_OPTIONS = {
  pin: {
    type: 'pin',
    message: '30-Day Homepage Featured',
    amount: 2000,
    duration: 30,
  },
  'pin-highlight': {
    type: 'pin-highlight',
    message: '30-Day Homepage Featured + Highlighted',
    amount: 3000,
    duration: 30,
  },
} as const

export type PromotionType = keyof typeof PROMOTION_OPTIONS

export function isPromotionType(type: unknown): type is PromotionType {
  return type === 'pin' || type === 'pin-highlight'
}
