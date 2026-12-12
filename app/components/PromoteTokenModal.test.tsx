import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { PromoteTokenModal } from './PromoteTokenModal'

describe('PromoteTokenModal', () => {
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

  it('uses the provided project URL throughout the promotion flow', () => {
    const projectUrl = 'https://testtoken.example'
    render(<PromoteTokenModal isOpen={true} onClose={vi.fn()} projectUrl={projectUrl} />)

    expect(screen.queryByPlaceholderText('Project URL [ newtoken.com ]')).toBeNull()
    fireEvent.change(screen.getByPlaceholderText('Your email [ operator@... ]'), {
      target: { value: 'operator@example.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: '[ NEXT ]' }))
    expect(screen.getByText('[ SELECT PROMOTION ]')).toBeDefined()

    fireEvent.click(screen.getByRole('button', { name: /\$2,000/ }))
    expect(screen.getByText('[ AWAITING TRANSACTION ]')).toBeDefined()
    expect(screen.getByText(projectUrl)).toBeDefined()
    expect(screen.getByText('$2,000')).toBeDefined()
  })

  it('resets the promotion flow when reopened', () => {
    const { rerender } = render(<PromoteTokenModal isOpen={true} onClose={vi.fn()} projectUrl="https://testtoken.example" />)

    fireEvent.change(screen.getByPlaceholderText('Your email [ operator@... ]'), {
      target: { value: 'operator@example.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: '[ NEXT ]' }))
    expect(screen.getByText('[ SELECT PROMOTION ]')).toBeDefined()

    rerender(<PromoteTokenModal isOpen={false} onClose={vi.fn()} projectUrl="https://testtoken.example" />)
    rerender(<PromoteTokenModal isOpen={true} onClose={vi.fn()} projectUrl="https://testtoken.example" />)

    expect(screen.getByText('[PROMOTE TOKEN]')).toBeDefined()
    expect(screen.getByPlaceholderText('Your email [ operator@... ]')).toHaveProperty('value', '')
  })
})
