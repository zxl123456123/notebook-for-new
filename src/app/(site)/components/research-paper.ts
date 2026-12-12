import type { ShowcaseWork } from './research-catalog'

export function filterPapers(papers: ShowcaseWork[], query: string): ShowcaseWork[] {
  const text = query.trim().toLowerCase()
  if (!text) return papers

  const terms = text.split(/\s+/)
  return papers.filter(({ title, shortTitle, summary }) => {
    const fields = [title, shortTitle, summary].map(field => field.toLowerCase())
    return terms.every(term => fields.some(field => field.includes(term)))
  })
}

export function paperDoi(url?: string): string | undefined {
  if (!url) return
  try {
    const address = new URL(url)
    if (!['http:', 'https:'].includes(address.protocol) || address.username || address.password ||
      !['doi.org', 'dx.doi.org'].includes(address.hostname)) return

    // Query and fragment delimiters may themselves be encoded in the DOI suffix.
    const doi = decodeURIComponent(address.pathname.slice(1))
    if (/^10\.\d+\/.+$/u.test(doi) && !/[\s\x00-\x1f\x7f-\x9f]/u.test(doi)) return doi
  } catch {
    // Malformed URLs and escapes are not usable identifiers.
    return
  }
}
