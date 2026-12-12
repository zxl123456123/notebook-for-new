import { archiveLoginDestination } from '../archive/search'
import { guideHref, guideSearch } from '../guides/search'
import { librarySearchURL } from '../library/search'

export function loginDestination(value: unknown) {
  if (typeof value !== 'string') return '/guides'
  const archive = archiveLoginDestination(value)
  if (archive) return archive
  if (/^\/library(?:\/new(?:\?kind=(?:note|link|file))?|\/[1-9]\d*(?:\/edit)?)?$/.test(value)) return value
  const library = librarySearchURL(value)
  if (library) return library.pathname + library.search
  if (value.length <= 2000 && value.startsWith('/guides?')) {
    const url = URL.parse(value, 'https://site.invalid')
    if (url?.pathname === '/guides' && !url.hash) {
      const { searchParams } = url
      const q = searchParams.get('q') ?? ''
      const page = searchParams.get('page') ?? undefined
      if ([...searchParams.keys()].every(key => key === 'q' || key === 'page') &&
          searchParams.getAll('q').length <= 1 && searchParams.getAll('page').length <= 1 &&
          q.length <= 120 && !q.includes('\0') && (page === undefined || /^[1-9]\d{0,5}$/.test(page))) {
        const search = guideSearch({ q, page })
        return guideHref(search.query, search.page)
      }
    }
  }
  return '/guides'
}
