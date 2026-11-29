export function resourceHref(id: number, source: string) {
  return '/library/' + id + (source === '/library' ? '' : '?from=' + encodeURIComponent(source))
}

export function returnToList(value: unknown) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.length > 2000) return '/library'
  const url = URL.parse(value, 'https://site.invalid')
  if (url?.origin !== 'https://site.invalid' || !['/library', '/archive'].includes(url.pathname)) return '/library'
  return url.pathname + url.search + url.hash
}
