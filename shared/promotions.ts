export const PROMOTION_OPTIONS = {
  tip: {
    type: 'tip',
    message: 'Show appreciation',
    amount: 5,
    duration: 20 / (24 * 60),
    textClassName: 'text-slate-300 hover:text-cyan-300',
    iconClassName: 'text-slate-300 group-hover:text-cyan-300',
  },
  pin: {
    type: 'pin',
    message: '30-Day Homepage Featured',
    amount: 2000,
    duration: 30,
    textClassName: 'text-slate-300 hover:text-cyan-300',
    iconClassName: 'text-slate-300 group-hover:text-cyan-300',
  },
  'pin-highlight': {
    type: 'pin-highlight',
    message: '30-Day Homepage Featured + Highlighted',
    amount: 3000,
    duration: 30,
    textClassName: 'text-[#FFD700] hover:text-[#FFE55C]',
    iconClassName: 'text-[#FFD700]',
  },
} as const

export type PromotionType = keyof typeof PROMOTION_OPTIONS

export function isPromotionType(type: unknown): type is PromotionType {
  return type === 'tip' || type === 'pin' || type === 'pin-highlight'
}
