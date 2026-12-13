import { archiveLoginDestination } from '../archive/search'
import { guideHref, guideSearch } from '../guides/search'
import { isReturnPathInput, libraryListTarget, resourceHref, returnToList } from '../library/return-link'
import { libraryID } from '../library/search'

export type LoginTarget = {
  kind: 'direct' | 'library' | 'guides' | 'archive'
  destination: string
  cancelHref: string
}

function guideDestination(value: string) {
  if (value === '/guides') return value
  if (!value.startsWith('/guides?')) return null
  const params = new URL(value, 'https://site.invalid').searchParams
  const q = params.get('q') ?? ''
  const page = params.get('page') ?? undefined
  if ([...params.keys()].some(key => key !== 'q' && key !== 'page') ||
      params.getAll('q').length > 1 || params.getAll('page').length > 1 ||
      q.length > 120 || q.includes('\0') || (page !== undefined && !/^[1-9]\d{0,5}$/.test(page))) return null

  const search = guideSearch({ q, page })
  return guideHref(search.query, search.page)
}

export function resolveLoginTarget(value: unknown): LoginTarget {
  const direct: LoginTarget = { kind: 'direct', destination: '/library', cancelHref: '/' }
  if (!isReturnPathInput(value)) return direct
  const archive = archiveLoginDestination(value)
  if (archive) return { kind: 'archive', destination: archive, cancelHref: '/' }
  if (value.includes('#')) return direct

  const guides = guideDestination(value)
  if (guides) return { kind: 'guides', destination: guides, cancelHref: guides }

  const listing = libraryListTarget(value)
  if (listing) return { kind: 'library', ...listing }
  if (/^\/library\/new(?:\?kind=(?:note|link|file))?$/.test(value)) {
    return { kind: 'library', destination: value, cancelHref: '/library' }
  }

  const detail = /^\/library\/(\d+)(\/edit|\?from=[^&]*)?$/.exec(value)
  const id = libraryID(detail?.[1])
  if (!detail || !id) return direct
  if (detail[2] === '/edit') {
    return { kind: 'library', destination: `/library/${id}/edit`, cancelHref: '/library' }
  }

  // A bad source must not discard a valid document or send a guest back to a login wall.
  const from = new URL(value, 'https://site.invalid').searchParams.get('from')
  const source = returnToList(from)
  const destination = resourceHref(id, source)
  return {
    kind: 'library',
    destination,
    cancelHref: source.startsWith('/archive') ? '/library' : source,
  }
}

export function loginDestination(value: unknown): string {
  return resolveLoginTarget(value).destination
}

export function loginHref(target: string): string {
  const { kind, destination } = resolveLoginTarget(target)
  return kind === 'direct' ? '/login' : '/login?next=' + encodeURIComponent(destination)
}
