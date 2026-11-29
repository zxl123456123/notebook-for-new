import { sql } from '@payloadcms/db-postgres'
import { APIError, Forbidden, type CollectionConfig } from 'payload'

import { libraryFileMimeTypes } from '../library/model'
import { lockResources, recordID, requestTransaction } from './archiveReferences'
import { canEdit } from './roles'

const imageMimeTypes = [...new Set(Object.values(libraryFileMimeTypes).filter((mime) => mime.startsWith('image/')))]

export const Archives: CollectionConfig = {
  slug: 'archives',
  labels: { singular: '组内档案', plural: '组内档案' },
  admin: { useAsTitle: 'title', defaultColumns: ['title', 'kind', 'date', 'presenter'] },
  defaultSort: '-date',
  disableBulkEdit: true,
  access: {
    read: ({ req }) => Boolean(req.user),
    create: ({ req }) => canEdit(req.user),
    update: ({ req }) => canEdit(req.user),
    delete: ({ req }) => canEdit(req.user),
  },
  hooks: {
    beforeOperation: [async ({ args, operation, overrideAccess, req }) => {
      if (operation !== 'update' && operation !== 'updateByID') return
      if (!overrideAccess && !canEdit(req.user)) throw new Forbidden(req.t)
      if (!('id' in args)) throw new APIError('请逐条编辑组内档案。', 400, null, true)
      // Read the latest kind and relationship list together on partial updates.
      const { adapter, db } = await requestTransaction(req)
      await adapter.execute({ db, sql: sql`SELECT id FROM archives WHERE id = ${recordID(args.id)} FOR UPDATE` })
    }],
    beforeChange: [async ({ data, originalDoc, req }) => {
      const values = data.resources === undefined ? originalDoc?.resources : data.resources
      if (values == null || (Array.isArray(values) && !values.length)) return data
      if (!Array.isArray(values)) throw new APIError('请选择馆藏条目。', 400, null, true)
      const ids = values.map(recordID)
      const rows = await lockResources(req, ids)
      if (rows.length !== ids.length) throw new APIError('馆藏条目重复或已移除。', 400, null, true)
      if ((data.kind ?? originalDoc?.kind) === 'album'
        && rows.some((row) => row.kind !== 'file' || row.visibility !== 'internal' || !imageMimeTypes.includes(row.mime_type ?? ''))) {
        throw new APIError('相册只能收录组内可见的图片附件。', 400, null, true)
      }
      return data
    }],
  },
  fields: [
    {
      name: 'kind', type: 'select', label: '档案类型', required: true, index: true,
      options: [{ label: '组会', value: 'meeting' }, { label: '相册', value: 'album' }],
    },
    { name: 'title', type: 'text', label: '场次或活动名称', required: true, maxLength: 200 },
    { name: 'date', type: 'date', label: '日期', required: true, index: true, admin: { date: { pickerAppearance: 'dayOnly' } } },
    {
      name: 'presenter', type: 'text', label: '汇报人', maxLength: 200,
      admin: {
        condition: (_, siblingData) => siblingData.kind === 'meeting',
        description: '同场多人可合并填写。需要分别列出原件时，可按汇报分别建档。',
      },
    },
    {
      name: 'resources', type: 'relationship', relationTo: 'resources', hasMany: true, label: '馆藏条目',
      admin: { description: '按展示顺序排列。相册仅可选择组内图片。' },
      filterOptions: ({ siblingData }) => (siblingData as { kind?: string })?.kind === 'album'
        ? { visibility: { equals: 'internal' }, kind: { equals: 'file' }, mimeType: { in: imageMimeTypes } }
        : true,
    },
  ],
}
