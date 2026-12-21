import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import Admin from './page'

const mockFetch = vi.fn()
global.fetch = mockFetch

vi.mock('@/lib/admin-auth', () => ({
  requireAdmin: vi.fn(() => Promise.resolve({ id: 'admin-1', email: 'admin@test.com', role: 'admin' })),
}))

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    auth: {
      signOut: vi.fn(() => Promise.resolve({ error: null })),
    },
  },
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
  usePathname: () => '/admin',
  useSearchParams: () => new URLSearchParams(),
}))

// Mock components that fetch data on mount to prevent unhandled fetch requests in tests
vi.mock('./components/TokensSection', () => ({
  default: () => null,
}))

vi.mock('./components/MessagesSection', () => ({
  default: () => null,
}))

vi.mock('./components/PromotionsSection', () => ({
  default: () => null,
}))

describe('Admin page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockFetch.mockReset()
    vi.useFakeTimers({ shouldAdvanceTime: true })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('renders title and buttons', async () => {
    const Page = await Admin()
    render(Page)

    expect(screen.getByText('Young Whale admin')).toBeDefined()
    expect(screen.getByRole('button', { name: 'Run New Process' })).toBeDefined()
  })

  it('calls process API and shows success', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ runId: 'test-run', status: 'running' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ status: 'completed', processed: 5, failed: 1 }),
      })

    const Page = await Admin()
    render(Page)
    const button = screen.getByRole('button', { name: 'Run New Process' })
    fireEvent.click(button)

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/api/cron/process?mode=new')
    })

    vi.advanceTimersByTime(2500)

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/api/cron/process/status?runId=test-run')
    })

    await waitFor(() => {
      expect(screen.getByText('Completed! Processed: 5, Failed: 1')).toBeDefined()
    })
  })

  it('shows error when process API fails', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      json: async () => ({ error: 'Database error' }),
    })

    const Page = await Admin()
    render(Page)
    const button = screen.getByRole('button', { name: 'Run New Process' })
    fireEvent.click(button)

    await waitFor(() => {
      expect(screen.getByText('Error: Database error')).toBeDefined()
    })
  })

  it('shows loading state while process is running', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ runId: 'test-run', status: 'running' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ status: 'running', processed: 0, failed: 0 }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ status: 'completed', processed: 3, failed: 0 }),
      })

    const Page = await Admin()
    render(Page)
    const button = screen.getByRole('button', { name: 'Run New Process' })
    fireEvent.click(button)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Running Process...' }).hasAttribute('disabled')).toBe(true)
    })

    vi.advanceTimersByTime(2500)

    await waitFor(() => {
      expect(screen.getByText('Processing...')).toBeDefined()
    })

    vi.advanceTimersByTime(2500)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Run New Process' }).hasAttribute('disabled')).toBe(false)
    })
  })

  it('renders ingest button', async () => {
    const Page = await Admin()
    render(Page)

    expect(screen.getByRole('button', { name: 'Run Ingest' })).toBeDefined()
  })

  it('calls ingest API and shows success', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ imported: 42 }),
    })

    const Page = await Admin()
    render(Page)
    const button = screen.getByRole('button', { name: 'Run Ingest' })
    fireEvent.click(button)

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/api/cron/ingest')
    })

    await waitFor(() => {
      expect(screen.getByText('Ingested 42 tokens')).toBeDefined()
    })
  })

  it('shows error when ingest API fails', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      json: async () => ({ error: 'Ingest failed' }),
    })

    const Page = await Admin()
    render(Page)
    const button = screen.getByRole('button', { name: 'Run Ingest' })
    fireEvent.click(button)

    await waitFor(() => {
      expect(screen.getByText('Error: Ingest failed')).toBeDefined()
    })
  })

  it('shows loading state while ingest is running', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ imported: 10 }),
    })

    const Page = await Admin()
    render(Page)
    const button = screen.getByRole('button', { name: 'Run Ingest' })
    fireEvent.click(button)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Running Ingest...' }).hasAttribute('disabled')).toBe(true)
    })

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Run Ingest' }).hasAttribute('disabled')).toBe(false)
    })
  })
})
