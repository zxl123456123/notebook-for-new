import { sql } from '@payloadcms/db-postgres'
import { APIError, Forbidden, type CollectionConfig, type Field, type PayloadRequest } from 'payload'

import { requestTransaction } from './archiveReferences'
import { canEdit, isAdmin } from './roles'

export const researchAccess: CollectionConfig['access'] = {
  create: ({ req }) => canEdit(req.user),
  read: ({ req }) => canEdit(req.user) || { _status: { equals: 'published' } },
  readVersions: ({ req }) => canEdit(req.user),
  update: ({ req, data }) => isAdmin(req.user) || (canEdit(req.user) && data?._status !== 'published'),
  delete: ({ req }) => isAdmin(req.user),
}

export const sourceKey: Field = {
  name: 'sourceKey', type: 'text', label: '导入标识', unique: true,
  admin: { readOnly: true, hidden: true },
  access: { create: () => false, update: () => false },
}

type Operations = NonNullable<NonNullable<CollectionConfig['hooks']>['beforeOperation']>
export const researchOperation: Operations[number] = async ({ args, operation, overrideAccess, req }) => {
  if (operation === 'find' || operation === 'findByID' || operation === 'read') {
    if (!overrideAccess && !canEdit(req.user)) args.draft = false
    return
  }
  if (operation === 'restoreVersion' && !overrideAccess && !isAdmin(req.user)) throw new Forbidden(req.t)
  if (operation === 'create' || operation === 'update' || operation === 'updateByID') {
    if (!overrideAccess && !isAdmin(req.user)) {
      if (!canEdit(req.user) || args.data?._status === 'published' || args.publishAllLocales ||
        args.publishSpecificLocale || ('unpublishAllLocales' in args && args.unpublishAllLocales) ||
        (operation !== 'create' && args.draft !== true)) throw new Forbidden(req.t)
      args.draft = true
    }
  } else if (operation !== 'delete' && operation !== 'deleteByID' && operation !== 'restoreVersion') {
    return
  }
  // The two small editorial collections share one transaction lock, including empty reference lists.
  const { adapter, db } = await requestTransaction(req)
  await adapter.execute({ db, sql: sql`SELECT pg_advisory_xact_lock(173320, 1)` })
}

export function publicWorkURL(value: unknown) {
  if (typeof value !== 'string') return false
  const url = URL.parse(value)
  return !!url && ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password
}

export async function assertWorkCanBeRemoved(req: PayloadRequest, id: number, deleting: boolean) {
  // Check only the current published document and the latest editable version, never historical versions.
  for (const draft of deleting ? [false, true] : [false]) {
    const { docs } = await req.payload.find({
      collection: 'research-directions', req, overrideAccess: true, draft, pagination: false,
      depth: 0, select: { title: true, entries: true },
      ...(draft ? {} : { where: { _status: { equals: 'published' as const } } }),
    })
    const uses = docs.filter((doc) => doc.entries?.some((entry) => entry.work === id))
    if (uses.length) throw new APIError(
      '请先从研究方向“' + uses.map(doc => doc.title).join('、') + '”移除此成果，再' +
        (deleting ? '删除。' : '取消发布。'), 409, null, true)
  }
}
