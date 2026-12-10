/** Compare the browser origin to the public address forwarded by the reverse proxy. */
export function sameRequestOrigin(request: Request): string | null {
  const site = request.headers.get('sec-fetch-site')
  if (site && site !== 'same-origin') return null

  const host = request.headers.get('x-forwarded-host')?.split(',')[0].trim() || request.headers.get('host')
  const protocol = request.headers.get('x-forwarded-proto')?.split(',')[0].trim() || new URL(request.url).protocol.slice(0, -1)
  if (!host || !['http', 'https'].includes(protocol)) return null

  const origin = URL.parse(`${protocol}://${host}`)?.origin
  return origin && request.headers.get('origin') === origin ? origin : null
}
