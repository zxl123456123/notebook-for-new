import { librarySearchURL } from '../library/search'

export function loginDestination(value: unknown) {
  if (typeof value !== 'string') return '/guides'
  if (/^\/archive(?:\?view=(?:albums|meetings)(?:&page=[1-9]\d{0,4})?)?$/.test(value)) return value
  if (/^\/library(?:\/new(?:\?kind=(?:note|link|file))?|\/[1-9]\d*(?:\/edit)?)?$/.test(value)) return value
  const library = librarySearchURL(value)
  if (library) return library.pathname + library.search
  return '/guides'
}
