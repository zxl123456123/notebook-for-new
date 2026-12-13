import { archiveLoginDestination } from '../archive/search'
import { librarySearchURL } from './search'

export function resourceHref(id: number, source: string) {
  return '/library/' + id + (source === '/library' ? '' : '?from=' + encodeURIComponent(source))
}

export function isReturnPathInput(value: unknown): value is string {
  // URL parsing can silently strip control characters and change a document ID.
  return typeof value === 'string' && value.length <= 2000 && value.startsWith('/') &&
    !/[\u0000-\u001f]| $/.test(value)
}

export function libraryListTarget(value: string) {
  if (value.includes('#')) return null
  const url = librarySearchURL(value)
  if (!url) return null

  // Keep legacy topic codes without fetching the topic catalogue.
  const params = url.searchParams
  const destination = params.size ? '/library?' + params : '/library'
  params.delete('resource')
  params.delete('mode')
  return { destination, cancelHref: '/library' + url.search }
}

export function returnToList(value: unknown) {
  if (!isReturnPathInput(value)) return '/library'
  return archiveLoginDestination(value) ?? libraryListTarget(value)?.cancelHref ?? '/library'
}
