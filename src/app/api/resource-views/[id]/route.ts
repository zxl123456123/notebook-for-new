import { rememberRead } from '@/activity/recent'
import { getSiteSession } from '@/app/(site)/session'
import { libraryID } from '@/app/(site)/library/search'
import { sameRequestOrigin } from '@/app/request-origin'
import { sql, type PostgresAdapter } from '@payloadcms/db-postgres'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!sameRequestOrigin(request)) return new Response(null, { status: 403 })

  const id = libraryID((await params).id)
  if (!id) return new Response(null, { status: 404 })
  const { payload, user } = await getSiteSession()
  const adapter = payload.db as unknown as PostgresAdapter
  const personal = user && request.headers.get('X-Notebook-Reader') === String(user.id)
    && request.headers.get('X-Notebook-Auto-Open') !== '1'
    ? rememberRead(payload, user, id) : undefined

  // Apply the resource read policy in the update, including concurrent visibility changes.
  const count = adapter.drizzle.execute(sql`
    UPDATE resources SET view_count = view_count + 1
    WHERE id = ${id} AND (${Boolean(user)} OR visibility = 'public')
    RETURNING view_count
  `)
  // Neither transaction depends on the other succeeding.
  const [result] = await Promise.allSettled([count, personal])
  if (result.status === 'rejected') return new Response(null, { status: 503 })
  const row = result.value.rows[0]
  if (!row) return new Response(null, { status: 404 })
  return Response.json({ viewCount: Number(row.view_count) }, { headers: { 'Cache-Control': 'no-store' } })
}
