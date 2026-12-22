import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act, cleanup, waitFor } from '@testing-library/react'
import { PromoteTokenModal } from './PromoteTokenModal'

const derivedAddress = '0x1234567890abcdef1234567890abcdef12345678'
const paymentResult = { address: derivedAddress, amount: '10', balance: '0', amountRemaining: 2000 }
const fetchMock = vi.fn()

function mockPaymentResponses(
  addressAmountRemaining: number,
  polledAmountRemaining = addressAmountRemaining,
  promotionType = 'pin',
  email = 'operator@example.com'
) {
  fetchMock.mockImplementation((input: RequestInfo | URL) => {
    const url = String(input)
    if (url === `/api/payment/address?index=7&type=${promotionType}&email=${encodeURIComponent(email)}&url=https%3A%2F%2Ftesttoken.example`) {
      return Promise.resolve(Response.json({
        address: derivedAddress,
        promotionId: '00000000-0000-4000-8000-000000000002',
        amountRemaining: addressAmountRemaining,
        index: 7,
      }))
    }
    if (url === '/api/payment?index=7') {
      return Promise.resolve(Response.json({ ...paymentResult, amountRemaining: polledAmountRemaining }))
    }
    return Promise.reject(new Error(`Unexpected fetch: ${url}`))
  })
}

