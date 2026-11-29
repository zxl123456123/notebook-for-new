import { randomUUID } from 'node:crypto'
import { isAbsolute, relative, resolve, sep } from 'node:path'
import { sql, type PostgresAdapter } from '@payloadcms/db-postgres'
import { APIError, type AccessResult, type CollectionConfig, type PayloadRequest, type Where } from 'payload'

import { canEdit, isAdmin, publishedGuideFilter } from './roles'

const uploadDirectory = resolve(/* turbopackIgnore: true */ process.env.PRIVATE_UPLOAD_DIR || 'private-uploads')
const relativeToPublic = relative(resolve('public'), uploadDirectory)
if (relativeToPublic === '' || (!isAbsolute(relativeToPublic) && relativeToPublic !== '..' && !relativeToPublic.startsWith(`..${sep}`))) {
  throw new Error('PRIVATE_UPLOAD_DIR must be outside the public directory.')
}

const maxPDFBytes = 20 * 1024 * 1024

export async function claimAttachment({
  attachment,
  guideID,
  req,
}: {
  attachment: unknown
  guideID: string | number
  req: PayloadRequest
}) {
  const id = typeof attachment === 'object' && attachment && 'id' in attachment
    ? attachment.id
    : attachment
  if ((typeof id !== 'number' && typeof id !== 'string') || !/^\d+$/.test(String(id)) || Number(id) > 2147483647) {
    throw new APIError('无效的附件。', 400, null, true)
  }

  const adapter = req.payload.db as unknown as PostgresAdapter
  const transactionID = await req.transactionID
  const transaction = transactionID == null ? undefined : adapter.sessions[transactionID]?.db
  if (!transaction) throw new Error('Attaching a file requires a database transaction.')

  // Claim through a conditional update so concurrent requests cannot bind the same file twice.
  const mayClaim = !req.user || isAdmin(req.user)
    ? sql`true`
    : sql`uploaded_by = ${String(req.user.id)}`
  const result = await adapter.execute({
    db: transaction,
    sql: sql`
      UPDATE media SET owner_guide = ${String(guideID)}
      WHERE id = ${id} AND (
        owner_guide = ${String(guideID)} OR (owner_guide IS NULL AND ${mayClaim})
      )
      RETURNING id
    `,
  })
  if (!result.rowCount) throw new APIError('无权绑定该附件，或附件已归属其他指南。', 400, null, true)
}

export const Media: CollectionConfig = {
  slug: 'media',
  labels: { singular: '附件', plural: '附件' },
  admin: { useAsTitle: 'originalName' },
  access: {
    create: ({ req }) => canEdit(req.user),
    read: async ({ req, isReadingStaticFile }): Promise<AccessResult> => {
      if (isAdmin(req.user)) return isReadingStaticFile ? { id: { exists: true } } : true

      const published = await req.payload.db.find<{ id: number; attachment?: number }>({
        collection: 'guides',
        pagination: false,
        req,
        select: { attachment: true },
        where: { and: [publishedGuideFilter(req.user), { attachment: { exists: true } }] },
      })
      const attachments = published.docs.map((guide) => guide.attachment).filter((id) => id != null)
      if (canEdit(req.user)) {
        const latest = await req.payload.find({
          collection: 'guides',
          depth: 0,
          draft: true,
          overrideAccess: false,
          pagination: false,
          req,
          select: { attachment: true },
        })
        for (const guide of latest.docs) {
          if (typeof guide.attachment === 'number') attachments.push(guide.attachment)
        }
      }
      const allowed: Where[] = []
      if (attachments.length) allowed.push({ id: { in: attachments } })
      if (req.user) {
        allowed.push({ and: [
          { uploadedBy: { equals: String(req.user.id) } },
          { ownerGuide: { exists: false } },
        ] })
      }
      return allowed.length ? { or: allowed } : false
    },
    update: () => false,
    delete: () => false,
  },
  hooks: {
    beforeOperation: [({ args, operation, req }) => {
      if (operation === 'update' || operation === 'updateByID') {
        throw new APIError('附件文件不可替换，请上传新文件。', 400, null, true)
      }
      if (operation !== 'create') return

      const file = req.file
      if (!file || args.duplicateFromID != null || !/\.pdf$/i.test(file.name)
        || file.mimetype !== 'application/pdf' || file.data.subarray(0, 5).toString() !== '%PDF-') {
        throw new APIError('请上传有效的 PDF。', 400, null, true)
      }
      if (file.data.length > maxPDFBytes) {
        throw new APIError('PDF 附件不能超过 20 MiB。', 413, null, true)
      }

      args.overwriteExistingFiles = false
      args.data = {
        originalName: file.name.split(/[\\/]/).at(-1),
        uploadedBy: req.user ? String(req.user.id) : null,
      }
      req.file = { ...file, name: `${randomUUID()}.pdf` }
    }],
  },
  upload: {
    staticDir: uploadDirectory,
    mimeTypes: ['application/pdf'],
    pasteURL: false,
    bulkUpload: false,
    modifyResponseHeaders: ({ headers }) => {
      headers.set('Cache-Control', 'private, no-store')
      headers.set('Content-Disposition', 'attachment')
      headers.set('X-Content-Type-Options', 'nosniff')
    },
  },
  fields: [
    { name: 'originalName', label: '原始文件名', type: 'text', required: true, admin: { readOnly: true } },
    { name: 'uploadedBy', type: 'text', index: true, access: { read: () => false }, admin: { hidden: true } },
    { name: 'ownerGuide', type: 'text', access: { read: () => false }, admin: { hidden: true } },
  ],
}
