import { sql, type PostgresAdapter } from '@payloadcms/db-postgres'
import type { Payload, PayloadRequest } from 'payload'
import type { User } from '@/payload-types'

export async function recordLogin(req: PayloadRequest) {
  const source = req.payloadAPI
  if (!req.user || (source !== 'local' && source !== 'REST')) return
  const userID = req.user.id
  try {
    const adapter = req.payload.db as unknown as PostgresAdapter
    const id = await req.transactionID
    const transaction = id == null ? undefined : adapter.sessions[id]?.db
    if (!transaction) return
    // Drizzle uses a savepoint here. An insert failure must not poison login,
    // and a later authentication rollback must also roll back this event.
    await transaction.transaction(async tx => {
      await tx.execute(sql`SET LOCAL statement_timeout = '2s'`)
      await tx.execute(sql`INSERT INTO login_events (user_id, source) VALUES (${userID}, ${source})`)
    })
  } catch {
    // Do not log the request, the SQL parameters or the authentication result.
  }
}

export async function loginEvents(payload: Payload, user: User, page: number) {
  const db = (payload.db as unknown as PostgresAdapter).drizzle
  const { rows } = await db.execute(sql`
    SELECT logged_at, source FROM login_events
    WHERE user_id = ${user.id} AND logged_at > now() - interval '720 hours'
    ORDER BY logged_at DESC, id DESC LIMIT 21 OFFSET ${(page - 1) * 20}
  `)
  return {
    more: rows.length > 20,
    events: rows.slice(0, 20).map(row => ({
      at: new Date(String(row.logged_at)),
      source: row.source === 'local' ? '成员登录' : '后台或接口',
    })),
  }
}
