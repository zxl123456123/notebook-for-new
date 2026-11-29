export type GuideSearch = { q?: string | string[]; page?: string | string[] }

export function guideSearch({ q, page }: GuideSearch) {
  return {
    query: typeof q === 'string' ? q.replaceAll('\0', '').trim().slice(0, 120) : '',
    page: typeof page === 'string' && /^[1-9]\d{0,5}$/.test(page) ? Number(page) : 1,
  }
}

export function guideHref(query: string, page: number, id?: number) {
  const params = new URLSearchParams()
  if (query) params.set('q', query)
  if (page > 1) params.set('page', String(page))
  const path = id === undefined ? '/guides' : '/guides/' + id
  return params.size ? path + '?' + params.toString() : path
}
