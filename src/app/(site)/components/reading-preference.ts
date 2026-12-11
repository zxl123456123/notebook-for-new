export type ReadingTheme = 'light' | 'dark'

export const readingCookie = 'reading-theme'
export const readingMaxAge = 365 * 24 * 60 * 60

export function isReadingTheme(value: unknown): value is ReadingTheme {
  return value === 'light' || value === 'dark'
}
