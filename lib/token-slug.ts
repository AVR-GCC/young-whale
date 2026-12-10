export function decodeTokenSlug(slug: string): string {
  try {
    return decodeURIComponent(slug)
  } catch {
    return slug
  }
}

export function normalizeTokenSlug(slug: string): string {
  return slug.trim().toLowerCase()
}

export function getTokenSlugSearchPattern(slug: string): string {
  const value = decodeTokenSlug(slug).trim()
  const escaped = value.replace(/[\\%_]/g, '\\$&')
  return `%${escaped}%`
}

export function getTokenPath(slug: string): string {
  const path = slug.split('/').map(encodeURIComponent).join('/')
  return `/token/${path}`
}
