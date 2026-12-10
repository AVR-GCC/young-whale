import type { Metadata } from 'next'
import TokenPage, { generateMetadata as generateTokenMetadata } from '../page'

interface LegacyTokenPageProps {
  params: Promise<{ slug: string; rest: string[] }>
}

export async function generateMetadata({ params }: LegacyTokenPageProps): Promise<Metadata> {
  const { slug, rest } = await params
  return generateTokenMetadata({
    params: Promise.resolve({ slug: [slug, ...rest].join('/') }),
  })
}

export default async function LegacyTokenPage({ params }: LegacyTokenPageProps) {
  const { slug, rest } = await params
  return TokenPage({
    params: Promise.resolve({ slug: [slug, ...rest].join('/') }),
  })
}
