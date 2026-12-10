import { isReadingTheme, readingCookie, readingMaxAge } from '../(site)/components/reading-preference'
import { sameRequestOrigin } from '../request-origin'

export async function POST(request: Request) {
  const origin = sameRequestOrigin(request)
  if (!origin) return new Response(null, { status: 403 })

  const data = await request.formData().catch(() => null)
  const theme = data?.get('theme')
  if (!isReadingTheme(theme)) return new Response(null, { status: 400 })

  const from = URL.parse(request.headers.get('referer') ?? '')
  const location = from?.origin === origin && !from.pathname.startsWith('//') ? from.pathname + from.search : '/'
  const secure = origin.startsWith('https://') ? '; Secure' : ''
  return new Response(null, {
    status: 303,
    headers: {
      Location: location,
      'Set-Cookie': `${readingCookie}=${theme}; Path=/; Max-Age=${readingMaxAge}; SameSite=Lax${secure}`,
      'Cache-Control': 'no-store',
    },
  })
}