describe('PromoteTokenModal', () => {
  beforeEach(() => {
    fetchMock.mockReset()
    mockPaymentResponses(2000)
    vi.stubGlobal('fetch', fetchMock)
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })
  it('does not render when closed', () => {
    render(<PromoteTokenModal isOpen={false} onClose={vi.fn()} />)
    expect(screen.queryByRole('dialog', { name: 'Promote token' })).toBeNull()
  })

  it('closes using the close button', () => {
    const onClose = vi.fn()
    render(<PromoteTokenModal isOpen={true} onClose={onClose} />)
    fireEvent.click(screen.getByRole('button', { name: 'Close modal' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('uses the provided project URL throughout the promotion flow', async () => {
    const projectUrl = 'https://testtoken.example'
    render(<PromoteTokenModal isOpen={true} onClose={vi.fn()} projectUrl={projectUrl} tokenIndex={7} />)

    expect(screen.getByPlaceholderText('Project URL [ newtoken.com ]')).toHaveProperty('value', projectUrl)
    fireEvent.change(screen.getByPlaceholderText('Your email [ operator@... ]'), {
      target: { value: 'operator@example.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: '[ NEXT ]' }))
    expect(screen.getByText('[ SELECT PROMOTION ]')).toBeDefined()

    fireEvent.click(screen.getByRole('button', { name: /\$2,000/ }))
    expect(screen.getByText('[ AWAITING TRANSACTION ]')).toBeDefined()
    expect(screen.getByText(projectUrl)).toBeDefined()
    expect(screen.getByText('$2,000')).toBeDefined()
    expect(await screen.findByText(derivedAddress)).toBeDefined()
    expect(screen.queryByText('AMOUNT ALREADY PAID:')).toBeNull()
    expect(fetchMock).toHaveBeenCalledWith('/api/payment/address?index=7&type=pin&email=operator%40example.com&url=https%3A%2F%2Ftesttoken.example')
  })

  it('offers a single upgrade option for an active pin promotion', async () => {
    mockPaymentResponses(1000, 1000, 'pin-highlight', '')
    render(<PromoteTokenModal isOpen={true} onClose={vi.fn()} projectUrl="https://testtoken.example" tokenIndex={7} promotionType="pin" />)

    const upgradeButton = screen.getByRole('button', { name: /Upgrade to Homepage Featured \+ Highlighted/ })
    expect(upgradeButton.textContent).toContain('$1,000')
    expect(screen.queryByPlaceholderText('Your email [ operator@... ]')).toBeNull()
    expect(screen.queryByRole('button', { name: /Show appreciation/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /\$2,000/ })).toBeNull()

    fireEvent.click(upgradeButton)

    expect(await screen.findByText(derivedAddress)).toBeDefined()
    expect(screen.getByText('Upgrade to Homepage Featured + Highlighted')).toBeDefined()
    expect(screen.getByText('$1,000')).toBeDefined()
    expect(fetchMock).toHaveBeenCalledWith('/api/payment/address?index=7&type=pin-highlight&email=&url=https%3A%2F%2Ftesttoken.example')
  })

  it('supports selecting the tip promotion', async () => {
    mockPaymentResponses(5, 5, 'tip')
    render(<PromoteTokenModal isOpen={true} onClose={vi.fn()} projectUrl="https://testtoken.example" tokenIndex={7} />)

    fireEvent.change(screen.getByPlaceholderText('Your email [ operator@... ]'), {
      target: { value: 'operator@example.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: '[ NEXT ]' }))
    fireEvent.click(screen.getByRole('button', { name: /Show appreciation/ }))

    expect(await screen.findByText(derivedAddress)).toBeDefined()
    expect(screen.getByText('Show appreciation')).toBeDefined()
    expect(screen.getByText('$5')).toBeDefined()
    expect(fetchMock).toHaveBeenCalledWith('/api/payment/address?index=7&type=tip&email=operator%40example.com&url=https%3A%2F%2Ftesttoken.example')
  })

  it('shows the amount remaining returned for a reused promotion', async () => {
    mockPaymentResponses(500)
    render(<PromoteTokenModal isOpen={true} onClose={vi.fn()} projectUrl="https://testtoken.example" tokenIndex={7} />)

    fireEvent.change(screen.getByPlaceholderText('Your email [ operator@... ]'), {
      target: { value: 'operator@example.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: '[ NEXT ]' }))
    fireEvent.click(screen.getByRole('button', { name: /\$2,000/ }))

    expect(await screen.findByText('$500')).toBeDefined()
    expect(screen.getByText('AMOUNT ALREADY PAID:')).toBeDefined()
    expect(screen.getByText('$1,500')).toBeDefined()
    expect(screen.getByText('30-Day Homepage Featured')).toBeDefined()
  })

  it('updates the remaining and paid amounts from payment polling', async () => {
    mockPaymentResponses(500, 400)
    render(<PromoteTokenModal isOpen={true} onClose={vi.fn()} projectUrl="https://testtoken.example" tokenIndex={7} />)

    fireEvent.change(screen.getByPlaceholderText('Your email [ operator@... ]'), {
      target: { value: 'operator@example.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: '[ NEXT ]' }))
    fireEvent.click(screen.getByRole('button', { name: /\$2,000/ }))

    expect(await screen.findByText('$400')).toBeDefined()
    expect(screen.getByText('AMOUNT ALREADY PAID:')).toBeDefined()
    expect(screen.getByText('$1,600')).toBeDefined()
  })

  it('shows the success step when the returned promotion is fully paid', async () => {
    mockPaymentResponses(0)
    render(<PromoteTokenModal isOpen={true} onClose={vi.fn()} projectUrl="https://testtoken.example" tokenIndex={7} />)

    fireEvent.change(screen.getByPlaceholderText('Your email [ operator@... ]'), {
      target: { value: 'operator@example.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: '[ NEXT ]' }))
    fireEvent.click(screen.getByRole('button', { name: /\$2,000/ }))

    expect(await screen.findByText('[ TOKEN PROMOTED ]')).toBeDefined()
    expect(screen.getByText('Your token will be promoted by tomorrow.')).toBeDefined()
    expect(screen.getByText('https://testtoken.example')).toBeDefined()
    expect(screen.queryByText('[ AWAITING TRANSACTION ]')).toBeNull()
  })

  it('shows the success step when polling completes the payment', async () => {
    mockPaymentResponses(500, 0)
    render(<PromoteTokenModal isOpen={true} onClose={vi.fn()} projectUrl="https://testtoken.example" tokenIndex={7} />)

    fireEvent.change(screen.getByPlaceholderText('Your email [ operator@... ]'), {
      target: { value: 'operator@example.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: '[ NEXT ]' }))
    fireEvent.click(screen.getByRole('button', { name: /\$2,000/ }))

    expect(await screen.findByText('[ TOKEN PROMOTED ]')).toBeDefined()
    expect(screen.getByText('Your token will be promoted by tomorrow.')).toBeDefined()
    expect(screen.queryByText('AMOUNT REMAINING:')).toBeNull()
  })

  it('uses the index returned by the address route when no token index is available', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input)
      if (url === '/api/payment/address?index=undefined&type=pin&email=operator%40example.com&url=https%3A%2F%2Ftesttoken.example') {
        return Promise.resolve(Response.json({
          address: derivedAddress,
          promotionId: '00000000-0000-4000-8000-000000000002',
          amountRemaining: 2000,
          index: 9,
        }))
      }
      if (url === '/api/payment?index=9') {
        return Promise.resolve(Response.json({ ...paymentResult, amountRemaining: 2000 }))
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`))
    })
    render(<PromoteTokenModal isOpen={true} onClose={vi.fn()} projectUrl="https://testtoken.example" />)

    fireEvent.change(screen.getByPlaceholderText('Your email [ operator@... ]'), {
      target: { value: 'operator@example.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: '[ NEXT ]' }))
    fireEvent.click(screen.getByRole('button', { name: /\$2,000/ }))

    expect(await screen.findByText(derivedAddress)).toBeDefined()
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith('/api/payment?index=9')
    })
    expect(screen.queryByText('Unable to load address')).toBeNull()
  })

  it('polls the payment route at the final step', async () => {
    vi.useFakeTimers()
    render(<PromoteTokenModal isOpen={true} onClose={vi.fn()} projectUrl="https://testtoken.example" tokenIndex={7} />)

    fireEvent.change(screen.getByPlaceholderText('Your email [ operator@... ]'), {
      target: { value: 'operator@example.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: '[ NEXT ]' }))
    fireEvent.click(screen.getByRole('button', { name: /\$2,000/ }))

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })

    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/payment?index=7')).toHaveLength(1)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000)
    })

    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/payment?index=7')).toHaveLength(2)
  })

  it('resets the promotion flow when reopened', () => {
    const { rerender } = render(<PromoteTokenModal isOpen={true} onClose={vi.fn()} projectUrl="https://testtoken.example" tokenIndex={7} />)

    fireEvent.change(screen.getByPlaceholderText('Your email [ operator@... ]'), {
      target: { value: 'operator@example.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: '[ NEXT ]' }))
    expect(screen.getByText('[ SELECT PROMOTION ]')).toBeDefined()

    rerender(<PromoteTokenModal isOpen={false} onClose={vi.fn()} projectUrl="https://testtoken.example" tokenIndex={7} />)
    rerender(<PromoteTokenModal isOpen={true} onClose={vi.fn()} projectUrl="https://testtoken.example" tokenIndex={7} />)

    expect(screen.getByText('[PROMOTE TOKEN]')).toBeDefined()
    expect(screen.getByPlaceholderText('Your email [ operator@... ]')).toHaveProperty('value', '')
  })
})
