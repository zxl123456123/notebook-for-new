import { sql, type PostgresAdapter } from '@payloadcms/db-postgres'
import type { Payload } from 'payload'
import type { User } from '@/payload-types'

const database = (payload: Payload) => (payload.db as unknown as PostgresAdapter).drizzle

export async function rememberRead(payload: Payload, user: User, id: number) {
  await database(payload).transaction(async tx => {
    // Queue this read before any work on the resource. A removal of the same
    // item must wait for it, without invalidating reads of unrelated items.
    await tx.execute(sql`SET LOCAL statement_timeout = '2s'`)
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${user.id}, ${id})`)
    const enabled = await tx.execute(sql`
      SELECT user_id FROM recent_readers
      WHERE user_id = ${user.id} AND changed_at < transaction_timestamp() FOR UPDATE
    `)
    if (!enabled.rows.length) return

    // Signed-in members can read all existing resource kinds, including files.
    await tx.execute(sql`
      INSERT INTO recent_reads (user_id, resource_id, viewed_at)
      SELECT ${user.id}, id, transaction_timestamp() FROM resources WHERE id = ${id}
      ON CONFLICT (user_id, resource_id) DO UPDATE SET viewed_at = excluded.viewed_at
      WHERE recent_reads.viewed_at < excluded.viewed_at
    `)
    await tx.execute(sql`
      DELETE FROM recent_reads WHERE user_id = ${user.id} AND resource_id IN (
        SELECT resource_id FROM recent_reads WHERE user_id = ${user.id}
        ORDER BY viewed_at DESC, resource_id DESC OFFSET 50
      )
    `)
  })
}

export type RecentChange = 'enable' | 'disable' | 'clear' | { remove: number }

export async function changeRecent(payload: Payload, user: User, change: RecentChange) {
  await database(payload).transaction(async tx => {
    if (change === 'enable') {
      await tx.execute(sql`INSERT INTO recent_readers (user_id) VALUES (${user.id}) ON CONFLICT DO NOTHING`)
      return
    }
    if (typeof change === 'object') {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${user.id}, ${change.remove})`)
      await tx.execute(sql`SELECT user_id FROM recent_readers WHERE user_id = ${user.id} FOR UPDATE`)
      await tx.execute(sql`DELETE FROM recent_reads WHERE user_id = ${user.id} AND resource_id = ${change.remove}`)
    } else if (change === 'disable') {
      await tx.execute(sql`DELETE FROM recent_readers WHERE user_id = ${user.id}`)
    } else {
      await tx.execute(sql`UPDATE recent_readers SET changed_at = clock_timestamp() WHERE user_id = ${user.id}`)
      await tx.execute(sql`DELETE FROM recent_reads WHERE user_id = ${user.id}`)
    }
  })
}

export async function recentReads(payload: Payload, user: User) {
  const { rows } = await database(payload).execute(sql`
    SELECT r.resource_id, r.viewed_at FROM recent_readers s
    LEFT JOIN recent_reads r ON r.user_id = s.user_id AND r.viewed_at > now() - interval '720 hours'
    WHERE s.user_id = ${user.id} ORDER BY r.viewed_at DESC, r.resource_id DESC LIMIT 50
  `)
  if (!rows.length) return null
  if (!rows[0].resource_id) return []
  const { docs } = await payload.find({
    collection: 'resources', user, overrideAccess: false, depth: 0, pagination: false,
    where: { id: { in: rows.map(row => Number(row.resource_id)) } },
    select: { title: true, kind: true },
  })
  const readable = new Map(docs.map(doc => [doc.id, doc]))
  return rows.flatMap(row => {
    const doc = readable.get(Number(row.resource_id))
    return doc ? [{ id: doc.id, title: doc.title, kind: doc.kind, at: new Date(String(row.viewed_at)) }] : []
  })
}
