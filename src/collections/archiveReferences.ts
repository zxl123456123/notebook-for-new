import { sql, type PostgresAdapter } from '@payloadcms/db-postgres'
import { APIError, type PayloadRequest } from 'payload'

export async function requestTransaction(req: PayloadRequest) {
  const adapter = req.payload.db as unknown as PostgresAdapter
  const id = await req.transactionID
  const db = id == null ? undefined : adapter.sessions[id]?.db
  if (!db) throw new Error('Archive and resource changes require a database transaction.')
  return { adapter, db }
}

export function recordID(value: unknown) {
  if ((typeof value !== 'string' && typeof value !== 'number') || !/^\d+$/.test(String(value))
    || Number(value) < 1 || Number(value) > 2147483647) {
    throw new APIError('无效的条目编号。', 400, null, true)
  }
  return Number(value)
}

// Lock in ID order across archives, visibility changes, and deletions.
export async function lockResources(req: PayloadRequest, ids: number[]) {
  const { adapter, db } = await requestTransaction(req)
  const result = await adapter.execute({
    db,
    sql: sql`SELECT id, kind, visibility, mime_type FROM resources
      WHERE id IN (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})
      ORDER BY id FOR UPDATE`,
  })
  return result.rows as { id: number; kind: string; visibility: string; mime_type: string | null }[]
}

// The caller holds the corresponding resource row lock until commit.
export async function rejectArchiveReferences(req: PayloadRequest, id: number, albumsOnly = false) {
  const result = await req.payload.find({
    collection: 'archives',
    req,
    overrideAccess: true,
    depth: 0,
    pagination: false,
    select: { title: true, kind: true },
    where: {
      resources: { equals: id },
      ...(albumsOnly ? { kind: { equals: 'album' } } : {}),
    },
    sort: 'id',
  })
  if (!result.docs.length) return
  const locations = result.docs.map((doc) =>
    `${doc.kind === 'album' ? '相册' : '组会'}《${doc.title}》（#${doc.id}）`).join('、')
  const action = albumsOnly ? '设为公开' : '删除'
  throw new APIError(`请先在${locations}中移除或替换此条目，再${action}。`, 409, null, true)
}
